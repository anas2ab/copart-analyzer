import { describe, expect, it, test } from "vitest";
import { allIn, assess, ceilingCents, costLines, type Inputs, maxBid, missingItems } from "./calc";
import * as limits from "../worker/limits";
import * as config from "./config";

const usd = (dollars: number) => Math.round(dollars * 100);

/** The plan's test setup: live bid, default broker, towing $400 plus HST, all other costs zero. */
const base: Inputs = {
  brand: "NONE",
  vehicleType: "LIGHT",
  yardProvince: "ON",
  frame: "CHECKED_OK",
  currentBidCents: null,
  bidMode: "live",
  licensedDealer: false,
  privateSale: false,
  outsideOntarioTaxPercent: null,
  brokerFlatCents: usd(350),
  brokerPercent: 5,
  repairsCents: { low: 0, likely: 0, high: 0 },
  towCents: usd(452),
  safetyCents: 0,
  structuralInspectionCents: 0,
  registrationCents: 0,
  storageCents: 0,
  contingencyCents: 0,
  budgetCents: usd(8000),
  comparablesCents: [],
  askingDiscountPercent: null,
  requiredMarginCents: null,
  repairsStatus: "entered",
  otherNeeds: [],
};

const tacoma: Inputs = {
  ...base,
  repairsCents: { low: usd(2500), likely: usd(3500), high: usd(4500) },
  budgetCents: usd(8500),
};

describe("all-in totals from the plan", () => {
  test.each([
    [999, 2640.81],
    [1000, 2687.14],
    [3000, 5263.54],
    [5000, 7704.34],
    [8000, 11297.74],
    [14999, 19782.85],
    [15000, 19882.92],
  ])("a $%i bid costs $%f", (bid, total) => {
    expect(allIn(bid, base, "high")).toBe(usd(total));
  });
});

describe("maximum bids from the plan", () => {
  test.each([
    [3000, 1266, 2999.02],
    [5000, 2866, 4999.12],
    [8000, 5261, 7999.27],
  ])("a $%i ceiling allows $%i", (budget, bid, total) => {
    const inputs = { ...base, budgetCents: usd(budget) };
    expect(maxBid(inputs, "high")).toBe(bid);
    expect(allIn(bid, inputs, "high")).toBe(usd(total));
    expect(allIn(bid + 1, inputs, "high")).toBeGreaterThan(usd(budget));
  });

  it("says no bid fits a $1,000 ceiling", () => {
    const inputs = { ...base, budgetCents: usd(1000) };
    expect(maxBid(inputs, "high")).toBeNull();
    expect(assess(inputs)).toMatchObject({ verdict: "AVOID", reasons: [expect.stringMatching(/no bid fits/i)] });
  });
});

describe("Tacoma, lot 79185526", () => {
  it("gives $3,576 / $2,866 / $2,011 once the frame is checked", () => {
    expect(assess(tacoma)).toMatchObject({
      verdict: "BID_UP_TO",
      maxBid: 2011,
      maxBids: { low: 3576, likely: 2866, high: 2011 },
    });
  });

  it("gives Check first and no maximum while the frame is unknown", () => {
    const result = assess({ ...tacoma, frame: "UNKNOWN" });
    expect(result.verdict).toBe("CHECK_FIRST");
    expect(result).not.toHaveProperty("maxBid");
    expect(result).not.toHaveProperty("maxBids");
    expect(allIn(2000, { ...tacoma, frame: "UNKNOWN" }, "high")).toBeGreaterThan(0);
  });
});

describe("Ranger, lot 68938306", () => {
  test.each([1000, 8500, 1_000_000])("a failed frame is Avoid with a $%i budget", (budget) => {
    const result = assess({ ...base, frame: "FAILED", budgetCents: usd(budget) });
    expect(result.verdict).toBe("AVOID");
    expect(result).not.toHaveProperty("maxBid");
    expect(result).not.toHaveProperty("maxBids");
  });
});

