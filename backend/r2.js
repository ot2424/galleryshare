// backend/r2.js
import "./env.js";
import { trafficGuard } from "./traffic.js";
import { PassThrough } from "node:stream";
import { pipeline } from "node:stream/promises";


import {
  S3Client,
  GetObjectCommand, HeadObjectCommand, ListPartsCommand,
  DeleteObjectCommand,
  PutObjectCommand,
  ListObjectsV2Command,
  CreateMultipartUploadCommand, UploadPartCommand, CompleteMultipartUploadCommand, AbortMultipartUploadCommand,
  DeleteObjectsCommand
} from "@aws-sdk/client-s3";

import { Upload } from "@aws-sdk/lib-storage";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const R2_ENDPOINT = process.env.R2_ENDPOINT;
const R2_BUCKET = process.env.R2_BUCKET;
const R2_ACCESS_KEY_ID = process.env.R2_ACCESS_KEY_ID;
const R2_SECRET_ACCESS_KEY = process.env.R2_SECRET_ACCESS_KEY;

if (!R2_ENDPOINT || !R2_BUCKET || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY) {
  console.warn("⚠️ R2-Umgebungsvariablen unvollständig.");
}

export const r2 = new S3Client({
  region: "auto",
  requestHandler: { connectionTimeout: 10_000, socketTimeout: 120_000 },
  endpoint: R2_ENDPOINT,
  credentials: {
    accessKeyId: R2_ACCESS_KEY_ID,
    secretAccessKey: R2_SECRET_ACCESS_KEY
  }
});

// -----------------------------
// GET: signierte URL für Download
// -----------------------------
export async function getSignedR2Url(key, expiresInSeconds = 3600) {
  const cmd = new GetObjectCommand({
    Bucket: R2_BUCKET,
    Key: key
  });

  return getSignedUrl(r2, cmd, { expiresIn: expiresInSeconds });
}

// -----------------------------
// Stream aus R2 holen (für ZIP)
// -----------------------------
export async function getStreamFromR2(key, abortSignal) {
  const cmd = new GetObjectCommand({
    Bucket: R2_BUCKET,
    Key: key
  });

  const res = await r2.send(cmd, { abortSignal });
  return res.Body; // Readable-Stream
}

export function galleryZipKey(galleryId) {
  return `gallery-zips/${galleryId}.zip`;
}

export async function headR2Object(key) {
  try {
    return await r2.send(new HeadObjectCommand({ Bucket: R2_BUCKET, Key: key }), {
      abortSignal: AbortSignal.timeout(15_000)
    });
  } catch (error) {
    if (error.$metadata?.httpStatusCode === 404) return null;
    throw error;
  }
}

