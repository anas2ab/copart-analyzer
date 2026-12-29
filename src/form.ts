import { type Brand, type FrameStatus, type Inputs, type Level, type Need, ontarioBrand } from "./calc";
import {
  brokerFlat,
  brokerPercent,
  type ConfigValue,
  damageRepairs,
  outsideOntarioTaxPercent,
  registrationCost,
  type RepairCode,
  repairCosts,
  safetyCost,
  startingContingency,
  storageCost,
  structuralInspectionCost,
  towingCosts,
  wearRepairs,
} from "./config";
import { type ParsedListing, readNotes } from "./listing";

export const fieldLabels = {
  currentBid: "Current bid",
  budget: "Your budget",
  repairLow: "Low repair cost",
  repairLikely: "Likely repair cost",
  repairHigh: "High repair cost",
  tow: "Towing",
  safety: "Safety inspection",
  structuralInspection: "Structural inspection",
  registration: "Permit and plates",
  storage: "Storage",
  contingency: "Contingency",
  brokerFlat: "Broker's flat fee",
  brokerPercent: "Broker's percentage",
  outsideOntarioTax: "Invoice tax rate for a yard outside Ontario",
  comparable1: "Comparable price 1",
  comparable2: "Comparable price 2",
  comparable3: "Comparable price 3",
  comparable4: "Comparable price 4",
  comparable5: "Comparable price 5",
  askingDiscount: "Asking price discount",
  requiredMargin: "Required margin",
  costBid: "Show costs for a bid of",
};
export type NumberField = keyof typeof fieldLabels;

/** What the user typed, kept as text so a blank field stays different from zero. */
export const emptyForm = {
  year: "",
  make: "",
  model: "",
  odometerKm: "",
  ownershipText: "",
  primaryDamage: "",
  secondaryDamage: "",
  highlights: "",
  notes: "",
  brand: "UNKNOWN" as Brand,
  vehicleType: "LIGHT" as Inputs["vehicleType"],
  yardProvince: "",
  frame: "UNKNOWN" as FrameStatus,
  frameCheckedBy: "",
  frameCheckedOn: "",
  bidMode: "live" as Inputs["bidMode"],
  licensedDealer: false,
  privateSale: false,
  currentBid: "",
  budget: "",
  repairLow: "",
  repairLikely: "",
  repairHigh: "",
  tow: "",
  safety: "",
  structuralInspection: "",
  registration: "",
  storage: "",
  contingency: String(startingContingency.value),
  brokerFlat: String(brokerFlat.value),
  brokerPercent: String(brokerPercent.value),
  outsideOntarioTax: "",
  comparable1: "",
  comparable2: "",
  comparable3: "",
  comparable4: "",
  comparable5: "",
  askingDiscount: "",
  requiredMargin: "",
  costBid: "",
};
export type Form = typeof emptyForm;

const percentFields: string[] = ["brokerPercent", "outsideOntarioTax", "askingDiscount"] satisfies NumberField[];
export const isPercent = (field: NumberField) => percentFields.includes(field);
export const MAX_DOLLARS = 250_000;

/** null is blank, undefined is unreadable. */
export function parseNumber(text: string, percent = false): number | null | undefined {
  const cleaned = text.replace(/[$,%\s]/g, "");
  if (cleaned === "") return text.trim() === "" ? null : undefined;
  if (!(percent ? /^\d+(\.\d{1,4})?$/ : /^\d+(\.\d{1,2})?$/).test(cleaned)) return undefined;
  const value = Number(cleaned);
  return value <= (percent ? 100 : MAX_DOLLARS) ? value : undefined;
}
export const parseField = (field: NumberField, text: string) => parseNumber(text, isPercent(field));

const toCents = (dollars: number | null | undefined) => (dollars == null ? null : Math.round(dollars * 100));

export const vehicleName = (form: Form) => [form.year, form.make, form.model].filter(Boolean).join(" ") || "Your vehicle";

export const LISTING_NOTES = "Listing notes";

const reported = (form: Form) => readNotes(`${form.primaryDamage}\n${form.secondaryDamage}\n${form.notes}`);

/** Keeps the frame status in step with the listing, without undoing the user's own answer. */
export function syncNotes(form: Form): Form {
  const { frameFailed } = reported(form);
  const setByNotes = form.frame === "FAILED" && form.frameCheckedBy === LISTING_NOTES;
  if (frameFailed && form.frame === "UNKNOWN") {
    return { ...form, frame: "FAILED", frameCheckedBy: LISTING_NOTES, frameCheckedOn: "" };
  }
  return !frameFailed && setByNotes ? { ...form, frame: "UNKNOWN", frameCheckedBy: "" } : form;
}

/** A new listing is a new vehicle, so only what belongs to the buyer is kept. */
export function applyListing(form: Form, parsed: ParsedListing): Form {
  const { budget, bidMode, licensedDealer, brokerFlat, brokerPercent, contingency } = form;
  return syncNotes({ ...emptyForm, budget, bidMode, licensedDealer, brokerFlat, brokerPercent, contingency, ...parsed });
}

export type Repair = { name: string; reason: string; certainty: "likely" | "possible" } & Record<Level, number | null>;

/**
 * Repairs the listing points to, in dollars. A likely repair counts at every level. A possible one counts only in the
 * high total, at its usual price. Damage that is unknown or not listed has blank costs, never zero.
 */