describe("verdict rules, in order", () => {
  it("1: avoids an irreparable vehicle", () => {
    expect(assess({ ...base, brand: "IRREPARABLE" }).verdict).toBe("AVOID");
  });

  it("1: avoids a salvage motorcycle but not a salvage car", () => {
    expect(assess({ ...base, brand: "SALVAGE", vehicleType: "MOTORCYCLE" }).verdict).toBe("AVOID");
    expect(assess({ ...base, brand: "SALVAGE" }).verdict).toBe("BID_UP_TO");
  });

  it("1 comes before 3: a failed frame beats an unknown brand", () => {
    expect(assess({ ...base, frame: "FAILED", brand: "UNKNOWN", towCents: null }).verdict).toBe("AVOID");
  });

  it("2 comes before 3: nothing fits even with blanks counted as zero", () => {
    const result = assess({ ...base, frame: "UNKNOWN", safetyCents: null, budgetCents: usd(1000) });
    expect(result.verdict).toBe("AVOID");
  });

  it("3: checks first when the brand is unknown", () => {
    expect(assess({ ...base, brand: "UNKNOWN" }).verdict).toBe("CHECK_FIRST");
  });

  test.each([
    "towCents",
    "safetyCents",
    "registrationCents",
    "storageCents",
    "contingencyCents",
    "brokerFlatCents",
    "brokerPercent",
    "budgetCents",
  ] as const)("3: blank %s is missing, zero is not", (field) => {
    expect(missingItems({ ...base, [field]: null })).toHaveLength(1);
    expect(assess({ ...base, [field]: null }).verdict).toBe("CHECK_FIRST");
    expect(missingItems({ ...base, [field]: 0 })).toEqual([]);
  });

  it("3: checks first when a repair figure is blank, out of order, or a field is unreadable", () => {
    expect(assess({ ...base, repairsCents: { low: 0, likely: null, high: 0 } }).verdict).toBe("CHECK_FIRST");
    expect(assess({ ...base, repairsCents: { low: 0, likely: 200, high: 100 } }).verdict).toBe("CHECK_FIRST");
    expect(assess({ ...base, otherNeeds: [{ label: "Current bid (not a valid number)", field: "currentBid" }] }).verdict).toBe("CHECK_FIRST");
  });

  it("3: checks first when the yard's province is not known", () => {
    expect(missingItems({ ...base, yardProvince: "" })).toEqual([{ label: "Province of the yard", field: "yardProvince" }]);
  });

  it("3: needs a structural inspection cost only for salvage", () => {
    const blank = { ...base, structuralInspectionCents: null };
    expect(missingItems(blank)).toEqual([]);
    expect(missingItems({ ...blank, brand: "REBUILT" })).toEqual([]);
    expect(missingItems({ ...blank, brand: "SALVAGE" })).toHaveLength(1);
  });

  it("3: treats Rebuilt from another province as Salvage", () => {
    const quebec: Inputs = { ...base, brand: "REBUILT", yardProvince: "QC", outsideOntarioTaxPercent: 14.975 };
    expect(assess(quebec).verdict).toBe("BID_UP_TO");
    expect(missingItems({ ...quebec, structuralInspectionCents: null })).toHaveLength(1);
  });

  it("4: avoids at this price when only cheaper repairs fit", () => {
    const result = assess({ ...tacoma, repairsCents: { low: 0, likely: 0, high: usd(8000) } });
    expect(result).toMatchObject({ verdict: "AVOID_AT_THIS_PRICE", maxBids: { high: null } });
  });

  it("4: avoids at this price when the maximum is not above the current bid", () => {
    expect(assess({ ...tacoma, currentBidCents: usd(2011) }).verdict).toBe("AVOID_AT_THIS_PRICE");
    expect(assess({ ...tacoma, currentBidCents: usd(2010) }).verdict).toBe("BID_UP_TO");
  });
});

describe("ceiling", () => {
  const compared = {
    ...base,
    comparablesCents: [usd(9000), usd(7000), usd(20000)],
    askingDiscountPercent: 10,
    requiredMarginCents: usd(1000),
  };

  it("uses the median comparable less the discount and margin when that is lower", () => {
    expect(ceilingCents(compared)).toBe(usd(7100));
    expect(ceilingCents({ ...compared, comparablesCents: [usd(9000), usd(7000), usd(8000), usd(20000)] })).toBe(
      usd(6650),
    );
  });

  it("uses the budget when that is lower, or when there are under three comparables", () => {
    expect(ceilingCents({ ...compared, budgetCents: usd(5000) })).toBe(usd(5000));
    expect(ceilingCents({ ...compared, comparablesCents: [usd(1000), usd(1000)] })).toBe(usd(8000));
  });

  it("needs the discount and margin once there are three comparables", () => {
    expect(missingItems({ ...compared, askingDiscountPercent: null, requiredMarginCents: null })).toHaveLength(2);
  });
});

describe("switches", () => {
  const cents = (inputs: Inputs, bid: number, label: RegExp) =>
    costLines(bid, inputs, "high").find((line) => label.test(line.label))?.cents;

  it("charges less for a pre-bid than a live bid", () => {
    expect(cents(base, 6000, /virtual/i)).toBe(usd(139));
    expect(cents({ ...base, bidMode: "preBid" }, 6000, /virtual/i)).toBe(usd(119));
  });

  it("removes both broker lines for a licensed dealer, even when they are blank", () => {
    const dealer = { ...base, licensedDealer: true, brokerFlatCents: null, brokerPercent: null };
    expect(costLines(1000, dealer, "high").some((line) => /broker/i.test(line.label))).toBe(false);
    expect(missingItems(dealer)).toEqual([]);
    expect(allIn(1000, base, "high") - allIn(1000, dealer, "high")).toBe(usd(450 * 1.13));
  });

  it("taxes a private sale once: sales tax on the bid, HST on the fees", () => {
    const lines = costLines(1000, { ...base, privateSale: true }, "high").filter((l) => /tax/i.test(l.label));
    expect(lines.map((l) => l.cents)).toEqual([usd(130), Math.round(978 * 13)]);
  });

  it("asks for the tax rate outside Ontario and uses it", () => {
    const quebec = { ...base, yardProvince: "QC" };
    expect(missingItems(quebec)).toHaveLength(1);
    // $1,000 bid plus $978 of fees, at 14.975%, plus $452 towing.
    expect(allIn(1000, { ...quebec, outsideOntarioTaxPercent: 14.975 }, "high")).toBe(usd(1978 + 296.21 + 452));
  });
});

describe("cost lines", () => {
  test.each([1, 999, 1000, 4321, 15000, 23456])("add up to the total for a $%i bid", (bid) => {
    for (const inputs of [tacoma, { ...tacoma, privateSale: true }]) {
      const sum = costLines(bid, inputs, "likely").reduce((total, line) => total + (line.cents ?? 0), 0);
      expect(sum).toBe(allIn(bid, inputs, "likely"));
    }
  });

  it("keep a blank cost blank instead of zero", () => {
    const line = costLines(1000, { ...base, safetyCents: null }, "high").find((l) => /safety/i.test(l.label));
    expect(line?.cents).toBeNull();
  });
});

it("has no confirmed values until the owner checks them", () => {
  const confirmedByOwner: string[] = [];
  const confirmed = Object.entries({ ...config, ...limits }).filter(([, entry]) => entry.status === "confirmed");
  expect(confirmed.map(([name]) => name)).toEqual(confirmedByOwner);
});
