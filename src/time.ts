/** Times in this project are IST (UTC+05:30, no DST). */
const IST_MS = 5.5 * 3600_000;
export const todayIst = (now = new Date()) => new Date(now.getTime() + IST_MS).toISOString().slice(0, 10);
/** The instant of HH:MM IST on the given IST date. */
export const istInstant = (date: string, hhmm: string) => new Date(`${date}T${hhmm}:00+05:30`);
export const DEFAULT_PUBLISH_TIME = process.env.PUBLISH_TIME_IST || "18:30";
