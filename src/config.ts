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

/** Dollars, tax included. A finding with no matching code needs a quote from the user. */
export const repairCosts = placeholder({
  RUST_PATCH: { name: "Patch and paint a rusted area", low: 300, likely: 700, high: 1500 },
  PANEL: { name: "Replace a door, fender, hood or tailgate", low: 400, likely: 900, high: 1800 },
  BUMPER: { name: "Repair or replace a bumper", low: 300, likely: 700, high: 1500 },
  LIGHTS: { name: "Replace a headlight or tail light", low: 100, likely: 300, high: 900 },
  GLASS: { name: "Replace a windshield or window", low: 300, likely: 500, high: 1200 },
  TIRES: { name: "Replace a set of tires", low: 500, likely: 900, high: 1600 },
  BRAKES: { name: "Repair the brakes", low: 300, likely: 700, high: 1500 },
  ABS: { name: "Find and fix an ABS fault", low: 200, likely: 700, high: 2000 },
  ENGINE_LIGHT: { name: "Find and fix a check-engine fault", low: 150, likely: 600, high: 2500 },
  AIRBAGS: { name: "Replace airbags and sensors", low: 1000, likely: 2500, high: 5000 },
  SUSPENSION: { name: "Repair the suspension or steering", low: 300, likely: 900, high: 2000 },
  COOLING: { name: "Replace the radiator or cooling parts", low: 300, likely: 800, high: 1800 },
  INTERIOR: { name: "Repair the interior", low: 200, likely: 600, high: 1500 },
});
export type RepairCode = keyof typeof repairCosts.value;

export const maxPhotos: ConfigValue<number> = { ...placeholder(12), source: "Chosen for this tool" };
export const maxPhotoEdge: ConfigValue<number> = { ...placeholder(1920), source: "Chosen for this tool" };

/** After shrinking. Keeps a full upload small enough for the review service to hold in memory. */
export const maxPhotoBytes: ConfigValue<number> = { ...placeholder(1_300_000), source: "Chosen for this tool" };

export const frameRustModels = unverified(
  [{ make: "TOYOTA", model: "TACOMA", from: 2001, to: 2004 }],
  "Toyota's frame program was not a safety recall. Whether it covered these Canadian trucks is unverified.",
);