export function listedRepairs(form: Form): Repair[] {
  const damage = [form.primaryDamage, form.secondaryDamage].map((text) => text.trim()).filter(Boolean);
  const { issues } = reported(form);
  const found = new Map<string, Repair>();
  const likely = (code: RepairCode, reason: string, key: string = code) =>
    found.set(key, { ...repairCosts.value[code], reason, certainty: "likely" });
  const possible = (code: RepairCode, reason: string) => {
    const { name, likely: high } = repairCosts.value[code];
    if (!found.has(code)) found.set(code, { name, reason, certainty: "possible", low: 0, likely: 0, high });
  };
  const unknown = (reason: string) =>
    found.set(reason, { name: "Unknown damage", reason, certainty: "likely", low: null, likely: null, high: null });

  const types = damage.map((text) => ({ reason: `Damage listed: ${text}`, type: damageRepairs.value.find(({ match }) => match.test(text)) }));
  if (types.length === 0) unknown("The listing text names no damage");
  for (const { type, reason } of types) {
    if (!type) unknown(reason);
    for (const code of type?.likely ?? []) if (!found.has(code)) likely(code, reason);
  }
  // A named part says more than the damage type, so it replaces that entry.
  if (issues.some((issue) => issue.repairCode === "DENT")) found.delete("DENT");
  for (const { id, label, repairCode } of issues) likely(repairCode, label, repairCode === "DENT" ? id : repairCode);

  for (const { type, reason } of types) for (const code of type?.possible ?? []) possible(code, reason);
  const km = Number(form.odometerKm.replace(/[,\s]/g, ""));
  for (const code of wearRepairs.value.find(({ fromKm }) => km >= fromKm)?.possible ?? []) {
    possible(code, `Wear at ${km.toLocaleString("en-CA")} km`);
  }
  if (!/run\s*(and|&)\s*drive/i.test(form.highlights)) possible("NOT_DRIVEN", 'Not listed as "Run and Drive"');
  return [...found.values()];
}
export const enteredRepairs = (form: Form) => [form.repairLow, form.repairLikely, form.repairHigh].some((text) => text.trim());

/** What the tool uses for a cost the user leaves blank. */
export function estimateFor(field: NumberField, form: Form): Pick<ConfigValue<number>, "value" | "status"> | undefined {
  const { yardProvince } = form;
  switch (field) {
    case "tow": {
      const value = towingCosts.value[yardProvince];
      return value === undefined ? undefined : { value, status: towingCosts.status };
    }
    case "safety":
      return safetyCost;
    case "structuralInspection":
      return ontarioBrand(form) === "SALVAGE" ? structuralInspectionCost : undefined;
    case "registration":
      return registrationCost;
    case "storage":
      return storageCost;
    case "outsideOntarioTax":
      return yardProvince === "" || yardProvince === "ON" ? undefined : outsideOntarioTaxPercent;
  }
}
const estimatedFields = ["tow", "safety", "structuralInspection", "registration", "storage", "outsideOntarioTax"] as const;

/** False for a blank, unreadable or future date. */
export const hasHappened = (date: string) => new Date(date) <= new Date();

export function toInputs(form: Form): Inputs {
  const blank = (field: NumberField) => parseField(field, form[field]) === null;
  const number = (field: NumberField) =>
    parseField(field, form[field]) ?? (blank(field) ? (estimateFor(field, form)?.value ?? null) : null);
  const cents = (field: NumberField) => toCents(number(field));
  const comparables = (["comparable1", "comparable2", "comparable3", "comparable4", "comparable5"] as const).map(cents);

  const own = enteredRepairs(form);
  const listed = listedRepairs(form);
  const repairs = (level: Level, field: NumberField) => {
    if (own) return cents(field);
    return listed.reduce<number | null>(
      (total, { [level]: cost }) => (total === null || cost === null ? null : total + cost * 100),
      0,
    );
  };

  const otherNeeds: Need[] = (Object.keys(fieldLabels) as NumberField[])
    .filter((field) => parseField(field, form[field]) === undefined)
    .map((field) => ({ label: `${fieldLabels[field]} (not a valid number)`, field }));
  if (form.frame === "CHECKED_OK" && !(form.frameCheckedBy.trim() && hasHappened(form.frameCheckedOn))) {
    otherNeeds.push({ label: "Who checked the frame, and when", field: "frameCheckedBy" });
  }

  return {
    brand: form.brand,
    vehicleType: form.vehicleType,
    yardProvince: form.yardProvince,
    frame: form.frame,
    bidMode: form.bidMode,
    licensedDealer: form.licensedDealer,
    privateSale: form.privateSale,
    currentBidCents: cents("currentBid"),
    outsideOntarioTaxPercent: number("outsideOntarioTax"),
    brokerFlatCents: cents("brokerFlat"),
    brokerPercent: number("brokerPercent"),
    repairsCents: {
      low: repairs("low", "repairLow"),
      likely: repairs("likely", "repairLikely"),
      high: repairs("high", "repairHigh"),
    },
    repairsStatus: own ? "entered" : repairCosts.status,
    towCents: cents("tow"),
    safetyCents: cents("safety"),
    structuralInspectionCents: cents("structuralInspection"),
    registrationCents: cents("registration"),
    storageCents: cents("storage"),
    contingencyCents: cents("contingency"),
    budgetCents: cents("budget"),
    comparablesCents: comparables.filter((value) => value !== null),
    askingDiscountPercent: number("askingDiscount"),
    requiredMarginCents: cents("requiredMargin"),
    estimated: Object.fromEntries(
      estimatedFields.filter(blank).map((field) => [field, estimateFor(field, form)?.status]),
    ),
    otherNeeds,
  };
}
