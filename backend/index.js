// backend/index.js
import express from "express";
import cors from "cors";
import "./env.js";
import initDb from "./database.js";
import uploadStreamRouter from "./uploadStreamRouter.js";
import { rm } from "node:fs/promises";
import path from "node:path";
import { monitorTraffic, trafficGuard } from "./traffic.js";
import { randomUUID, createHmac } from "node:crypto";
import { beginMultipart, signMultipartPart, finishMultipart, cancelMultipart, listMultipartParts, headR2Object } from "./r2.js";
import { openZipDownload } from "./zipDownload.js";
import { pipeline } from "node:stream/promises";
import { ensurePreview, isPreviewImage } from "./mediaPreview.js";
import { isVideo, videoPreviews } from "./videoPreview.js";
import { sortGalleryFiles } from "../frontend/src/lib/gallerySort.js";
import {
  deleteR2Objects,
  galleryZipKey,
  getAttachmentUrl,
  getSignedR2Url,
  getR2UploadUrl,
  deleteAllFromR2
} from "./r2.js";

import {
  deleteAllZipsFromBunny,
  deleteZipFromBunny
} from "./bunny.js";


const app = express();
const PORT = process.env.PORT || 3000;
let db;

app.use(cors());
// Wichtig: JSON Parser
app.use(express.json({ limit: "1mb" }));



