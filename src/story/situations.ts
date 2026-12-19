import type { StoryFormat } from "./schema.js";

/**
 * Situations for the daily AI-character story. One is picked per day, never the same one twice
 * in a row. Everything a character says about the app must still come from product_facts.md.
 */
export interface Situation {
  id: string;
  format: StoryFormat;
  brief: string;
  factIds: string[];
}

export const SITUATIONS: Situation[] = [
  { id: "js-client-reply", format: "junior-senior", brief: "A junior at an IT office freezes over an English reply to a client. A senior colleague shows them how to say it in Telugu-English and get a clean English message.", factIds: ["F05", "F06"] },
  { id: "js-manager-message", format: "junior-senior", brief: "A junior is scared to message the manager. The senior suggests saying it and switching the tone to Professional.", factIds: ["F06", "F03"] },
  { id: "js-correction", format: "junior-senior", brief: "A junior keeps deleting and retyping a meeting time. The senior shows they can just say 'no wait' mid-sentence.", factIds: ["F04"] },
  { id: "js-action-button", format: "junior-senior", brief: "Walking to a meeting, a senior shows the junior how one press of the iPhone Action Button starts dictation.", factIds: ["F02"] },
  { id: "student-senior-chat", format: "student", brief: "An engineering student needs to message a senior about a project in proper English; says it in Kannada-English, sends clean English.", factIds: ["F05"] },
  { id: "student-lecture-notes", format: "student", brief: "After class a student quickly says their notes out loud, ums and all, and gets clean text to share with friends.", factIds: ["F03"] },
  { id: "student-professor-mail", format: "student", brief: "A student must email a professor for an extension; says it casually, switches to Professional tone.", factIds: ["F06"] },
  { id: "day-auto-update", format: "day-in-life", brief: "A sales rep in an auto between client visits sends a long update by voice instead of typing on a bumpy ride.", factIds: ["F02", "F03"] },
  { id: "day-mom-wfh", format: "day-in-life", brief: "A working parent at home replies to a team chat by voice in Hindi-English while cooking.", factIds: ["F05"] },
  { id: "creator-first-try", format: "creator-skit", brief: "A tech creator character (clearly a skit) tries the app on camera for the first time: speaks messy Hinglish, reacts to the clean English.", factIds: ["F05", "F03"] },
  { id: "creator-privacy", format: "creator-skit", brief: "A creator character (clearly a skit) points out the app needs no account and has no ads, while dictating a message.", factIds: ["F07", "F08"] },
  { id: "user-standup", format: "user-skit", brief: "Short skit: an employee shows a friend how they write standup updates by voice now. Show the use, no results or numbers.", factIds: ["F03", "F02"] },
  { id: "user-trial", format: "user-skit", brief: "Short skit: a friend asks how to try it; the other says Pro has a 7-day free trial and shows Clean mode.", factIds: ["F09", "F03"] },
];

const dayNo = (date: string) => Math.floor(Date.parse(`${date}T00:00:00Z`) / 86_400_000);

/** A different situation each day (seeded by date), never yesterday's. */
export function pickSituation(date: string, lastId: string | null, list = SITUATIONS): Situation {
  const n = dayNo(date);
  let i = (n * 7 + 3) % list.length;
  if (list[i].id === lastId) i = (i + 1) % list.length;
  return list[i];
}
