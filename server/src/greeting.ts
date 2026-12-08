import type { BunnyState } from "./types.js";

export interface Greeting {
  text: string;
  state: BunnyState;
  /** Both ears up — the folded ear springs upright. */
  excited: boolean;
  awayMs: number | null;
  bucket: "first" | "same_day" | "days" | "week" | "month";
}

const pick = <T>(arr: T[], seed: number) => arr[Math.abs(seed) % arr.length];

const LINES = {
  first: [
    "Oh hey, a new human! I'm Job Bunny. I find jobs; you take the credit.",
    "Hi! I'm Job Bunny. Point me at a job market and I'll start digging.",
  ],
  same_day: ["Back already? I respect the hustle.", "Twice in one day. Someone's motivated.", "You again! Good. I had thoughts."],
  days: [
    "Look who decided to be productive.",
    "A few days off? Bold. Let's get back to it.",
    "Welcome back. The job market missed you. Probably.",
  ],
  week: [
    "Long time no see! I've been busy.",
    "A whole week! I've been holding down the fort.",
    "There you are. I kept the lights on and the listings warm.",
  ],
  month: [
    "YOU'RE ALIVE! I was about to file a missing-person report.",
    "A MONTH?! I nearly took up knitting.",
    "The prodigal human returns! Quick, let's pretend no time passed.",
  ],
} as const;

/**
 * Greeting depends on wall-clock time since the last visit, computed in the user's
 * local timezone so "same day" means the same calendar day where they are.
 */
export function buildGreeting(lastVisitIso: string | null, now = new Date(), timeZone?: string): Greeting {
  if (!lastVisitIso) {
    return { text: pick([...LINES.first], now.getTime()), state: "excited", excited: true, awayMs: null, bucket: "first" };
  }
  const last = new Date(lastVisitIso);
  const awayMs = Math.max(0, now.getTime() - last.getTime());
  const days = awayMs / 86_400_000;
  const sameCalendarDay = localDateKey(last, timeZone) === localDateKey(now, timeZone);

  let bucket: Greeting["bucket"];
  if (days >= 28) bucket = "month";
  else if (days >= 7) bucket = "week";
  else if (!sameCalendarDay) bucket = "days";
  else bucket = "same_day";

  const excited = bucket === "week" || bucket === "month";
  const seed = Math.floor(now.getTime() / 60_000);
  return { text: pick([...LINES[bucket]], seed), state: excited ? "excited" : "greeting", excited, awayMs, bucket };
}

export function localDateKey(d: Date, timeZone?: string): string {
  const fmt = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" });
  return fmt.format(d); // YYYY-MM-DD
}
