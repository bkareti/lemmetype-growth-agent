/** npm run dashboard — open the local approval page (127.0.0.1 only). */
import "../env.js";
import { openDb } from "../db/db.js";
import { createDashboard } from "../dashboard/server.js";
import { log } from "../log.js";
import { pathToFileURL } from "node:url";

/**
 * Starts the approval page and resolves with the port it's on. If an older approval page is
 * still running on that port (e.g. left open in another terminal), it says so and uses the next
 * free port, so you never end up clicking buttons on old code.
 */
export function startDashboard(port = Number(process.env.DASHBOARD_PORT || 4321), tries = 10): Promise<number> {
  const db = openDb();
  const { server } = createDashboard(db, { port });
  return new Promise((resolvePort, reject) => {
    server.once("error", (e: NodeJS.ErrnoException) => {
      if (e.code !== "EADDRINUSE" || tries <= 1) return reject(e);
      log.warn(
        `port ${port} is taken, probably by an older approval page still running. Close it with: lsof -ti tcp:${port} | xargs kill   (using port ${port + 1} for now)`,
      );
      db.close();
      startDashboard(port + 1, tries - 1).then(resolvePort, reject);
    });
    server.listen(port, "127.0.0.1", () => {
      log.info(`approval page: http://127.0.0.1:${port}  (Ctrl+C to stop)`);
      resolvePort(port);
    });
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) void startDashboard();
