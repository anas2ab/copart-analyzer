import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, test } from "vitest";
import { App } from "./App";
import { assess } from "./calc";
import { applyListing, emptyForm, type Form, listedRepairs, parseField, syncNotes, toInputs } from "./form";
import { parseListing } from "./listing";
import { matchRecalls, type RecallFile } from "./recalls";
import { disclaimer, summaryText } from "./summary";
import { warnings } from "./warnings";

const tacoma: Form = {
  ...applyListing(
    emptyForm,
    parseListing(
      "2002 TOYOTA TACOMA DOUBLE CAB\nTitle code: ON - PERMIT NO BRAND - UNFIT\nOdometer: 293,552 km\nHighlights: Run and Drive\nSale location: ON - OTTAWA\nCurrent bid: $1,500.00 CAD",
    ),
  ),
  repairLow: "2,500",
  repairLikely: "3500",
  repairHigh: "$4,500",
  frame: "CHECKED_OK",
  frameCheckedBy: "Test mechanic",
  frameCheckedOn: "2026-12-28",
  budget: "8,500",
  tow: "452",
  safety: "0",
  registration: "0",
  storage: "0",
};
const ranger = applyListing(
  emptyForm,
  parseListing("2009 FORD RANGER\nTitle code: ON - PERMIT NO BRAND\nNotes: FRAME DAMAGE. ABS NOT WORKING\nSale location: ON - TORONTO"),
);
const text = (form: Form, about = false) =>
  renderToStaticMarkup(<App form={form} about={about} />)
    .replace(/<[^>]+>/g, " ")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, " ");
const maximums = ["Bid up to", "2,011", "2,866", "3,576"];

describe("Tacoma, lot 79185526", () => {
  it("shows the maximum with estimate labels once everything is known", () => {
    const page = text(tacoma);
    expect(page).toContain("Bid up to $2,011 Estimate. Allows for high repairs.");
    expect(page).toContain("$2,866 with likely repairs, or $3,576 with low repairs");
    expect(page).toContain("Estimate, second-hand source");
    expect(page).toContain("Estimate, unverified");
    expect(page).toContain(disclaimer);
  });

  // Rule changed by the owner on 2026-12-28: an unknown frame may show a maximum, but only on condition of a sound frame.
  it("shows costs, and the maximum only on condition of a sound frame, while the frame is unknown", () => {
    const form: Form = { ...tacoma, frame: "UNKNOWN" };
    for (const output of [text(form), summaryText(form, [])]) {
      expect(output).toContain("Check first");
      expect(output).toContain("all-in cost at a $1,500 bid");
      expect(output).toContain("If a mechanic says the frame is sound: up to $2,011");
      expect(output).not.toContain("Bid up to");
      expect(output.split("2,011")).toHaveLength(2);
    }
    expect(text(form)).toContain("Only if the frame is sound and a mechanic confirms lower repairs: $2,866");
  });

  it("shows no maximum at all while anything besides the frame is missing", () => {
    for (const change of [{ brand: "UNKNOWN" }, { budget: "" }, { yardProvince: "" }, { tow: "12x" }] as Partial<Form>[]) {
      const form: Form = { ...tacoma, frame: "UNKNOWN", ...change };
      for (const output of [text(form), summaryText(form, [])]) {
        expect(output).toContain("Check first");
        for (const leak of maximums) expect(output).not.toContain(leak);
      }
    }
  });

  it("needs a name and date before it trusts a frame check", () => {
    const page = text({ ...tacoma, frameCheckedBy: "" });
    expect(page).toContain("Who checked the frame, and when");
    for (const leak of maximums) expect(page).not.toContain(leak);
  });

  it.each(["2999-01-01", "122820-02-06", ""])("does not trust a frame check dated %j", (frameCheckedOn) => {
    const page = text({ ...tacoma, frameCheckedOn });
    expect(page).toContain("Who checked the frame, and when");
    for (const leak of maximums) expect(page).not.toContain(leak);
  });

  it("warns about frame rust, Run and Drive and the Unfit mark", () => {
    const list = warnings(tacoma).join(" ");
    expect(list).toMatch(/known for frame rust/);
    expect(list).toMatch(/"Run and Drive" only means/);
    expect(list).toMatch(/"Unfit" appears to mean/);
  });

  it("lists recall 2005151", () => {
    const [file] = Object.values(import.meta.glob<RecallFile>("../public/recalls/toyota.json", { eager: true, import: "default" }));
    expect(matchRecalls(file!, "TACOMA DOUBLE CAB", "2002").map((recall) => recall.number)).toContain("2005151");
  });
});

