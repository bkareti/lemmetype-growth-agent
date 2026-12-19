/** npm run expire — mark items whose day has ended (23:59:59 IST) and were never published as expired. */
import "../env.js";
import { expireItems } from "../approval/store.js";
import { openDb, recordRun } from "../db/db.js";

const db = openDb();
const ids = recordRun(db, "expire", () => expireItems(db));
console.log(ids.length ? `Expired: ${ids.join(", ")}` : "Nothing to expire.");
