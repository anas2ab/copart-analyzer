import * as config from "./config";
import type { Status } from "./config";

export type Brand = "NONE" | "REBUILT" | "SALVAGE" | "IRREPARABLE" | "UNKNOWN";
export type FrameStatus = "UNKNOWN" | "CHECKED_OK" | "FAILED";
export type Level = "low" | "likely" | "high";

/** Money is integer cents, except bids, which are whole dollars. null means blank, not zero. */
export type Inputs = {
  brand: Brand;
  vehicleType: "LIGHT" | "MOTORCYCLE";
  yardProvince: string;
  frame: FrameStatus;
  currentBidCents: number | null;
  bidMode: "live" | "preBid";
  licensedDealer: boolean;
  privateSale: boolean;
  outsideOntarioTaxPercent: number | null;
  brokerFlatCents: number | null;
  brokerPercent: number | null;
  repairsCents: Record<Level, number | null>;
  towCents: number | null;
  safetyCents: number | null;
  structuralInspectionCents: number | null;
  registrationCents: number | null;
  storageCents: number | null;
  contingencyCents: number | null;
  budgetCents: number | null;
  comparablesCents: number[];
  askingDiscountPercent: number | null;
  requiredMarginCents: number | null;
  /** Where the repair figures came from. */
  repairsStatus: CostLine["status"];
  /** Fields the tool filled in itself. Anything not listed was entered by the user. */
  estimated?: Partial<Record<"tow" | "safety" | "structuralInspection" | "registration" | "storage" | "outsideOntarioTax", Status>>;
  /** Anything else that must be settled before a maximum bid, such as an unreadable field. */
  otherNeeds: Need[];
};

/** Something the user still has to supply, and the id of the control that supplies it. */
export type Need = { label: string; field: string };

export type CostGroup = "bid" | "fees" | "repairs" | "tax" | "road";
export type CostLine = { label: string; cents: number | null; status: Status | "entered"; group: CostGroup };
export type MaxBids = Record<Level, number | null>;
export type Assessment =
  | { verdict: "AVOID"; reasons: string[] }
  /** ifFrameSound is set only when a frame check is the one thing missing. Always show it with that condition. */
  | { verdict: "CHECK_FIRST"; reasons: string[]; ifFrameSound?: Priced }
  | Priced;
export type Priced =
  | { verdict: "AVOID_AT_THIS_PRICE"; reasons: string[]; maxBids: MaxBids }
  | { verdict: "BID_UP_TO"; reasons: string[]; maxBids: MaxBids; maxBid: number };

const usd = (dollars: number) => dollars * 100;

/** Percentage of an amount in cents, rounded half up. Works in millionths to stay in whole numbers. */
function percentOf(cents: number, percent: number): number {
  const scaled = cents * Math.round(percent * 10_000);
  return Math.floor((2 * scaled + 1_000_000) / 2_000_000);
}

function stepAt<T extends [from: number, ...rest: number[]]>(steps: T[], bid: number): T {
  return steps.findLast(([from]) => from <= bid) ?? steps[0]!;
}

function buyerFeeCents(bid: number): number {
  const { steps, percentFrom, percent } = config.buyerFee.value;
  return bid >= percentFrom ? percentOf(usd(bid), percent) : usd(stepAt(steps, bid)[1]);
}

function virtualFeeCents(bid: number, mode: Inputs["bidMode"]): number {
  const [, preBid, live] = stepAt(config.virtualFee.value, bid);
  return usd(mode === "live" ? live : preBid);
}

type Origin = Pick<Inputs, "brand" | "yardProvince">;
const isOntario = (inputs: Origin) => inputs.yardProvince === "ON";

/** A Rebuilt brand from another province is Salvage in Ontario until it passes an inspection there. */
export const ontarioBrand = (inputs: Origin): Brand =>
  inputs.brand === "REBUILT" && inputs.yardProvince !== "" && !isOntario(inputs) ? "SALVAGE" : inputs.brand;

const invoiceTaxPercent = (inputs: Inputs) =>
  isOntario(inputs) ? config.ontarioHstPercent.value : inputs.outsideOntarioTaxPercent;

function brokerFeeCents(bid: number, inputs: Inputs): number | null {
  if (inputs.brokerFlatCents === null || inputs.brokerPercent === null) return null;
  return Math.max(inputs.brokerFlatCents, percentOf(usd(bid), inputs.brokerPercent));
}

const sum = (lines: CostLine[]) => lines.reduce((total, line) => total + (line.cents ?? 0), 0);

