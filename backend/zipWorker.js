import { setTimeout as delay } from "node:timers/promises";
import initDb from "./database.js";
import buildZip from "./createZipInBackground.js";

import { trafficGuard } from "./traffic.js";

const retryDelays = [15_000, 60_000, 5 * 60_000];
const db = await initDb();

async function checkTraffic() {
  try {
    const row = await db.get("SELECT state FROM traffic ORDER BY month DESC LIMIT 1");
    trafficGuard.refresh(row ? JSON.parse(row.state) : null);
  } catch {
    trafficGuard.refresh(null);
  }
}
await checkTraffic();
setInterval(checkTraffic, 2000).unref();

// PM2 runs one worker. Pending rows remain eligible if the process dies
// before it finishes the archive or records the next attempt.
while (true) {
  try {
    if (trafficGuard.blocked()) {
      await delay(2000);
      continue;
    }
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
