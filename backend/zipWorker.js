import { setTimeout as delay } from "node:timers/promises";
import initDb from "./database.js";
import buildZip from "./createZipInBackground.js";

const retryDelays = [15_000, 60_000, 5 * 60_000];
const db = await initDb();

// PM2 runs one worker. Pending rows remain eligible if the process dies
// before it finishes the archive or records the next attempt.
while (true) {
  try {
    const now = Date.now();
    const job = await db.get(
      `SELECT id, zipAttempts FROM galleries
       WHERE uploadSuccess = 1 AND zipReady = 0 AND zipError = 0
         AND expiresAt > ? AND zipNextAttempt <= ?
       ORDER BY zipNextAttempt, createdAt LIMIT 1`,
      [now, now]
    );
    if (job) {
      await buildZip(job.id, { retryDelay: retryDelays[job.zipAttempts] });
      continue;
    }
  } catch (error) {
    console.error("ZIP-Worker:", error);
  }
  await delay(2000);
}
