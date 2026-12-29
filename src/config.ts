// Every fee, rate and starting value. Only the project owner may set a status to "confirmed".
export type Status = "confirmed" | "second_hand" | "unverified" | "placeholder";
export type ConfigValue<T> = { value: T; source: string; checkedOn: string; status: Status };

const CHECKED = "2026-12-28";
const A_BETTER_BID =
  "https://help.abetter.bid/hc/user-guide/articles/1771497238-copart-canada-auction-fees";
const SALVAGE_RESELLER = "https://www.salvagereseller.com/blog/copart-fees";
const ONTARIO_RST = "https://www.ontario.ca/document/retail-sales-tax/specified-vehicles";
const ON_POINT_TOWING = "https://onpointtowing.pages.dev/services/long-distance-towing-ottawa/";

const secondHand = <T>(value: T, source: string): ConfigValue<T> => ({
  value,
  source,
  checkedOn: CHECKED,
  status: "second_hand",
});
const unverified = <T>(value: T, source: string): ConfigValue<T> => ({
  value,
  source,
  checkedOn: CHECKED,
  status: "unverified",
});

// Each row applies from that price up to the next row. Dollars, as published.
export const buyerFee = secondHand(
  {
    steps: [
      [0, 115], [100, 140], [200, 175], [300, 205], [400, 235], [500, 260], [600, 300], [700, 310],
      [800, 320], [1000, 340], [1200, 350], [1300, 365], [1400, 380], [1500, 390], [1600, 410],
      [1700, 420], [1800, 440], [2000, 470], [2400, 480], [2500, 500], [3000, 600], [3500, 675],
      [4000, 710], [4500, 750], [6000, 800], [7500, 815], [8000, 840], [10000, 875], [10500, 900],
      [11000, 925], [11500, 950], [12000, 975], [12500, 1000],
    ] as [from: number, fee: number][],
    percentFrom: 15000,
    percent: 7.25,
  },
  A_BETTER_BID,
);

export const virtualFee = secondHand(
  [
    [0, 0, 0], [100, 39, 49], [500, 49, 59], [1000, 69, 79], [1500, 79, 89], [2000, 89, 99],
    [4000, 99, 109], [6000, 119, 139], [8000, 129, 149],
  ] as [from: number, preBid: number, live: number][],
  A_BETTER_BID,
);

export const gateFee = secondHand(79, A_BETTER_BID);
export const environmentalFee = secondHand(10, A_BETTER_BID);
export const mailingFee = secondHand(20, A_BETTER_BID);
export const brokerSurcharge = secondHand(100, A_BETTER_BID);

// The broker charges the greater of the two. The source states no currency.
export const brokerFlat = secondHand(350, SALVAGE_RESELLER);
export const brokerPercent = secondHand(5, SALVAGE_RESELLER);

export const ontarioHstPercent = unverified(
  13,
  "Inference that HST applies to every fee line. Check against a real invoice.",
);
export const privateSaleTaxPercent = secondHand(13, ONTARIO_RST);

// Ottawa to Barrie only, so this is a hint and never a default.
export const towingHint = unverified({ low: 350, high: 450, route: "Ottawa to Barrie" }, ON_POINT_TOWING);

// Sources conflict (two or three business days). This is the stricter one.
export const paymentDeadlineDays = secondHand(2, A_BETTER_BID);

export const startingContingency: ConfigValue<number> = {
  value: 0,
  source: "Chosen for this tool",
  checkedOn: CHECKED,
  status: "placeholder",
};

const placeholder = <T>(value: T): ConfigValue<T> => ({
  value,
  source: "Guessed for this tool until local shops give prices",
  checkedOn: CHECKED,
  status: "placeholder",
});

type Range = { low: number; likely: number; high: number };

/** Dollars, tax included. Used when the listing's notes, keys or highlights point to a fault. */
export const repairCosts = placeholder({
  RUST_PATCH: { low: 300, likely: 700, high: 1500 },
  BRAKES: { low: 300, likely: 700, high: 1500 },
  ABS: { low: 200, likely: 700, high: 2000 },
  ENGINE_LIGHT: { low: 150, likely: 600, high: 2500 },
  AIRBAGS: { low: 1000, likely: 2500, high: 5000 },
  SUSPENSION: { low: 300, likely: 900, high: 2000 },
  ENGINE: { low: 2000, likely: 4500, high: 8000 },
  TRANSMISSION: { low: 1500, likely: 3500, high: 6000 },
  KEY: { low: 150, likely: 350, high: 800 },
  NOT_DRIVEN: { low: 0, likely: 1500, high: 5000 },
} satisfies Record<string, Range>);
export type RepairCode = keyof typeof repairCosts.value;

/** Dollars, tax included, by the listing's damage text. The first match wins. No match means no estimate. */
export const damageCosts = placeholder<({ match: RegExp } & Range)[]>([
  { match: /water|flood/i, low: 3000, likely: 8000, high: 15000 },
  { match: /burn|fire/i, low: 3000, likely: 8000, high: 15000 },
  { match: /rollover/i, low: 5000, likely: 10000, high: 18000 },
  { match: /all over/i, low: 3000, likely: 7000, high: 14000 },
  { match: /stripped/i, low: 2000, likely: 5000, high: 10000 },
  { match: /front/i, low: 1500, likely: 3500, high: 7000 },
  { match: /rear/i, low: 700, likely: 2500, high: 6000 },
  { match: /side/i, low: 800, likely: 2500, high: 6000 },
  { match: /top|roof/i, low: 1000, likely: 3000, high: 7000 },
  { match: /undercarriage/i, low: 800, likely: 2500, high: 6000 },
  { match: /engine/i, low: 2000, likely: 4500, high: 8000 },
  { match: /transmission/i, low: 1500, likely: 3500, high: 6000 },
  { match: /mechanical/i, low: 500, likely: 2500, high: 6000 },
  { match: /electrical/i, low: 300, likely: 1200, high: 3500 },
  { match: /hail/i, low: 500, likely: 2000, high: 5000 },
  { match: /vandalism/i, low: 500, likely: 1500, high: 4000 },
  { match: /partial repair/i, low: 1000, likely: 3000, high: 7000 },
  { match: /minor|dent|scratch/i, low: 200, likely: 800, high: 2000 },
  { match: /normal wear/i, low: 0, likely: 500, high: 1500 },
]);

const guess = <T>(value: T, source = "Guessed for this tool until you get quotes"): ConfigValue<T> => ({
  ...placeholder(value),
  source,
});

/** Dollars, tax included, by the yard's province. A territory needs a quote. */
export const towingCosts = guess<Record<string, number>>({
  ON: 500, QC: 900, NB: 1800, NS: 2000, PE: 2000, MB: 2000, SK: 2500, AB: 3000, BC: 3500, NL: 3500,
});
export const safetyCost = guess(150);
export const structuralInspectionCost = guess(500);
export const registrationCost = guess(80);
export const storageCost = guess(0, "Assumes you collect before storage charges start");

export const outsideOntarioTaxPercent = unverified(
  13,
  "Assumes the tax ends up the same as for an Ontario yard. Other provinces charge different rates.",
);

export const frameRustModels = unverified(
  [{ make: "TOYOTA", model: "TACOMA", from: 2001, to: 2004 }],
  "Toyota's frame program was not a safety recall. Whether it covered these Canadian trucks is unverified.",
);
