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

/** Dollars, tax included. Parts and work the listing can point to. */
export const repairCosts = placeholder({
  BUMPER: { name: "Bumper", low: 300, likely: 900, high: 1500 },
  GRILLE: { name: "Grille", low: 100, likely: 300, high: 500 },
  HEADLIGHT: { name: "Headlight", low: 150, likely: 500, high: 1000 },
  TAILLIGHT: { name: "Tail light", low: 100, likely: 250, high: 600 },
  HOOD: { name: "Hood", low: 400, likely: 900, high: 1500 },
  FENDER: { name: "Fender", low: 350, likely: 800, high: 1500 },
  DOOR: { name: "Door", low: 400, likely: 1000, high: 2200 },
  QUARTER: { name: "Rear quarter panel or box side", low: 800, likely: 1800, high: 3500 },
  TAILGATE: { name: "Tailgate or trunk lid", low: 400, likely: 1000, high: 2000 },
  ROOF: { name: "Roof", low: 1000, likely: 3000, high: 6000 },
  MIRROR: { name: "Side mirror", low: 100, likely: 300, high: 800 },
  GLASS: { name: "Windshield or window", low: 300, likely: 500, high: 1200 },
  WHEEL: { name: "Wheel or tire", low: 150, likely: 400, high: 1000 },
  DENT: { name: "Dent repair", low: 100, likely: 300, high: 800 },
  PAINT: { name: "Paint for scratched panels", low: 150, likely: 500, high: 1200 },
  HAIL: { name: "Hail dent repair", low: 500, likely: 2000, high: 5000 },
  RUST_PATCH: { name: "Rust patch and paint", low: 300, likely: 700, high: 1500 },
  COOLING: { name: "Radiator and cooling parts", low: 300, likely: 800, high: 1800 },
  AIRBAGS: { name: "Airbags and sensors", low: 1000, likely: 2500, high: 5000 },
  SUSPENSION: { name: "Suspension or steering parts", low: 300, likely: 900, high: 2000 },
  UNDERBODY: { name: "Exhaust, oil pan or fuel tank", low: 300, likely: 900, high: 2000 },
  BRAKES: { name: "Brakes", low: 300, likely: 700, high: 1500 },
  TIRES: { name: "Set of tires", low: 500, likely: 900, high: 1600 },
  ABS: { name: "ABS fault", low: 200, likely: 700, high: 2000 },
  ENGINE_LIGHT: { name: "Check-engine fault", low: 150, likely: 600, high: 2500 },
  MECHANICAL: { name: "Find and fix the mechanical fault", low: 500, likely: 2500, high: 6000 },
  ENGINE: { name: "Engine repair or replacement", low: 2000, likely: 4500, high: 8000 },
  TRANSMISSION: { name: "Transmission repair or replacement", low: 1500, likely: 3500, high: 6000 },
  ELECTRICAL: { name: "Wiring and electrical parts", low: 300, likely: 1200, high: 3500 },
  INTERIOR: { name: "Interior", low: 200, likely: 800, high: 3000 },
  WATER: { name: "Drying out, wiring and electronics", low: 2000, likely: 5000, high: 10000 },
  FIRE: { name: "Burnt wiring, parts and paint", low: 3000, likely: 6000, high: 12000 },
  STRIPPED: { name: "Replacing the missing parts", low: 2000, likely: 5000, high: 10000 },
  UNFINISHED: { name: "Finishing the earlier repair", low: 1000, likely: 3000, high: 7000 },
  SERVICE: { name: "Service and small repairs", low: 0, likely: 500, high: 1500 },
  KEY: { name: "New key", low: 150, likely: 350, high: 800 },
  NOT_DRIVEN: { name: "Finding out why it does not drive", low: 500, likely: 5000, high: 8000 },
} satisfies Record<string, Range & { name: string }>);
export type RepairCode = keyof typeof repairCosts.value;

type Parts = { likely: RepairCode[]; possible: RepairCode[] };

/** What each damage type usually means. The first match wins. No match means no estimate. */
export const damageRepairs = placeholder<({ match: RegExp } & Parts)[]>([
  { match: /water|flood/i, likely: ["WATER", "INTERIOR"], possible: ["ENGINE", "TRANSMISSION"] },
  { match: /burn|fire/i, likely: ["FIRE"], possible: ["ENGINE", "INTERIOR", "GLASS"] },
  { match: /rollover/i, likely: ["ROOF", "GLASS", "DOOR", "FENDER", "AIRBAGS"], possible: ["HOOD", "MIRROR", "SUSPENSION", "ENGINE"] },
  { match: /all over/i, likely: ["BUMPER", "FENDER", "DOOR", "HOOD", "HEADLIGHT", "GLASS", "PAINT"], possible: ["QUARTER", "AIRBAGS", "SUSPENSION"] },
  { match: /stripped/i, likely: ["STRIPPED"], possible: ["ELECTRICAL"] },
  { match: /front/i, likely: ["BUMPER", "GRILLE", "HEADLIGHT", "HOOD"], possible: ["FENDER", "COOLING", "AIRBAGS", "SUSPENSION"] },
  { match: /rear/i, likely: ["BUMPER", "TAILGATE", "TAILLIGHT"], possible: ["QUARTER", "UNDERBODY"] },
  { match: /side/i, likely: ["DOOR", "PAINT"], possible: ["FENDER", "QUARTER", "MIRROR", "AIRBAGS", "SUSPENSION"] },
  { match: /top|roof/i, likely: ["ROOF"], possible: ["GLASS", "INTERIOR"] },
  { match: /undercarriage/i, likely: ["SUSPENSION", "UNDERBODY"], possible: ["TRANSMISSION", "WHEEL"] },
  { match: /engine/i, likely: ["ENGINE"], possible: ["COOLING"] },
  { match: /transmission/i, likely: ["TRANSMISSION"], possible: [] },
  { match: /mechanical/i, likely: ["MECHANICAL"], possible: [] },
  { match: /electrical/i, likely: ["ELECTRICAL"], possible: [] },
  { match: /hail/i, likely: ["HAIL"], possible: ["GLASS"] },
  { match: /vandalism/i, likely: ["PAINT", "GLASS"], possible: ["INTERIOR", "ELECTRICAL"] },
  { match: /partial repair/i, likely: ["UNFINISHED"], possible: [] },
  { match: /minor|dent|scratch/i, likely: ["DENT", "PAINT"], possible: ["BUMPER"] },
  { match: /normal wear/i, likely: ["SERVICE"], possible: [] },
]);

/** Wear parts that may be due. The first row at or under the odometer reading applies. */
export const wearRepairs = placeholder<{ fromKm: number; possible: RepairCode[] }[]>([
  { fromKm: 150_000, possible: ["BRAKES", "TIRES", "SUSPENSION"] },
  { fromKm: 80_000, possible: ["BRAKES", "TIRES"] },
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
