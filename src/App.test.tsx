import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, test } from "vitest";
import { App } from "./App";
import { assess } from "./calc";
import { damageMismatch, type Finding, missingViews, startingCosts } from "./findings";
import { applyListing, emptyForm, type Form, parseField, syncNotes, toInputs } from "./form";
import { parseListing } from "./listing";
import { matchRecalls, type RecallFile } from "./recalls";
import { disclaimer, summaryText } from "./summary";
import type { Screen } from "./ui";
import { warnings } from "./warnings";

const issue: Finding = {
  id: "one",
  source: "you",
  photoId: null,
  area: "rear",
  whatIsVisible: "Rust on both rear box corners",
  confidence: null,
  repairCode: null,
  userStatus: "accepted",
  low: "2,500",
  likely: "3500",
  high: "$4,500",
};
const tacoma: Form = {
  ...applyListing(
    emptyForm,
    parseListing(
      "2002 TOYOTA TACOMA DOUBLE CAB\nTitle code: ON - PERMIT NO BRAND - UNFIT\nOdometer: 293,552 km\nHighlights: Run and Drive\nSale location: ON - OTTAWA\nCurrent bid: $1,500.00 CAD",
    ),
  ),
  findings: [issue],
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
const text = (form: Form, screen: Screen = "result") =>
  renderToStaticMarkup(<App form={form} screen={screen} />)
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

  it("shows costs but no maximum anywhere while the frame is unknown", () => {
    const form: Form = { ...tacoma, frame: "UNKNOWN" };
    for (const output of [text(form), summaryText(form, [], [])]) {
      expect(output).toContain("Check first");
      expect(output).toContain("all-in cost at a $1,500 bid");
      for (const leak of maximums) expect(output).not.toContain(leak);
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
    const list = warnings(tacoma, false).join(" ");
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
    expect(ranger.findings.map((finding) => finding.whatIsVisible)).toEqual(["ABS reported as not working"]);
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

  it("keeps the user's own frame answer and finding decisions when notes change", () => {
    const decided: Form = {
      ...ranger,
      frame: "CHECKED_OK",
      frameCheckedBy: "Shop",
      findings: ranger.findings.map((finding) => ({ ...finding, userStatus: "removed" })),
    };
    const after = syncNotes({ ...decided, notes: `${decided.notes}.` });
    expect(after.frame).toBe("CHECKED_OK");
    expect(after.findings[0]?.userStatus).toBe("removed");
    expect(warnings(after, false).join()).toMatch(/reports frame damage, but/);
  });

  it("forgets the last vehicle's listing when a new one is read", () => {
    const next = applyListing(ranger, parseListing("2015 HONDA CIVIC"));
    expect(next).toMatchObject({ make: "HONDA", notes: "", frame: "UNKNOWN", findings: [], brand: "UNKNOWN" });
  });
});

describe("findings and repair costs", () => {
  const repairs = (findings: Finding[], noRepairs = false) => toInputs({ ...tacoma, findings, noRepairs }).repairsCents;

  it("counts only accepted findings", () => {
    const both = [issue, { ...issue, id: "two", userStatus: "removed" as const }];
    expect(repairs(both)).toEqual({ low: 250000, likely: 350000, high: 450000 });
  });

  it("gives no maximum while a finding is undecided", () => {
    const form = { ...tacoma, findings: [issue, { ...issue, id: "two", userStatus: "pending" as const }] };
    expect(assess(toInputs(form)).verdict).toBe("CHECK_FIRST");
    expect(text(form)).toContain("Your decision on 1 finding");
  });

  it("treats no findings as unknown, not free, unless the user says so", () => {
    expect(repairs([])).toEqual({ low: null, likely: null, high: null });
    expect(repairs([], true)).toEqual({ low: 0, likely: 0, high: 0 });
  });

  it("needs a price for an issue without one", () => {
    expect(repairs([issue, { ...issue, id: "two", high: "" }]).high).toBeNull();
  });

  it("labels untouched starting costs as placeholders", () => {
    const abs = { ...issue, repairCode: "ABS" as const, ...startingCosts("ABS") };
    expect(toInputs({ ...tacoma, findings: [abs] }).repairsStatus).toBe("placeholder");
    expect(toInputs({ ...tacoma, findings: [{ ...abs, high: "2100" }] }).repairsStatus).toBe("entered");
  });

  it("works out missing views and damage mismatches", () => {
    expect(missingViews(["front", "rear", "left", "right", "engine", "dash", "interior", "tires", "vinPlate"])).toEqual([
      "Underbody and frame",
    ]);
    const photo = { ...issue, source: "photo" as const };
    expect(damageMismatch("FRONT END", [photo])).toMatch(/FRONT END/);
    expect(damageMismatch("REAR END", [photo])).toBeNull();
    expect(damageMismatch("NORMAL WEAR", [photo])).toBeNull();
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
    expect(text({ ...tacoma, safety: "" })).toContain("Total so far, with costs missing");
    expect(text({ ...tacoma, tow: "", safety: "", registration: "" })).toContain("4 lines, 3 missing Missing");
  });
});

test.each(["listing", "photos", "findings", "result", "about"] as const)("the %s screen opens with nothing filled in", (screen) => {
  const page = text(emptyForm, screen);
  expect(page).toContain("Not affiliated with Copart");
  for (const leak of ["NaN", "undefined", "null", "Bid up to"]) expect(page).not.toContain(leak);
});

it("credits unslop on the About page", () => {
  const page = text(emptyForm, "about");
  for (const part of ["unslop", "Damir Sokolovsky", "@heydamir", "CC BY 4.0"]) expect(page).toContain(part);
});
