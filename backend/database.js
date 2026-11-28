// backend/database.js
import sqlite3 from "sqlite3";
import { open } from "sqlite";

let dbPromise;

async function openDb() {
  const db = await open({ filename: "./db.sqlite", driver: sqlite3.Database });
  await db.exec("PRAGMA busy_timeout = 5000");

  await db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = NORMAL;
    PRAGMA temp_store = MEMORY;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;
  `);

  await db.exec(`
    CREATE TABLE IF NOT EXISTS galleries (
      id TEXT PRIMARY KEY,
      name TEXT,
      createdAt INTEGER,
      expiresAt INTEGER,
      zipReady INTEGER DEFAULT 0,
      zipError INTEGER DEFAULT 0,
      zipProgress INTEGER DEFAULT 0,
      uploadSuccess INTEGER DEFAULT 0
    );
  `);

  await db.exec(`
    CREATE TABLE IF NOT EXISTS files (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      galleryId TEXT,
      filename TEXT,
      originalname TEXT,
      downloads INTEGER DEFAULT 0,
      thumbnail TEXT DEFAULT NULL
    );
  `);

  await db.exec(`
    CREATE INDEX IF NOT EXISTS idx_files_gallery_id
    ON files (galleryId);
  `);

  await db.exec(`
    CREATE INDEX IF NOT EXISTS idx_files_gallery_originalname
    ON files (galleryId, originalname COLLATE NOCASE);
  `);

  const columns = {
    galleries: { zipAttempts: "INTEGER DEFAULT 0", zipNextAttempt: "INTEGER DEFAULT 0" },
    files: {
      thumbnail: "TEXT DEFAULT NULL", preview: "TEXT DEFAULT NULL", sizeBytes: "INTEGER DEFAULT 0",
      uploadedAt: "INTEGER DEFAULT NULL", lastModified: "INTEGER DEFAULT NULL", uploadPosition: "INTEGER DEFAULT NULL"
    }
  };
  for (const [table, definitions] of Object.entries(columns)) {
    const existing = await db.all(`PRAGMA table_info(${table})`);
    for (const [name, type] of Object.entries(definitions)) {
      if (existing.some(column => column.name === name)) continue;
      try {
        await db.exec(`ALTER TABLE ${table} ADD COLUMN ${name} ${type}`);
      } catch (error) {
        // The API and the worker can start at the same time.
        if (!(await db.all(`PRAGMA table_info(${table})`)).some(column => column.name === name)) throw error;
      }
    }
  }
  return db;
}

export default function initDb() {
  dbPromise ??= openDb().catch(error => {
    dbPromise = undefined;
    throw error;
  });
  return dbPromise;
}