describe("Ranger, lot 68938306", () => {
  it("is Avoid from the notes alone, whatever the budget", () => {
    expect(ranger.frame).toBe("FAILED");
    for (const budget of ["", "1000", "250000"]) {
      expect(assess(toInputs({ ...ranger, budget })).verdict).toBe("AVOID");
      expect(text({ ...ranger, budget })).toContain("Avoid The frame is marked as failed.");
    }
  });

  it("is not Avoid when the notes say there is no frame damage", () => {
    const form = syncNotes({ ...ranger, notes: "NO FRAME DAMAGE. ABS NOT WORKING" });
    expect(form.frame).toBe("UNKNOWN");
    expect(assess(toInputs(form)).verdict).toBe("CHECK_FIRST");
  });

  it("keeps the user's own frame answer when notes change", () => {
    const after = syncNotes({ ...ranger, frame: "CHECKED_OK", frameCheckedBy: "Shop", notes: `${ranger.notes}.` });
    expect(after.frame).toBe("CHECKED_OK");
    expect(warnings(after).join()).toMatch(/reports frame damage, but/);
  });

  it("forgets the last vehicle's listing when a new one is read", () => {
    const next = applyListing(ranger, parseListing("2015 HONDA CIVIC"));
    expect(next).toMatchObject({ make: "HONDA", notes: "", frame: "UNKNOWN", brand: "UNKNOWN" });
    expect(applyListing(tacoma, parseListing("2015 HONDA CIVIC"))).toMatchObject({
      budget: "8,500",
      frame: "UNKNOWN",
      frameCheckedBy: "",
      repairHigh: "",
      tow: "",
    });
  });
});

describe("estimates from the listing alone", () => {
  const pasted = (listing: string, budget = "15000") => applyListing({ ...emptyForm, budget }, parseListing(listing));
  const page = `2012 HONDA CIVIC
Title code
ON - PERMIT NO BRAND
Odometer
180,000 km
Primary damage
REAR END
Secondary damage
MINOR DENT/SCRATCHES
Highlights
Run and Drive
Keys
No
Sale location
ON - TORONTO
Current bid
$500.00 CAD`;

  const reasons = (form: Form) => [
    ...new Set(listedRepairs(form).filter((repair) => repair.certainty === "likely").map((repair) => repair.reason)),
  ];

  it("needs only the listing and a budget to give a conditional maximum", () => {
    const form = pasted(page);
    expect(reasons(form)).toEqual([
      "Damage listed: REAR END",
      "Damage listed: MINOR DENT/SCRATCHES",
      "No key",
    ]);
    const result = assess(toInputs(form));
    expect(result).toMatchObject({ verdict: "CHECK_FIRST", ifFrameSound: { verdict: "BID_UP_TO" } });
    expect(text(form)).toContain("If a mechanic says the frame is sound: up to $");
  });

  it("labels its own figures as estimates and the buyer's as entered", () => {
    const form = pasted(page);
    expect(toInputs(form)).toMatchObject({ repairsStatus: "placeholder", towCents: 50000, estimated: { tow: "placeholder" } });
    const own = toInputs({ ...form, repairLow: "0", repairLikely: "0", repairHigh: "0", tow: "300" });
    expect(own).toMatchObject({ repairsStatus: "entered", repairsCents: { high: 0 }, towCents: 30000 });
    expect(own.estimated).not.toHaveProperty("tow");
  });

  it("adds a risk when the vehicle is not listed as Run and Drive", () => {
    expect(listedRepairs(pasted(page.replace("Run and Drive", "Engine Start Program"))).at(-1)?.reason).toMatch(/Not listed as/);
  });

  it.each(["UNKNOWN", "BIOHAZARD/CHEMICAL", "MISSING/ALTERED VIN"])("does not guess a cost for %s damage", (damage) => {
    const form = pasted(page.replace("REAR END", damage));
    expect(toInputs(form).repairsCents.high).toBeNull();
    expect(text(form)).toContain("Repair costs");
    expect(text(form)).not.toContain("up to $");
  });

  it("treats a listing with no damage field as unknown, not free", () => {
    expect(toInputs(pasted("2012 HONDA CIVIC")).repairsCents.high).toBeNull();
  });

  it("estimates tax and towing outside Ontario, and an inspection for Salvage only", () => {
    const quebec = toInputs(pasted(page.replace("ON - TORONTO", "QC - MONTREAL")));
    expect(quebec).toMatchObject({ outsideOntarioTaxPercent: 13, towCents: 90000, structuralInspectionCents: null });
    expect(toInputs(pasted(page.replace("PERMIT NO BRAND", "SALVAGE"))).structuralInspectionCents).toBe(50000);
  });
});