/** Every line of the all-in cost. A blank cost stays null so the screen can show it as missing. */
export function costLines(bid: number, inputs: Inputs, level: Level): CostLine[] {
  const inGroup =
    (group: CostGroup) =>
    (label: string, cents: number | null, status: CostLine["status"] = "entered"): CostLine => ({
      label,
      cents,
      status,
      group,
    });
  const [fee, taxed, road] = [inGroup("fees"), inGroup("tax"), inGroup("road")];
  const bidLine = inGroup("bid")("Winning bid", usd(bid));
  const feeLines = [
    fee("Buyer fee", buyerFeeCents(bid), config.buyerFee.status),
    fee("Virtual bid fee", virtualFeeCents(bid, inputs.bidMode), config.virtualFee.status),
    fee("Gate fee", usd(config.gateFee.value), config.gateFee.status),
    fee("Environmental fee", usd(config.environmentalFee.value), config.environmentalFee.status),
    fee("Mailing fee", usd(config.mailingFee.value), config.mailingFee.status),
    ...(inputs.licensedDealer
      ? []
      : [
          fee("Auction surcharge on broker purchases", usd(config.brokerSurcharge.value), config.brokerSurcharge.status),
          fee("Broker's own fee", brokerFeeCents(bid, inputs), brokerStatus(inputs)),
        ]),
    fee("Storage", inputs.storageCents, inputs.estimated?.storage),
  ];

  const rate = invoiceTaxPercent(inputs);
  const rateStatus = isOntario(inputs) ? config.ontarioHstPercent.status : inputs.estimated?.outsideOntarioTax;
  const tax = (cents: number) => (rate === null ? null : percentOf(cents, rate));
  const taxLines = inputs.privateSale
    ? [
        taxed(
          "Ontario retail sales tax on the bid",
          percentOf(usd(bid), config.privateSaleTaxPercent.value),
          config.privateSaleTaxPercent.status,
        ),
        taxed("Invoice tax on the fees", tax(sum(feeLines)), rateStatus),
      ]
    : [taxed("Invoice tax on the bid and fees", tax(usd(bid) + sum(feeLines)), rateStatus)];

  return [
    bidLine,
    ...feeLines,
    ...taxLines,
    road("Towing", inputs.towCents, inputs.estimated?.tow),
    inGroup("repairs")("Repairs", inputs.repairsCents[level], inputs.repairsStatus),
    road("Safety inspection", inputs.safetyCents, inputs.estimated?.safety),
    ...(ontarioBrand(inputs) === "SALVAGE" || inputs.structuralInspectionCents !== null
      ? [road("Structural inspection", inputs.structuralInspectionCents, inputs.estimated?.structuralInspection)]
      : []),
    road("Permit and plates", inputs.registrationCents, inputs.estimated?.registration),
    road(
      "Contingency",
      inputs.contingencyCents,
      inputs.contingencyCents === usd(config.startingContingency.value) ? config.startingContingency.status : "entered",
    ),
  ];
}

function brokerStatus(inputs: Inputs): CostLine["status"] {
  const unchanged =
    inputs.brokerFlatCents === usd(config.brokerFlat.value) && inputs.brokerPercent === config.brokerPercent.value;
  return unchanged ? config.brokerFlat.status : "entered";
}

/** Blank costs count as zero, so with anything missing this is a lower limit, not a total. */
export const allIn = (bid: number, inputs: Inputs, level: Level): number => sum(costLines(bid, inputs, level));

const usesComparables = (inputs: Inputs) => inputs.comparablesCents.length >= 3;

function median(values: number[]): number {
  const sorted = values.toSorted((a, b) => a - b);
  const middle = sorted.length >> 1;
  return sorted.length % 2 ? sorted[middle]! : Math.round((sorted[middle - 1]! + sorted[middle]!) / 2);
}

export function ceilingCents(inputs: Inputs): number | null {
  const { budgetCents, askingDiscountPercent, requiredMarginCents } = inputs;
  if (budgetCents === null) return null;
  if (!usesComparables(inputs) || askingDiscountPercent === null || requiredMarginCents === null) return budgetCents;
  const resale = percentOf(median(inputs.comparablesCents), 100 - askingDiscountPercent);
  return Math.min(budgetCents, resale - requiredMarginCents);
}

/** Fees jump at price steps, so test whole-dollar bids downward instead of dividing out the tax. */
export function maxBid(inputs: Inputs, level: Level): number | null {
  const ceiling = ceilingCents(inputs);
  if (ceiling === null) return null;
  for (let bid = Math.floor(ceiling / 100); bid >= 1; bid--) {
    if (allIn(bid, inputs, level) <= ceiling) return bid;
  }
  return null;
}

