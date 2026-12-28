import { repairCosts, type RepairCode } from "./config";

export const areaNames = {
  front: "Front",
  rear: "Rear",
  left: "Left side",
  right: "Right side",
  roof: "Roof",
  underbody: "Underbody and frame",
  engine: "Engine bay",
  dash: "Dash",
  interior: "Interior",
  tires: "Tires and wheels",
  glass: "Glass",
  other: "Somewhere else",
};
export type Area = keyof typeof areaNames;

export const requiredViews = {
  front: "Front",
  rear: "Rear",
  left: "Left side",
  right: "Right side",
  underbody: "Underbody and frame",
  engine: "Engine bay",
  dash: "Dash with the engine running",
  interior: "Interior",
  tires: "Tires",
  vinPlate: "VIN plate",
};
export type View = keyof typeof requiredViews;

export type Confidence = "low" | "medium" | "high";

/** One thing the photo review says it can see. Never contains money. */
export type Observation = {
  photo: number;
  area: Area;
  whatIsVisible: string;
  confidence: Confidence;
  repairCode: RepairCode | null;
};

/** What the photo review service answers. */
export type ReviewReply =
  | { status: "ok"; observations: Observation[]; views: View[] }
  | { status: "limit"; until: "day" | "month" }
  | { status: "invite" }
  | { status: "off" }
  | { status: "error" };

export type Finding = {
  id: string;
  source: "photo" | "listing" | "you";
  photoId: string | null;
  area: Area;
  whatIsVisible: string;
  confidence: Confidence | null;
  repairCode: RepairCode | null;
  userStatus: "pending" | "accepted" | "removed";
  /** Repair cost as typed, in dollars with tax. */
  low: string;
  likely: string;
  high: string;
};

/** The starting cost text for a repair code. Blank when there is no code, so the user must supply a quote. */
export function startingCosts(code: RepairCode | null): Pick<Finding, "low" | "likely" | "high"> {
  if (code === null) return { low: "", likely: "", high: "" };
  const { low, likely, high } = repairCosts.value[code];
  return { low: String(low), likely: String(likely), high: String(high) };
}

export const usesStartingCosts = (finding: Finding) => {
  const start = startingCosts(finding.repairCode);
  return (
    finding.repairCode !== null &&
    start.low === finding.low &&
    start.likely === finding.likely &&
    start.high === finding.high
  );
};

export function missingViews(seen: View[]): string[] {
  return (Object.keys(requiredViews) as View[]).filter((view) => !seen.includes(view)).map((view) => requiredViews[view]);
}

const damageAreas: [words: RegExp, areas: Area[]][] = [
  [/\bfront\b/i, ["front"]],
  [/\brear\b/i, ["rear"]],
  [/\bside\b/i, ["left", "right"]],
  [/\b(top|roof)\b/i, ["roof"]],
  [/\bundercarriage\b/i, ["underbody"]],
];

/** Compares the listing's damage text with the photo findings. The photo review never sees that text. */
export function damageMismatch(primaryDamage: string, findings: Finding[]): string | null {
  const expected = damageAreas.filter(([words]) => words.test(primaryDamage)).flatMap(([, areas]) => areas);
  if (expected.length === 0) return null;
  const seen = findings.some((finding) => finding.source === "photo" && expected.includes(finding.area));
  return seen ? null : `The listing says "${primaryDamage}", but no photo finding is in that area.`;
}