// Basic details come from search result snippets for lot 76851456. The fender and bumper lines are samples of condition
// report wording, not known to belong to this lot. The layout is a guess, not a copy of the page.
describe("RAM 1500, lot 76851456", () => {
  const link = "https://www.copart.ca/lot/76851456/clean-title-2019-ram-1500-classic-express-on-toronto";
  const ram = (listing: string): Form => applyListing({ ...emptyForm, budget: "15000" }, parseListing(listing));
  const form = ram(`${link}
Clean title
2019 RAM 1500 CLASSIC EXPRESS
Odometer 180398 (ACTUAL)
Clean Title ( NU - ON )
Minor Dent/Scratches Damage
Keys available
Run and Drive
Right Front Fender-Severe Damage (Replacement Required)
Rear Metal Bumper Painted-Dent(S) W/ Paint Dmg (> 12 Inches)
Current bid
$200.00 CAD`);

  it("reads every detail", () => {
    expect(form).toMatchObject({
      year: "2019",
      make: "RAM",
      model: "1500 CLASSIC EXPRESS",
      odometerKm: "180398",
      brand: "NONE",
      ownershipText: "Clean Title ( NU - ON )",
      primaryDamage: "Minor Dent/Scratches",
      highlights: "Run and Drive",
      yardProvince: "ON",
      currentBid: "200",
      frame: "UNKNOWN",
    });
  });

  it("names each repair, and the totals add up", () => {
    const list = listedRepairs(form);
    expect(list.map(({ name, certainty }) => `${name}, ${certainty}`)).toEqual([
      "Paint for scratched panels, likely",
      "Fender, likely",
      "Dent repair, likely",
      "Bumper, possible",
      "Brakes, possible",
      "Set of tires, possible",
      "Suspension or steering parts, possible",
    ]);
    const { low, likely, high } = toInputs(form).repairsCents;
    expect([low, likely, high]).toEqual([60000, 160000, 690000]);
    const page = text({ ...form, costBid: "1000" });
    expect(page).toContain("Total repair cost, likely $1,600.00");
    expect(page).toContain("$600 to $6,900");
    expect(page).toContain("all-in cost at a $1,000 bid");
    expect(page).toContain("Total, with likely repairs");
  });

  it("takes the vehicle from the link alone, and never prices the unknown damage", () => {
    const linked = ram(link);
    expect(linked).toMatchObject({ year: "2019", make: "RAM", brand: "NONE", yardProvince: "ON", primaryDamage: "", odometerKm: "" });
    expect(toInputs(linked).repairsCents.high).toBeNull();
    expect(text(linked)).toContain("Repairs so far, with costs missing");
    expect(text(linked)).not.toContain("up to $");
  });

  it("warns that a clean title is unverified and an odometer is not actual", () => {
    expect(warnings(form).join()).toMatch(/"clean title"/);
    expect(warnings(ram("2019 RAM 1500\nOdometer 180398 (NOT ACTUAL)")).join()).toMatch(/odometer is not actual/);
  });
});

describe("matching recalls to a model", () => {
  const file = { recalls: { a: ["2001-01-01", "Brakes", "Text"] as [string, string, string] }, models: { "F-150": { 2009: ["a"] } } };
  test.each([
    ["F150 SUPERCREW", "2009", 1],
    ["F-150", "2009", 1],
    ["F 150", "2009", 1],
    ["F-1500", "2009", 0],
    ["F-150", "2010", 0],
    ["", "2009", 0],
  ])("%j in %s finds %i", (model, year, count) => {
    expect(matchRecalls(file, model, year)).toHaveLength(count);
  });
});

describe("typed numbers", () => {
  test.each([
    ["", null],
    ["  ", null],
    ["0", 0],
    ["$1,234.50", 1234.5],
    ["-5", undefined],
    ["abc", undefined],
    ["$", undefined],
    ["1.234", undefined],
    ["250001", undefined],
  ])("reads %j as %s", (typed, value) => {
    expect(parseField("budget", typed)).toBe(value);
  });

  it("reports an unreadable optional field instead of ignoring it", () => {
    expect(text({ ...tacoma, currentBid: "2k" })).toContain("Current bid (not a valid number)");
    expect(assess(toInputs({ ...tacoma, currentBid: "2k" })).verdict).toBe("CHECK_FIRST");
  });

  it("marks a blank cost as missing in the breakdown", () => {
    expect(text({ ...tacoma, contingency: "" })).toContain("Total so far, with costs missing");
    expect(text({ ...tacoma, contingency: "" })).toContain("4 lines, 1 missing");
  });
});

it.each([true, false])("opens with nothing filled in (about page: %s)", (about) => {
  const page = text(emptyForm, about);
  expect(page).toContain("Not affiliated with Copart");
  for (const leak of ["NaN", "undefined", "null", "Bid up to"]) expect(page).not.toContain(leak);
});

it("credits unslop on the About page", () => {
  const page = text(emptyForm, true);
  for (const part of ["unslop", "Damir Sokolovsky", "@heydamir", "CC BY 4.0"]) expect(page).toContain(part);
});
