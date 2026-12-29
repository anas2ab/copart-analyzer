import type { Brand, Inputs } from "./calc";
import { damageRepairs, repairCosts, type RepairCode } from "./config";

export type ParsedListing = Partial<{
  year: string;
  make: string;
  model: string;
  odometerKm: string;
  ownershipText: string;
  brand: Brand;
  vehicleType: Inputs["vehicleType"];
  yardProvince: string;
  currentBid: string;
  primaryDamage: string;
  secondaryDamage: string;
  highlights: string;
  notes: string;
}>;

export const provinceNames: Record<string, string> = {
  ON: "Ontario",
  AB: "Alberta",
  BC: "British Columbia",
  MB: "Manitoba",
  NB: "New Brunswick",
  NL: "Newfoundland and Labrador",
  NS: "Nova Scotia",
  NT: "Northwest Territories",
  NU: "Nunavut",
  PE: "Prince Edward Island",
  QC: "Quebec",
  SK: "Saskatchewan",
  YT: "Yukon",
};

type Key = "ownership" | "odometer" | "damage" | "damage2" | "keys" | "bid" | "location" | "notes" | "highlights" | "type" | "skip";
const labels: [pattern: RegExp, key: Key][] = [
  [/^(title code|title type|title|ownership( type| document)?|sale document|document type|brand)$/, "ownership"],
  [/^odometer( reading)?$/, "odometer"],
  [/^(primary damage|damage)$/, "damage"],
  [/^secondary damage$/, "damage2"],
  [/^(has )?keys?$/, "keys"],
  [/^(current bid|high bid|bid)$/, "bid"],
  [/^((sale |lot |yard )?location|yard( name)?)$/, "location"],
  [/^((special |lot |additional |seller )?notes?|comments?|announcements?)$/, "notes"],
  [/^highlights?$/, "highlights"],
  [/^vehicle type$/, "type"],
  // Known labels we do not use. Listing them stops their text from running into the notes.
  [
    /^(lot( number| #)?|vin|estimated retail value|retail value|cylinders|colou?r|body style|engine( type)?|transmission|drive|fuel|sale (date|name|status)|time left|last updated|item #?|grid\/row|lane\/item.*|bid status)$/,
    "skip",
  ],
];
const keyFor = (text: string) => labels.find(([pattern]) => pattern.test(text.trim().toLowerCase()))?.[1];

function readBrand(text: string): Brand {
  const rest = text.replace(/\bno brand\b|\bclean title\b/gi, "NONE").replace(/\bnon[- ]?repairable\b/gi, "IRREPARABLE");
  const found = (["NONE", "REBUILT", "SALVAGE", "IRREPARABLE"] as const).filter((brand) =>
    new RegExp(`\\b${brand}\\b`, "i").test(rest),
  );
  return found.length === 1 ? found[0]! : "UNKNOWN";
}

function readProvince(text: string): string | undefined {
  const code = text.match(/\b(ON|AB|BC|MB|NB|NL|NS|NT|NU|PE|QC|SK|YT)\b/)?.[1];
  return code ?? Object.keys(provinceNames).find((key) => text.toLowerCase().includes(provinceNames[key]!.toLowerCase()));
}

/** Copart's links carry a few facts, such as /lot/123/clean-title-2019-ram-1500-on-toronto. */
function readLink(text: string) {
  const slug = text.match(/copart\.(?:ca|com)\/lot\/\d+\/([a-z0-9-]+)/i)?.[1]?.toLowerCase();
  const [, title, year, name, province] = slug?.match(/^(?:(.+?)-)?((?:19|20)\d{2})-(.+)-(on|ab|bc|mb|nb|nl|ns|nt|nu|pe|qc|sk|yt)-[a-z-]+$/) ?? [];
  if (!year || !name || !province) return undefined;
  return { title: title?.replace(/-/g, " "), vehicle: `${year} ${name.replace(/-/g, " ").toUpperCase()}`, province: province.toUpperCase() };
}

const inline =
  /^(odometer(?: reading)?|primary damage|secondary damage|current bid|high bid|title (?:code|type)|(?:sale |yard )?location|highlights?|vehicle type)\s+(\S.*)$/i;
const titlePhrase = /\b(clean|salvage|rebuilt|irreparable|non-?repairable) title\b/i;

const twoWordMakes = /^(land rover|range rover|alfa romeo|aston martin|mercedes benz|harley davidson|am general|moto guzzi|royal enfield|indian motorcycle)\b/i;

/** Reads what it can from pasted text. A field it cannot find is left out, never guessed. */
export function parseListing(text: string): ParsedListing {
  const link = readLink(text);
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const values = new Map<Key, string[]>();
  const loose: string[] = [];

  let open: Key | undefined;
  for (const line of lines) {
    const [, label, value = ""] = line.match(/^([^:\t]{2,40})[:\t]\s*(.*)$/) ?? line.match(inline) ?? [];
    const key = keyFor(label ?? line);
    if (key) {
      open = key;
      if (value) values.set(key, [...(values.get(key) ?? []), value]);
      if (value && key !== "notes") open = undefined;
    } else if (open) {
      values.set(open, [...(values.get(open) ?? []), line]);
      if (open !== "notes") open = undefined;
    } else loose.push(line);
  }
  const first = (key: Key) => values.get(key)?.[0];

  const result: ParsedListing = {};
  const vehicles = loose.filter((line) => /^(19|20)\d{2}\s+[a-z]/i.test(line));
  const linkYear = link?.vehicle.slice(0, 4);
  const vehicle = vehicles.find((line) => line.startsWith(linkYear ?? "")) ?? link?.vehicle;
  const title = vehicle?.match(/^(\d{4})\s+(\S.*)$/);
  if (title) {
    const [, year, name] = title as unknown as [string, string, string];
    const make = name.match(twoWordMakes)?.[0] ?? name.split(/\s+/)[0]!;
    result.year = year;
    result.make = make;
    result.model = name.slice(make.length).trim();
  }

  // "Clean Title ( NU - ON )" is the page's own wording. Menus say "Clean title" too, so prefer one with a code.
  const phrases = loose.filter((line) => titlePhrase.test(line) && line.length < 60);
  const phrase = phrases.find((line) => line.includes("(")) ?? link?.title ?? phrases[0];
  const ownership = values.get("ownership")?.join(" ");
  const texts = [ownership, phrase].filter((item) => item !== undefined);
  if (texts.length > 0) {
    const brands = texts.map(readBrand);
    result.brand = brands.find((brand) => brand !== "UNKNOWN") ?? "UNKNOWN";
    result.ownershipText = texts[Math.max(0, brands.findIndex((brand) => brand !== "UNKNOWN"))]!;
  }

  const odometer = first("odometer")?.match(/(\d[\d,]*)\s*(km|kilomet|mi)?/i);
  if (odometer) {
    const distance = Number(odometer[1]!.replace(/,/g, ""));
    result.odometerKm = String(odometer[2]?.toLowerCase() === "mi" ? Math.round(distance * 1.609344) : distance);
  }

  const bid = first("bid");
  const amount = bid?.match(/\d[\d,]*(\.\d{1,2})?/)?.[0];
  if (bid && amount && !/usd|us\$/i.test(bid)) result.currentBid = String(Number(amount.replace(/,/g, "")));

  // Search results write it as "Minor Dent/Scratches Damage", with no label.
  const damage =
    first("damage") ??
    loose
      .map((line) => line.match(/^([a-z /&-]{3,30}) damage$/i)?.[1])
      .find((name) => name && damageRepairs.value.some(({ match }) => match.test(name)));
  if (damage) result.primaryDamage = damage;
  const damage2 = first("damage2");
  if (damage2 && /[a-z]/i.test(damage2)) result.secondaryDamage = damage2;
  // A whole page can explain "Run and Drive" elsewhere, so a labelled highlight wins.
  const highlights = first("highlights");
  if (/\brun\s*(and|&)\s*drive\b/i.test(highlights ?? text)) result.highlights = "Run and Drive";
  else if (highlights) result.highlights = highlights;
  const type = first("type");
  if (type) result.vehicleType = /motorcycle/i.test(type) ? "MOTORCYCLE" : "LIGHT";
  const place = first("location") ?? loose.find((line) => /^[A-Z]{2} - (?!permit)[a-z .'-]+$/i.test(line) && readBrand(line) === "UNKNOWN");
  const province = readProvince(place ?? "") ?? link?.province;
  if (province) result.yardProvince = province;

  const unlabelled = loose.filter((line) => {
    const { frameFailed, frameRust, issues } = readNotes(line);
    return frameFailed || frameRust || issues.length > 0;
  });
  const noKeys = /^no\b/i.test(first("keys") ?? "") ? ["NO KEYS"] : [];
  const notActual = /not actual/i.test(first("odometer") ?? "") ? ["ODOMETER NOT ACTUAL"] : [];
  const notes = [...(values.get("notes") ?? []), ...unlabelled, ...noKeys, ...notActual];
  if (notes.length > 0) result.notes = notes.join("\n");
  return result;
}

export type NoteIssue = { id: string; label: string; repairCode: RepairCode };

const broken = "damag\\w*|bent|broken|crack\\w*|rotten|rotted|twisted|kinked|buckled|compromised|fail\\w*|holes?";
const filler =
  "visible|apparent|known|obvious|reported|noted|signs?|evidence|indications?|of|any|the|to|on|damage|rust|bent|damaged|structural|major|significant|or|unibody|further|other";
const noFrame = [
  new RegExp(`\\b(no|without|nil|free of|zero)\\s+((${filler})\\s+){0,6}frame\\b`, "g"),
  new RegExp(
    `\\bframe\\s+(damage\\s+|rust\\s+)?((is|was|has)\\s+)?(not|isn't|no)\\s+(been\\s+)?(${broken}|rust\\w*|noted|found|reported|visible|seen|evident|observed)`,
    "g",
  ),
  /\bframe (damage|rust)\s*[:=-]?\s*(no|none|nil|n\/a)\s*$/g,
];
const otherFrames = /\b(windows?|doors?|windshield|licen[cs]e plate|plate|seat|sunroof|radiator|mirror|bed) frame\b/g;
const fault = /not (work|function|operat)|inop|fault|light|warning|issue|problem|defect|fail|disabled|missing|doesn't|does not/;

/** True when a clause names the part and a problem with it, and does not say there is none. */
const reports = (clause: string, part: string, problem: RegExp) =>
  new RegExp(`\\b(${part})\\b`).test(clause) &&
  problem.test(clause) &&
  !new RegExp(`\\b(no|without) ((known|visible|reported|apparent) )?(${part})\\b`).test(clause);

const issueRules: { issue: NoteIssue; found: (clause: string) => boolean }[] = [
  {
    issue: { id: "listing-abs", label: "ABS reported as not working", repairCode: "ABS" },
    found: (clause) => /\babs\b|anti-?lock/.test(clause) && fault.test(clause) && !/\bno (known )?(abs|anti-?lock)/.test(clause),
  },
  {
    issue: { id: "listing-airbags", label: "Airbags reported as deployed or faulty", repairCode: "AIRBAGS" },
    found: (clause) =>
      /air ?bags?/.test(clause) &&
      (/deployed|blown/.test(clause) || fault.test(clause)) &&
      !/not (been )?deployed|\bno (known )?air ?bag/.test(clause),
  },
  {
    issue: { id: "listing-engine-light", label: "Engine warning light reported", repairCode: "ENGINE_LIGHT" },
    found: (clause) => /check[- ]engine|engine light/.test(clause) && !/\bno (check[- ]engine|engine light)/.test(clause),
  },
  {
    issue: { id: "listing-engine", label: "Engine fault reported", repairCode: "ENGINE" },
    found: (clause) =>
      reports(clause, "engine|motor", /knock|seized|blown|noise|damage|overheat|misfire|bad|inop|fail|not (run|start|turn)/) ||
      /(does not|doesn't|will not|won't|no) start/.test(clause),
  },
  {
    issue: { id: "listing-transmission", label: "Transmission fault reported", repairCode: "TRANSMISSION" },
    found: (clause) => reports(clause, "transmission", fault) || reports(clause, "transmission", /slip|noise|damage|bad|blown/),
  },
  {
    issue: { id: "listing-brakes", label: "Brake fault reported", repairCode: "BRAKES" },
    found: (clause) => reports(clause, "brakes?", fault) || reports(clause, "brakes?", /bad|seized|worn|noise/),
  },
  {
    issue: { id: "listing-suspension", label: "Suspension or steering fault reported", repairCode: "SUSPENSION" },
    found: (clause) =>
      reports(clause, "suspension|steering", fault) ||
      reports(clause, "suspension|steering", /bad|bent|broken|damage|worn|noise|loose/),
  },
  {
    issue: { id: "listing-rust", label: "Body rust reported", repairCode: "RUST_PATCH" },
    found: (clause) => /\brust/.test(clause) && !/\b(sub)?frame\b|\b(no|not|without|free of)\b/.test(clause),
  },
  {
    issue: { id: "listing-key", label: "No key", repairCode: "KEY" },
    found: (clause) => /\b(no|missing|without) (the )?keys?\b|\bkeys? (is |are )?(missing|not )/.test(clause),
  },
];

const parts: [pattern: RegExp, code: RepairCode][] = [
  [/bumper/, "BUMPER"],
  [/grill/, "GRILLE"],
  [/head ?(light|lamp)/, "HEADLIGHT"],
  [/tail ?(light|lamp)/, "TAILLIGHT"],
  [/\bhood\b/, "HOOD"],
  [/fender/, "FENDER"],
  [/quarter|(box|bed) ?side/, "QUARTER"],
  [/tail ?gate|lift ?gate|trunk|deck ?lid/, "TAILGATE"],
  [/\bdoors?\b/, "DOOR"],
  [/\broof\b/, "ROOF"],
  [/mirror/, "MIRROR"],
  [/windshield|\bglass\b|\bwindows?\b/, "GLASS"],
  [/\b(wheels?|rims?|tires?)\b/, "WHEEL"],
  [/radiator|condenser/, "COOLING"],
];
const harmed = /dent|scratch|scrape|chip|crack|broken|smashed|shatter|missing|damage|dmg|replacement|bent|torn|flat\b/;
const severe = /severe|major|replacement|missing|broken|smashed|shatter|crack|bent|torn/;

/** Reads condition report lines such as "Right Front Fender-Severe Damage (Replacement Required)". */
function partIssue(clause: string): NoteIssue | undefined {
  const code = parts.find(([pattern]) => pattern.test(clause))?.[1];
  if (!code || !harmed.test(clause) || /\b(no|not|without|free of)\b/.test(clause)) return undefined;
  const { name } = repairCosts.value[code];
  return severe.test(clause) || !/dent|scratch|scrape|chip|paint/.test(clause)
    ? { id: `part-${code}`, label: `${name} damage reported`, repairCode: code }
    : { id: `dent-${code}`, label: `${name}: dent or scratch reported`, repairCode: "DENT" };
}

/** Finds problems the seller reports. "No frame damage" is never treated as proof that the frame is sound. */
export function readNotes(notes: string): { frameFailed: boolean; frameRust: boolean; issues: NoteIssue[] } {
  const clauses = notes.toLowerCase().split(/[.;,!\n]+/).map((clause) => clause.trim().replace(/\s+/g, " "));
  const frames = clauses
    .map((clause) => noFrame.reduce((rest, pattern) => rest.replace(pattern, " "), clause.replace(otherFrames, " ")))
    .filter((clause) => /\b(sub)?frame\b/.test(clause));
  return {
    frameFailed: frames.some((clause) => new RegExp(`\\b(${broken})\\b`).test(clause)),
    frameRust: frames.some((clause) => /\b(rust\w*|corro\w*)\b/.test(clause)),
    issues: [
      ...issueRules.filter(({ found }) => clauses.some(found)).map(({ issue }) => issue),
      ...new Map(clauses.map(partIssue).filter((issue) => issue !== undefined).map((issue) => [issue.id, issue])).values(),
    ],
  };
}