const start = async () => {
  db = await initDb();

  const traffic = monitorTraffic(db);
  async function measure() {
    await traffic.update();
    trafficGuard.refresh(traffic.get());
  }
  await measure();
  setInterval(measure, 5000).unref();
  setInterval(() => {
    if (trafficGuard.blocked()) trafficGuard.refresh(null);
  }, 1000).unref();

  const sessionKey = randomUUID();
  const sign = expiry => createHmac("sha256", sessionKey).update(String(expiry)).digest("hex");
  app.get("/api/admin/traffic", (req, res) => {
    res.set("Cache-Control", "no-store");
    const token = req.headers.cookie?.match(/(?:^|;\s*)trafficSession=(\d+)\.([a-f0-9]{64})(?:;|$)/);
    if (!token || Number(token[1]) <= Date.now() || token[2] !== sign(token[1])) {
      return res.sendStatus(401);
    }
    const data = traffic.get();
    if (!data) return res.sendStatus(503);
    res.json({ ...data, blocked: trafficGuard.blocked() });
  });

  // ------------------------------------------------------
  // LOGIN
  // ------------------------------------------------------
  app.post("/api/login", (req, res) => {
    const { username, password } = req.body;

    if (username === (process.env.ADMIN_USERNAME || "admin") && process.env.ADMIN_PASSWORD && password === process.env.ADMIN_PASSWORD) {
      const maxAge = 24 * 60 * 60 * 1000;
      const expiry = Date.now() + maxAge;
      res.cookie("trafficSession", expiry + "." + sign(expiry), {
        httpOnly: true, sameSite: "strict", path: "/api/admin/traffic", maxAge,
        secure: req.secure || req.get("x-forwarded-proto") === "https"
      });
      return res.json({ success: true });
    }

    res.status(401).json({ error: "Ungültige Zugangsdaten" });
  });

  // ------------------------------------------------------
  // Keep login, monitoring and gallery administration available.
  app.use("/api", (req, res, next) => {
    if (req.path === "/admin/galleries" || req.method === "DELETE") return next();
    return trafficGuard.middleware(req, res, next);
  });
  app.use("/api/upload", uploadStreamRouter);

  // GALERIE ERSTELLEN
  // ------------------------------------------------------
  app.post("/api/create-gallery", async (req, res) => {
    try {
      const { name } = req.body;

      // immer sichere ID mit 13 Stellen erzeugen
      const id = Date.now().toString().slice(0, 13);

      const now = Date.now();
      const expiresAt = now + 48 * 60 * 60 * 1000;

      await db.run(
        `INSERT INTO galleries
          (id, name, createdAt, expiresAt, zipReady, zipError, zipProgress, uploadSuccess)
         VALUES (?, ?, ?, ?, 0, 0, 0, 0)`,
        [id, name || "Galerie", now, expiresAt]
      );

      console.log(`📁 Neue Galerie erstellt: ${id}`);
      res.json({ galleryId: id, expiresAt });

    } catch (err) {
      console.error("❌ Fehler bei /api/create-gallery:", err);
      res.status(500).json({ error: "Internal server error" });
    }
  });


// ------------------------------------------------------
// PRESIGNED R2 UPLOAD URL
// ------------------------------------------------------
app.post("/api/get-upload-url", async (req, res) => {
  try {
    const { galleryId, filename, contentType, key: existingKey } = req.body;

    if (!galleryId || !filename) {
      return res.status(400).json({ error: "Missing galleryId or filename" });
    }

    const gallery = await db.get("SELECT expiresAt, uploadSuccess FROM galleries WHERE id = ?", [galleryId]);
    if (!gallery || gallery.expiresAt <= Date.now()) return res.sendStatus(410);
    if (gallery.uploadSuccess) return res.sendStatus(409);
    if (existingKey != null && (typeof existingKey !== "string" || !existingKey.startsWith(`${galleryId}/originals/`))) {
      return res.sendStatus(400);
    }
    const key = existingKey ?? `${galleryId}/originals/${randomUUID()}/${filename.split(/[\\/]/).pop()}`;
    const uploadUrl = await getR2UploadUrl(
      key,
      contentType || "application/octet-stream"
    );

    console.log(`🔐 Presigned URL erzeugt: ${key}`);

    const object = existingKey ? await headR2Object(key) : null;
    res.json({ key, uploadUrl, uploadedSize: object?.ContentLength });

  } catch (err) {
    console.error("❌ Fehler bei /api/get-upload-url:", err);
    res.status(500).json({ error: "Failed to generate upload URL" });
  }
});


// Original bytes go straight to R2; the API only handles upload metadata.
app.post("/api/multipart/:action", async (req, res) => {
  try {
    const { galleryId, filename, contentType, key, uploadId, partNumber, parts } = req.body;
    const gallery = await db.get("SELECT * FROM galleries WHERE id = ?", [galleryId]);
    if (!gallery) return res.sendStatus(404);
    if (gallery.expiresAt < Date.now() && req.params.action !== "abort") return res.sendStatus(410);
    if (gallery.uploadSuccess && req.params.action !== "abort") return res.sendStatus(409);
    if (req.params.action === "start") {
      if (typeof filename !== "string" || !filename) return res.sendStatus(400);
      const objectKey = `${galleryId}/originals/${randomUUID()}/${filename.split(/[\\/]/).pop()}`;
      const result = await beginMultipart(objectKey, contentType || "application/octet-stream");
      return res.json({ key: objectKey, uploadId: result.UploadId });
    }
    if (typeof key !== "string" || !key.startsWith(`${galleryId}/originals/`) || typeof uploadId !== "string" || !uploadId) return res.sendStatus(400);
    if (req.params.action === "status") {
      try {
        const confirmed = await listMultipartParts(key, uploadId);
        return res.json({ parts: confirmed.map(({ PartNumber, ETag, Size }) => ({ PartNumber, ETag, Size })) });
      } catch (error) {
        if (error.name !== "NoSuchUpload" && error.$metadata?.httpStatusCode !== 404) throw error;
        const object = await headR2Object(key);
        return res.json(object ? { uploadedSize: object.ContentLength } : { missing: true });
      }
    }
    if (req.params.action === "part") {
      if (!Number.isInteger(partNumber) || partNumber < 1 || partNumber > 10000) return res.sendStatus(400);
      return res.json({ url: await signMultipartPart(key, uploadId, partNumber) });
    }
    if (req.params.action === "complete") {
      if (!Array.isArray(parts) || !parts.length || parts.length > 10000 || parts.some((part, i) => part.PartNumber !== i + 1 || typeof part.ETag !== "string" || !part.ETag)) return res.sendStatus(400);
      await finishMultipart(key, uploadId, parts);
    } else if (req.params.action === "abort") await cancelMultipart(key, uploadId);
    else return res.sendStatus(404);
    res.json({ success: true });
  } catch (error) { res.status(502).json({ error: "Upload-Schritt fehlgeschlagen" }); }
});

// ------------------------------------------------------
// DATEI REGISTRIEREN
// ------------------------------------------------------
app.post("/api/register-file", async (req, res) => {
  try {
    const { galleryId, key, originalname, sizeBytes, lastModified, uploadPosition } = req.body;

    if (!galleryId || !key || !originalname) {
      return res.status(400).json({ error: "Missing fields" });
    }

    const gallery = await db.get("SELECT expiresAt, uploadSuccess FROM galleries WHERE id = ?", [galleryId]);
    if (!gallery || gallery.expiresAt <= Date.now()) return res.sendStatus(410);
    if (typeof key !== "string" || !key.startsWith(`${galleryId}/`)) return res.sendStatus(400);

    const now = Date.now();
    const inserted = await db.run(
      `INSERT INTO files (galleryId, filename, originalname, sizeBytes, uploadedAt, lastModified, uploadPosition)
       SELECT ?, ?, ?, ?, ?, ?, ?
       WHERE EXISTS (SELECT 1 FROM galleries WHERE id = ? AND uploadSuccess = 0 AND expiresAt > ?)
         AND NOT EXISTS (SELECT 1 FROM files WHERE galleryId = ? AND filename = ?)`,
      [galleryId, key, originalname, Number.isSafeInteger(sizeBytes) && sizeBytes >= 0 ? sizeBytes : 0, now,
        Number.isSafeInteger(lastModified) && lastModified > 0 ? lastModified : null,
        Number.isSafeInteger(uploadPosition) && uploadPosition >= 0 ? uploadPosition : null,
        galleryId, now, galleryId, key]
    );
    if (!inserted.changes) {
      const existing = await db.get("SELECT id FROM files WHERE galleryId = ? AND filename = ?", [galleryId, key]);
      return existing ? res.json({ success: true }) : res.sendStatus(409);
    }

    if (isVideo(originalname)) {
      const file = await db.get("SELECT * FROM files WHERE id = ?", [inserted.lastID]);
      videoPreviews.ensure(db, file, "thumbnail").catch(error => console.warn("Video-Vorschaubild:", file.id, error.message));
      videoPreviews.ensure(db, file).catch(error => console.warn("Video-Vorschau:", file.id, error.message));
    }
    console.log(`📝 Datei registriert → ${originalname}`);
    res.json({ success: true });

  } catch (err) {
    console.error("❌ Fehler /api/register-file:", err);
    res.status(500).json({ error: "Internal error" });
  }
});




  // ------------------------------------------------------
  // GALERIE LADEN
  // ------------------------------------------------------
  app.get("/api/gallery/:id", async (req, res) => {
    const { id } = req.params;

    try {
      const gallery = await db.get(
        `SELECT * FROM galleries WHERE id = ?`,
        [id]
      );

      if (!gallery) return res.status(404).json({ error: "Gallery not found" });
      if (gallery.expiresAt < Date.now()) {
        return res.status(410).json({ error: "Link expired" });
      }

      const files = sortGalleryFiles(await db.all(
        `SELECT * FROM files
         WHERE galleryId = ?`,
        [id]
      ));

      const mediaTtl = Math.max(1, Math.ceil((gallery.expiresAt - Date.now()) / 1000));
      const filesWithUrls = await Promise.all(
        files.map(async (f) => ({
          ...f,
          url: await getSignedR2Url(f.filename, mediaTtl),
	  thumbnailUrl: f.thumbnail ? await getSignedR2Url(f.thumbnail, mediaTtl) :
            (isPreviewImage(f.originalname) || isVideo(f.originalname)) ? `/api/media/${id}/${f.id}/thumbnail` : null,
          previewUrl: f.preview ? await getSignedR2Url(f.preview, mediaTtl) :
            isPreviewImage(f.originalname) ? `/api/media/${id}/${f.id}/preview` : null
        }))
      );

      res.setHeader("Cache-Control", "private, no-store");
      res.json({ gallery, files: filesWithUrls });

    } catch (e) {
      console.error("❌ Fehler /api/gallery:", e);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  app.get("/api/media/:galleryId/:fileId/:variant", async (req, res) => {
    try {
      const { galleryId, fileId, variant } = req.params;
      if (!["thumbnail", "preview"].includes(variant)) return res.sendStatus(404);
      const gallery = await db.get("SELECT * FROM galleries WHERE id = ?", [galleryId]);
      if (!gallery) return res.sendStatus(404);
      if (gallery.expiresAt < Date.now()) return res.sendStatus(410);
      const file = await db.get("SELECT * FROM files WHERE id = ? AND galleryId = ?", [fileId, galleryId]);
      if (!file || (!isPreviewImage(file.originalname) && !isVideo(file.originalname))) return res.sendStatus(404);
      if (isVideo(file.originalname) && variant === "preview" && !file.preview) return res.sendStatus(409);
      let key = file[variant];
      if (!key) {
        try { key = (await (isVideo(file.originalname) ? videoPreviews.ensure(db, file, variant) : ensurePreview(db, file)))[variant]; }
        catch (error) {
          console.warn("Vorschau fehlgeschlagen:", file.id, error.message);
          if (isVideo(file.originalname)) return res.sendStatus(503);
          key = file.filename;
        }
      }
      res.setHeader("Cache-Control", "private, no-store");
      res.redirect(await getSignedR2Url(key, Math.max(1, Math.ceil((gallery.expiresAt - Date.now()) / 1000))));
    } catch (error) {
      res.status(500).json({ error: "Vorschau konnte nicht geladen werden" });
    }
  });

  app.get("/api/gallery/:id/original/:fileId", async (req, res) => {
    res.setHeader("Cache-Control", "private, no-store");
    try {
      const gallery = await db.get("SELECT expiresAt FROM galleries WHERE id = ?", [req.params.id]);
      if (!gallery) return res.sendStatus(404);
      if (gallery.expiresAt <= Date.now()) return res.sendStatus(410);
      const file = await db.get(
        "SELECT filename, originalname FROM files WHERE id = ? AND galleryId = ?",
        [req.params.fileId, req.params.id]
      );
      if (!file) return res.sendStatus(404);
      const url = await getAttachmentUrl(gallery, file.filename, file.originalname || "original");
      if (!url) return res.sendStatus(410);
      res.redirect(url);
    } catch (error) {
      console.error("Original-Download:", error);
      res.sendStatus(502);
    }
  });

  app.get("/api/video-status/:galleryId/:fileId", async (req, res) => {
    res.setHeader("Cache-Control", "private, no-store");
    try {
      const { galleryId, fileId } = req.params;
      const gallery = await db.get("SELECT * FROM galleries WHERE id = ?", [galleryId]);
      if (!gallery) return res.sendStatus(404);
      if (gallery.expiresAt < Date.now()) return res.sendStatus(410);
      const file = await db.get("SELECT * FROM files WHERE id = ? AND galleryId = ?", [fileId, galleryId]);
      if (!file || !isVideo(file.originalname)) return res.sendStatus(404);
      let status = videoPreviews.state(file);
      if (status === "pending") {
        videoPreviews.ensure(db, file).catch(error => console.warn("Video-Vorschau:", file.id, error.message));
        status = "processing";
      }
      res.json({ status, url: file.preview ? await getSignedR2Url(file.preview,
        Math.max(1, Math.ceil((gallery.expiresAt - Date.now()) / 1000))) : null });
    } catch (error) { res.status(500).json({ error: "Video-Status nicht verfügbar" }); }
  });

  // ------------------------------------------------------
  // FINALIZE → ZIP ERSTELLEN STARTEN
  // ------------------------------------------------------
  app.post("/api/finalize-gallery", async (req, res) => {
    try {
      const { galleryId } = req.body;

      if (!galleryId) {
        return res.status(400).json({ error: "galleryId missing" });
      }

      const gallery = await db.get(
        `SELECT * FROM galleries WHERE id = ?`,
        [galleryId]
      );

      if (!gallery) {
        return res.status(404).json({ error: "Gallery not found" });
      }

      if (gallery.uploadSuccess) return res.json({ success: true });
      if (gallery.expiresAt < Date.now()) return res.sendStatus(410);

      const fileCount = await db.get(
        `SELECT COUNT(*) AS cnt FROM files WHERE galleryId = ?`,
        [galleryId]
      );

      if (!fileCount || fileCount.cnt === 0 || (req.body.fileCount != null && fileCount.cnt !== req.body.fileCount)) {
        return res.status(400).json({ error: "No files uploaded" });
      }

      await db.run(
        `UPDATE galleries
         SET uploadSuccess = 1,
             zipProgress = 0,
             zipReady = 0,
             zipError = 0, zipAttempts = 0, zipNextAttempt = 0
         WHERE id = ? AND uploadSuccess = 0`,
        [galleryId]
      );

      res.json({ success: true });

    } catch (err) {
      console.error("❌ Fehler /api/finalize-gallery:", err);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  // ------------------------------------------------------
  // ZIP PROGRESS
  // ------------------------------------------------------
  app.get("/api/zip-progress/:id", async (req, res) => {
    res.setHeader("Cache-Control", "private, no-store");
    const row = await db.get(
      `SELECT zipProgress, zipReady, zipError
       FROM galleries
       WHERE id = ?`,
      [req.params.id]
    );

    if (!row) return res.status(404).json({ error: "Not found" });
    res.json(row);
  });

  // ------------------------------------------------------
  // ZIP DOWNLOAD URL
  // ------------------------------------------------------
  async function reportZipDownloadError(res, galleryId, error) {
    if (error.rebuild) {
      await db.run("UPDATE galleries SET zipReady = 0, zipError = 1 WHERE id = ?", [galleryId]);
    }
    res.setHeader("Cache-Control", "private, no-store");
    if (error.contentRange) res.setHeader("Content-Range", error.contentRange);
    res.status(error.status || 502).json({
      error: error.message || "ZIP-Download fehlgeschlagen",
      zipError: !!error.rebuild
    });
  }

  app.get("/api/download-zip/:id", async (req, res) => {
    const { id } = req.params;
    try {
      const gallery = await db.get("SELECT * FROM galleries WHERE id = ?", [id]);
      if (!gallery) return res.status(404).json({ error: "Gallery not found" });
      if (gallery.expiresAt < Date.now()) return res.sendStatus(410);
      if (!gallery.zipReady) return res.status(409).json({ error: "ZIP nicht bereit", zipError: !!gallery.zipError });
      // Check a few bytes before returning a download URL, so the gallery can
      // show errors rather than saving a tiny JSON/HTML response as a ZIP.
      const checked = await openZipDownload(id, { signal: AbortSignal.timeout(15000), range: "bytes=0-3" });
      checked.body.destroy();
      res.setHeader("Cache-Control", "private, no-store");
      const directUrl = checked.r2 ? await getAttachmentUrl(gallery, galleryZipKey(id), `gallery-${id}.zip`) : null;
      res.json({ url: directUrl || `/api/download-zip/${encodeURIComponent(id)}/file` });
    } catch (error) { await reportZipDownloadError(res, id, error); }
  });

  app.post("/api/retry-zip/:id", async (req, res) => {
    try {
      const gallery = await db.get("SELECT * FROM galleries WHERE id = ?", [req.params.id]);
      if (!gallery) return res.sendStatus(404);
      if (gallery.expiresAt < Date.now()) return res.sendStatus(410);
      if (!gallery.uploadSuccess || !gallery.zipError) {
        return res.status(409).json({ error: "ZIP kann derzeit nicht neu gestartet werden" });
      }
      await db.run(
        "UPDATE galleries SET zipError = 0, zipProgress = 0, zipAttempts = 0, zipNextAttempt = 0 WHERE id = ? AND zipError = 1",
        [gallery.id]
      );
      res.status(202).json({ success: true });
    } catch (error) {
      res.status(500).json({ error: "ZIP-Neustart fehlgeschlagen" });
    }
  });

  app.get("/api/download-zip/:id/file", async (req, res) => {
    const controller = new AbortController();
    res.once("close", () => controller.abort());
    try {
      const gallery = await db.get("SELECT * FROM galleries WHERE id = ?", [req.params.id]);
      if (!gallery) return res.sendStatus(404);
      if (gallery.expiresAt < Date.now()) return res.sendStatus(410);
      if (!gallery.zipReady) return res.status(409).json({ error: "ZIP nicht bereit" });
      const upstream = await openZipDownload(gallery.id, { signal: controller.signal, range: req.headers.range });
      res.status(upstream.status);
      res.setHeader("X-Accel-Buffering", "no");
      res.setHeader("Content-Type", "application/zip");
      res.setHeader("Content-Disposition", `attachment; filename="gallery-${gallery.id.replace(/[^a-zA-Z0-9_-]/g, "_")}.zip"`);
      res.setHeader("Cache-Control", "private, no-store");
      for (const header of ["content-length", "content-range", "accept-ranges"]) {
        if (upstream.headers.has(header)) res.setHeader(header, upstream.headers.get(header));
      }
      await pipeline(upstream.body, res);
    } catch (error) {
      if (!res.headersSent && !res.destroyed) await reportZipDownloadError(res, req.params.id, error);
      else res.destroy();
    }
  });

  // ------------------------------------------------------
  // ADMIN – ALLE GALERIEN
  // ------------------------------------------------------
  app.get("/api/admin/galleries", async (req, res) => {
    try {
      const list = await db.all(`SELECT * FROM galleries`);

      const enriched = await Promise.all(
        list.map(async (g) => ({
          ...g,
          files: await db.all(
            `SELECT * FROM files WHERE galleryId = ?`,
            [g.id]
          )
        }))
      );

      res.json(enriched);

    } catch (e) {
      console.error("❌ Error /api/admin/galleries:", e);
      res.status(500).json({ error: "Internal error" });
    }
  });

  app.delete("/api/admin/gallery/:id", async (req, res) => {
    const { id } = req.params;
    if (!/^[A-Za-z0-9_-]+$/.test(id)) return res.sendStatus(400);

    try {
      const files = await db.all(
        "SELECT filename, preview, thumbnail FROM files WHERE galleryId = ?", [id]
      );
      const mediaKeys = files.flatMap(file => [file.filename, file.preview, file.thumbnail]);
      await deleteR2Objects([galleryZipKey(id), ...mediaKeys]);
      await deleteZipFromBunny(id);

      const uploadTempDir = process.env.UPLOAD_TEMP_DIR || path.join(process.cwd(), "temp");
      await rm(path.join(uploadTempDir, id), { recursive: true, force: true });

      await db.run("DELETE FROM files WHERE galleryId = ?", [id]);
      await db.run("DELETE FROM galleries WHERE id = ?", [id]);

      res.json({ success: true });
    } catch (err) {
      console.error(`Fehler beim Löschen der Galerie ${id}:`, err);
      res.status(500).json({ error: "Die Galerie konnte nicht vollständig gelöscht werden. Bitte erneut versuchen." });
    }
  });

  app.post("/api/admin/nuke", async (req, res) => {
  try {
    const secret = req.headers["x-admin-secret"];
    if (!process.env.ADMIN_SECRET || secret !== process.env.ADMIN_SECRET) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const { confirm } = req.body || {};
    if (confirm !== "DELETE_EVERYTHING") {
      return res.status(400).json({
        error: "Missing confirmation",
        required: 'body.confirm = "DELETE_EVERYTHING"'
      });
    }

    // 1) R2 komplett löschen
    const r2Deleted = await deleteAllFromR2("");

    // 2) Bunny ZIPs löschen (nur gallery-zips)
    const bunnyDeleted = await deleteAllZipsFromBunny();

    // 3) DB leeren
    await db.run("DELETE FROM files");
    await db.run("DELETE FROM galleries");

    res.json({
      success: true,
      r2Deleted,
      bunnyDeleted,
      dbCleared: true
    });
  } catch (err) {
    console.error("❌ /api/admin/nuke:", err);
    res.status(500).json({ error: "Internal error" });
  }
});


  // ------------------------------------------------------
  // START SERVER
  // ------------------------------------------------------
  app.listen(PORT, process.env.HOST || "127.0.0.1", () => console.log(`🚀 Backend läuft auf Port ${PORT}`));
};

start();