export function missingItems(inputs: Inputs): Need[] {
  const { low, likely, high } = inputs.repairsCents;
  const repairsBlank = low === null || likely === null || high === null;
  const elsewhere = inputs.yardProvince !== "" && !isOntario(inputs);
  const checks: [label: string, field: string, missing: boolean][] = [
    ["Your budget", "budget", inputs.budgetCents === null],
    ["Repair costs", "repairLow", repairsBlank],
    ["Repair costs in order, low to high", "repairLow", !repairsBlank && (low > likely || likely > high)],
    ["Province of the yard", "yardProvince", inputs.yardProvince === ""],
    ["Invoice tax rate for a yard outside Ontario", "outsideOntarioTax", elsewhere && inputs.outsideOntarioTaxPercent === null],
    ["Towing", "tow", inputs.towCents === null],
    ["Safety inspection", "safety", inputs.safetyCents === null],
    [
      "Structural inspection",
      "structuralInspection",
      ontarioBrand(inputs) === "SALVAGE" && inputs.structuralInspectionCents === null,
    ],
    ["Permit and plates", "registration", inputs.registrationCents === null],
    ["Storage", "storage", inputs.storageCents === null],
    ["Contingency", "contingency", inputs.contingencyCents === null],
    ["Broker's flat fee", "brokerFlat", !inputs.licensedDealer && inputs.brokerFlatCents === null],
    ["Broker's percentage", "brokerPercent", !inputs.licensedDealer && inputs.brokerPercent === null],
    ["Asking price discount", "askingDiscount", usesComparables(inputs) && inputs.askingDiscountPercent === null],
    ["Required margin", "requiredMargin", usesComparables(inputs) && inputs.requiredMarginCents === null],
  ];
  const covered = new Set(inputs.otherNeeds.map((need) => need.field));
  return [
    ...inputs.otherNeeds,
    ...checks.filter(([, field, missing]) => missing && !covered.has(field)).map(([label, field]) => ({ label, field })),
  ];
}

/** The verdict rules, in the plan's order. A maximum appears only in the last two, or on condition of a sound frame. */
export function assess(inputs: Inputs): Assessment {
  const brand = ontarioBrand(inputs);

  const failures = [
    brand === "IRREPARABLE" && "An Irreparable vehicle can never return to the road in Ontario.",
    brand === "SALVAGE" && inputs.vehicleType === "MOTORCYCLE" && "This is a Salvage motorcycle.",
    inputs.frame === "FAILED" && "The frame is marked as failed.",
  ].filter((reason) => reason !== false);
  if (failures.length > 0) return { verdict: "AVOID", reasons: failures };

  if (ceilingCents(inputs) !== null && maxBid(inputs, "low") === null) {
    return { verdict: "AVOID", reasons: ["No bid fits your ceiling, even with the low repair cost."] };
  }

  const unknowns = [
    ...(inputs.frame === "UNKNOWN" ? ["The frame has not been checked."] : []),
    ...(brand === "UNKNOWN" ? ["The ownership brand is unknown."] : []),
    ...missingItems(inputs).map((need) => `Still needed: ${need.label}`),
  ];
  if (unknowns.length === 1 && inputs.frame === "UNKNOWN") {
    const ifFrameSound = assess({ ...inputs, frame: "CHECKED_OK" });
    if ("maxBids" in ifFrameSound) return { verdict: "CHECK_FIRST", reasons: unknowns, ifFrameSound };
  }
  if (unknowns.length > 0) return { verdict: "CHECK_FIRST", reasons: unknowns };

  const maxBids: MaxBids = {
    low: maxBid(inputs, "low"),
    likely: maxBid(inputs, "likely"),
    high: maxBid(inputs, "high"),
  };
  if (maxBids.high === null) {
    return { verdict: "AVOID_AT_THIS_PRICE", reasons: ["No bid fits your ceiling with the high repair cost."], maxBids };
  }
  if (inputs.currentBidCents !== null && usd(maxBids.high) <= inputs.currentBidCents) {
    return { verdict: "AVOID_AT_THIS_PRICE", reasons: ["Bidding has already reached your maximum."], maxBids };
  }
  return {
    verdict: "BID_UP_TO",
    reasons: ["This allows for the high repair cost, because a listing cannot show hidden faults."],
    maxBids,
    maxBid: maxBids.high,
  };
}
