// ECC's theme for 2027. Everything the Home section says lives here.

/** Unset: previews show it; the live site waits for 1 January 2027 (India time). "on" shows it now, "off" keeps it hidden. */
const SWITCH = process.env.NEXT_PUBLIC_TAKE_SHAPE;
const OPENS = Date.parse("2027-01-01T00:00:00+05:30");
const CLOSES = Date.parse("2028-01-01T00:00:00+05:30");

export function takeShapeLive(now: number): boolean {
  if (SWITCH === "on") return true;
  if (SWITCH === "off") return false;
  if (process.env.TAKE_SHAPE_PREVIEW === "1") return true;
  return now >= OPENS && now < CLOSES;
}

type Quarter = { name: string; dates: string; opens: string; from: number; scripture?: string; practice?: string; how?: string };

/** Add each quarter's scripture, practice and how-to when they are agreed. */
export const QUARTERS: Quarter[] = [
  {
    name: "Q1",
    dates: "Jan – Mar",
    opens: "1 January",
    from: OPENS,
    scripture: "Luke 6:46–49",
    practice: "Hear one thing. Do it.",
    how: "Each week, read the passage. Choose one thing you hear from Jesus and do it before Sunday.",
  },
  { name: "Q2", dates: "Apr – Jun", opens: "1 April", from: Date.parse("2027-04-01T00:00:00+05:30") },
  { name: "Q3", dates: "Jul – Sep", opens: "1 July", from: Date.parse("2027-07-01T00:00:00+05:30") },
  { name: "Q4", dates: "Oct – Dec", opens: "1 October", from: Date.parse("2027-10-01T00:00:00+05:30") },
];

/** 0 to 3. Before the year starts (previews) it is the first quarter. */
export function currentQuarter(now: number): number {
  return Math.max(0, QUARTERS.filter((q) => now >= q.from).length - 1);
}
