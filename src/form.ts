import { type Brand, type FrameStatus, type Inputs, type Level, type Need } from "./calc";
import { brokerFlat, brokerPercent, repairCosts, startingContingency } from "./config";
import { type Finding, startingCosts, usesStartingCosts } from "./findings";
import { type ParsedListing, readNotes } from "./listing";

export const fieldLabels = {
  currentBid: "Current bid",
  budget: "Your budget",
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
  highlights: "",
  notes: "",
  brand: "UNKNOWN" as Brand,
  vehicleType: "LIGHT" as Inputs["vehicleType"],
  yardProvince: "",
  frame: "UNKNOWN" as FrameStatus,
  frameCheckedBy: "",
  frameCheckedOn: "",
  findings: [] as Finding[],
  noRepairs: false,
  bidMode: "live" as Inputs["bidMode"],
  licensedDealer: false,
  privateSale: false,
  currentBid: "",
  budget: "",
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
export const acceptedFindings = (form: Form) => form.findings.filter((finding) => finding.userStatus === "accepted");

export const LISTING_NOTES = "Listing notes";

/** Keeps the frame status and listing findings in step with the notes, without undoing the user's choices. */
export function syncNotes(form: Form): Form {
  const { frameFailed, issues } = readNotes(`${form.primaryDamage}\n${form.notes}`);
  const setByNotes = form.frame === "FAILED" && form.frameCheckedBy === LISTING_NOTES;
  const frame: Partial<Form> =
    frameFailed && form.frame === "UNKNOWN"
      ? { frame: "FAILED", frameCheckedBy: LISTING_NOTES, frameCheckedOn: "" }
      : !frameFailed && setByNotes
        ? { frame: "UNKNOWN", frameCheckedBy: "" }
        : {};

  const fromListing = issues.map(
    ({ id, ...issue }): Finding =>
      form.findings.find((finding) => finding.id === id) ?? {
        ...issue,
        id,
        source: "listing",
        photoId: null,
        confidence: null,
        userStatus: "pending",
        ...startingCosts(issue.repairCode),
      },
  );
  return {
    ...form,
    ...frame,
    findings: [...fromListing, ...form.findings.filter((finding) => finding.source !== "listing")],
  };
}

/** A newly pasted listing replaces everything that came from the last one. */
export function applyListing(form: Form, parsed: ParsedListing): Form {
  const cleared = {
    year: "",
    make: "",
    model: "",
    odometerKm: "",
    ownershipText: "",
    primaryDamage: "",
    highlights: "",
    notes: "",
    brand: "UNKNOWN" as const,
    vehicleType: "LIGHT" as const,
    yardProvince: "",
    currentBid: "",
  };
  return syncNotes({ ...form, ...cleared, ...parsed });
}

/** False for a blank, unreadable or future date. */
export const hasHappened = (date: string) => new Date(date) <= new Date();

export function toInputs(form: Form): Inputs {
  const number = (field: NumberField) => parseField(field, form[field]) ?? null;
  const cents = (field: NumberField) => toCents(number(field));
  const comparables = (["comparable1", "comparable2", "comparable3", "comparable4", "comparable5"] as const).map(cents);

  const accepted = acceptedFindings(form);
  const repairs = (level: Level) => {
    if (accepted.length === 0) return form.noRepairs ? 0 : null;
    const costs = accepted.map((finding) => toCents(parseNumber(finding[level])));
    return costs.reduce<number | null>((total, cost) => (total === null || cost === null ? null : total + cost), 0);
  };

  const pending = form.findings.filter((finding) => finding.userStatus === "pending").length;
  const otherNeeds: Need[] = (Object.keys(fieldLabels) as NumberField[])
    .filter((field) => parseField(field, form[field]) === undefined)
    .map((field) => ({ label: `${fieldLabels[field]} (not a valid number)`, field }));
  if (form.frame === "CHECKED_OK" && !(form.frameCheckedBy.trim() && hasHappened(form.frameCheckedOn))) {
    otherNeeds.push({ label: "Who checked the frame, and when", field: "frameCheckedBy" });
  }
  if (pending > 0) {
    otherNeeds.push({ label: `Your decision on ${pending} ${pending === 1 ? "finding" : "findings"}`, field: "findings" });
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
    repairsCents: { low: repairs("low"), likely: repairs("likely"), high: repairs("high") },
    repairsStatus: accepted.some(usesStartingCosts) ? repairCosts.status : "entered",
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
    otherNeeds,
  };
}