function attachmentHeader(filename) {
  const fallback = filename.replace(/[^a-zA-Z0-9._-]/g, "_");
  const utf8 = encodeURIComponent(filename.toWellFormed()).replace(/[!'()*]/g, char =>
    `%${char.charCodeAt(0).toString(16).toUpperCase()}`
  );
  return `attachment; filename="${fallback}"; filename*=UTF-8''${utf8}`;
}

export async function getAttachmentUrl(gallery, key, filename) {
  const expires = Math.min(7 * 24 * 3600, Math.floor((gallery.expiresAt - Date.now()) / 1000));
  if (expires < 1) return null;
  return getSignedUrl(r2, new GetObjectCommand({
    Bucket: R2_BUCKET,
    Key: key,
    ResponseContentDisposition: attachmentHeader(filename)
  }), { expiresIn: expires });
}

export async function listMultipartParts(key, uploadId) {
  const parts = [];
  let marker;
  do {
    const result = await r2.send(new ListPartsCommand({
      Bucket: R2_BUCKET, Key: key, UploadId: uploadId, PartNumberMarker: marker
    }));
    parts.push(...(result.Parts ?? []));
    marker = result.IsTruncated ? result.NextPartNumberMarker : undefined;
  } while (marker);
  return parts;
}

export async function uploadGalleryZip(galleryId, stream, guard) {
  // Archiver uses readable-stream. The AWS SDK expects a native Node stream.
  const body = new PassThrough();
  const upload = new Upload({
    client: r2,
    params: {
      Bucket: R2_BUCKET,
      Key: galleryZipKey(galleryId),
      Body: body,
      ContentType: "application/zip",
      ContentDisposition: attachmentHeader(`gallery-${galleryId}.zip`)
    },
    partSize: 64 * 1024 * 1024,
    queueSize: 2
  });
  const release = guard?.track(() => {
    stream.destroy(new Error("Traffic paused"));
    void upload.abort();
  });
  const pipe = pipeline(stream, body);
  const done = upload.done();
  try {
    await Promise.all([pipe, done]);
  } catch (error) {
    body.destroy(error);
    await Promise.allSettled([pipe, done]);
    throw error;
  } finally {
    release?.();
  }
}

// -----------------------------
// Delete aus R2
// -----------------------------
export async function deleteFromR2(key) {
  const cmd = new DeleteObjectCommand({
    Bucket: R2_BUCKET,
    Key: key
  });

  await r2.send(cmd);
  console.log(`🗑️ [R2] Objekt gelöscht: ${key}`);
}

export async function deleteR2Objects(keys) {
  const uniqueKeys = [...new Set(keys.filter(Boolean))];
  for (let offset = 0; offset < uniqueKeys.length; offset += 1000) {
    const { Errors } = await r2.send(new DeleteObjectsCommand({
      Bucket: R2_BUCKET,
      Delete: {
        Objects: uniqueKeys.slice(offset, offset + 1000).map(Key => ({ Key })),
        Quiet: true
      }
    }), { abortSignal: AbortSignal.timeout(30_000) });
    if (Errors?.length) {
      throw new Error(`R2-Löschung fehlgeschlagen: ${Errors.map(({ Key, Code }) => `${Key} (${Code})`).join(", ")}`);
    }
  }
}

// -----------------------------
// (Optional) klassischer Upload-Stream, falls noch wo genutzt wird
// -----------------------------
export async function uploadFileStreamSafe(stream, key, contentType = "application/octet-stream") {
  const uploader = new Upload({
    client: r2,
    params: {
      Bucket: R2_BUCKET,
      Key: key,
      Body: stream,
      ContentType: contentType
    }
  });

  uploader.on("httpUploadProgress", (p) => {
    if (p.PartNumber) {
      console.log(`📤 [R2] Part ${p.PartNumber} hochgeladen`);
    }
  });

  const release = trafficGuard.track(() => { void uploader.abort(); });
  try {
    await uploader.done();
  } finally {
    release();
  }
  console.log(`✅ [R2] Upload vollständig → ${key}`);
}

// -----------------------------
// NEU: Presigned PUT-URL für Direkt-Upload vom Browser
// -----------------------------
export async function getR2UploadUrl(key, contentType = "application/octet-stream", expiresInSeconds = 3600) {
  const cmd = new PutObjectCommand({
    Bucket: R2_BUCKET,
    Key: key,
    ContentType: contentType
  });

  const url = await getSignedUrl(r2, cmd, { expiresIn: expiresInSeconds });
  return url;
}

// -------------------------------------
// Lösche alles aus R2
// -------------------------------------
export async function deleteAllFromR2(prefix = "") {
  let ContinuationToken = undefined;
  let deleted = 0;

  do {
    const listRes = await r2.send(
      new ListObjectsV2Command({
        Bucket: R2_BUCKET,
        Prefix: prefix || undefined,
        ContinuationToken
      })
    );

    const objects = (listRes.Contents || []).map((o) => ({ Key: o.Key }));
    if (objects.length) {
      await r2.send(
        new DeleteObjectsCommand({
          Bucket: R2_BUCKET,
          Delete: { Objects: objects, Quiet: true }
        })
      );
      deleted += objects.length;
    }

    ContinuationToken = listRes.IsTruncated ? listRes.NextContinuationToken : undefined;
  } while (ContinuationToken);

  console.log(`🧹 [R2] Alles gelöscht (prefix="${prefix}") → ${deleted} Objekte`);
  return deleted;
}


export async function beginMultipart(key, contentType) {
  return r2.send(new CreateMultipartUploadCommand({ Bucket: R2_BUCKET, Key: key, ContentType: contentType }));
}
export async function signMultipartPart(key, uploadId, partNumber) {
  return getSignedUrl(r2, new UploadPartCommand({ Bucket: R2_BUCKET, Key: key, UploadId: uploadId, PartNumber: partNumber }), { expiresIn: 3600 });
}
export async function finishMultipart(key, uploadId, parts) {
  return r2.send(new CompleteMultipartUploadCommand({ Bucket: R2_BUCKET, Key: key, UploadId: uploadId, MultipartUpload: { Parts: parts } }));
}
export async function cancelMultipart(key, uploadId) {
  return r2.send(new AbortMultipartUploadCommand({ Bucket: R2_BUCKET, Key: key, UploadId: uploadId }));
}
