import { trafficGuard } from "./traffic.js";
import archiver from "archiver";
import { once } from "node:events";
import initDb from "./database.js";
import { getStreamFromR2, uploadGalleryZip, deleteFromR2, galleryZipKey } from "./r2.js";

export default createZipBuilder({ initDb, getStreamFromR2, uploadGalleryZip, guard: trafficGuard, removeZip: id => deleteFromR2(galleryZipKey(id)) });

export function createZipBuilder({ initDb, getStreamFromR2, uploadGalleryZip, guard, removeZip }) {
  const jobs = new Map();
  let queue = Promise.resolve();

  function createZipInBackground(galleryId, { retryDelay } = {}) {
    if (jobs.has(galleryId)) return jobs.get(galleryId);
    const job = queue.then(() => buildZip(galleryId, retryDelay)).finally(() => jobs.delete(galleryId));
    queue = job.catch(() => {});
    jobs.set(galleryId, job);
    return job;
  }

  async function buildZip(galleryId, retryDelay) {
    const db = await initDb();
    const controller = new AbortController();
    let archive;
    let source;
    let upload;
    let progressTimer;
    let progressUpdate = Promise.resolve();
    try {
      const started = await db.run(
        "UPDATE galleries SET zipReady = 0, zipError = 0, zipProgress = 0 WHERE id = ?", [galleryId]
      );
      if (!started.changes) return;
      const files = await db.all(
        "SELECT filename, originalname, sizeBytes FROM files WHERE galleryId = ? ORDER BY originalname COLLATE NOCASE",
        [galleryId]
      );
      if (!files.length) throw new Error("Keine Dateien für ZIP");

      archive = archiver("zip", { store: true, forceZip64: true });
      archive.on("error", error => controller.abort(error));
      archive.on("warning", error => archive.destroy(error));
      upload = uploadGalleryZip(galleryId, archive, guard).catch(error => {
        controller.abort(error);
        archive.destroy(error);
        throw error;
      });
      upload.catch(() => {});

      const totalBytes = files.reduce((sum, file) => sum + (file.sizeBytes || 0), 0);
      let processed = 0;
      let lastProgress = 0;
      progressTimer = setInterval(() => {
        const fraction = totalBytes > 0 ? archive.pointer() / totalBytes : processed / files.length;
        const progress = Math.min(94, Math.floor(fraction * 95));
        if (progress <= lastProgress) return;
        lastProgress = progress;
        progressUpdate = progressUpdate.then(() => db.run(
          "UPDATE galleries SET zipProgress = ? WHERE id = ?", [progress, galleryId]
        )).catch(error => console.warn("ZIP-Fortschritt:", error.message));
      }, 2000);

      for (const file of files) {
        controller.signal.throwIfAborted();
        source = await getStreamFromR2(file.filename, controller.signal);
        source.once("error", error => archive.destroy(error));
        controller.signal.throwIfAborted();
        const entryWritten = once(archive, "entry", { signal: controller.signal });
        archive.append(source, { name: file.originalname?.trim() || file.filename.split("/").pop() || "datei" });
        await entryWritten;
        source = undefined;
        processed++;
      }

      controller.signal.throwIfAborted();
      await Promise.race([archive.finalize(), upload]);
      clearInterval(progressTimer);
      await progressUpdate;
      await db.run("UPDATE galleries SET zipProgress = 95 WHERE id = ?", [galleryId]);
      await upload;
      const finished = await db.run(
        "UPDATE galleries SET zipReady = 1, zipError = 0, zipProgress = 100 WHERE id = ?", [galleryId]
      );
      if (!finished.changes) await removeZip?.(galleryId);
    } catch (error) {
      clearInterval(progressTimer);
      await progressUpdate;
      source?.destroy();
      archive?.abort();
      archive?.destroy(error);
      await upload?.catch(() => {});
      if (guard?.blocked()) {
        await db.run("UPDATE galleries SET zipProgress = 0 WHERE id = ?", [galleryId]);
        return;
      }
      await db.run(
        `UPDATE galleries SET zipError = ?, zipReady = 0, zipProgress = 0,
         zipAttempts = zipAttempts + 1, zipNextAttempt = ? WHERE id = ?`,
        [retryDelay ? 0 : 1, retryDelay ? Date.now() + retryDelay : 0, galleryId]
      );
      throw controller.signal.reason || error;
    }
  }

  return createZipInBackground;
}
