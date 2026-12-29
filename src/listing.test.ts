import { describe, expect, it, test } from "vitest";
import { parseListing, readNotes } from "./listing";

// Made-up listings. The layout has not been checked against a real page yet.
const tacoma = `2002 TOYOTA TACOMA DOUBLE CAB
Lot number: 79185526
Title code: ON - PERMIT NO BRAND - UNFIT
Odometer: 293,552 km (ACTUAL)
Primary damage: MINOR DENT/SCRATCHES
Highlights: Run and Drive
Vehicle type: AUTOMOBILE
Sale location: ON - OTTAWA
Current bid: $1,500.00 CAD`;

const ranger = `2009 FORD RANGER
Title code
ON - PERMIT NO BRAND
Odometer
210,400 km
Primary damage
UNDERCARRIAGE
Notes
FRAME DAMAGE. ABS NOT WORKING
Sale location
ON - TORONTO`;

describe("parseListing", () => {
  it("reads a listing with a label and value on each line", () => {
    expect(parseListing(tacoma)).toEqual({
      year: "2002",
      make: "TOYOTA",
      model: "TACOMA DOUBLE CAB",
      ownershipText: "ON - PERMIT NO BRAND - UNFIT",
      brand: "NONE",
      odometerKm: "293552",
      primaryDamage: "MINOR DENT/SCRATCHES",
      highlights: "Run and Drive",
      vehicleType: "LIGHT",
      yardProvince: "ON",
      currentBid: "1500",
    });
  });

  it("reads a listing with each value under its label", () => {
    expect(parseListing(ranger)).toMatchObject({
      year: "2009",
      make: "FORD",
      model: "RANGER",
      brand: "NONE",
      odometerKm: "210400",
      primaryDamage: "UNDERCARRIAGE",
      notes: "FRAME DAMAGE. ABS NOT WORKING",
      yardProvince: "ON",
    });
  });

  it("returns nothing it did not find", () => {
    expect(parseListing("hello there")).toEqual({});
    expect(parseListing("")).toEqual({});
  });

  it("keeps two-word makes together", () => {
    expect(parseListing("2011 LAND ROVER LR4")).toMatchObject({ make: "LAND ROVER", model: "LR4" });
    expect(parseListing("2015 MERCEDES-BENZ C 300")).toMatchObject({ make: "MERCEDES-BENZ", model: "C 300" });
  });

  it("does not fill a bid given in US dollars", () => {
    expect(parseListing("Current bid: $1,500.00 USD")).not.toHaveProperty("currentBid");
  });

  it("converts miles and spots motorcycles", () => {
    expect(parseListing("Odometer: 100,000 mi\nVehicle type: MOTORCYCLE")).toMatchObject({
      odometerKm: "160934",
      vehicleType: "MOTORCYCLE",
    });
  });

  it("keeps notes that run over several lines", () => {
    expect(parseListing("Notes: VEHICLE NOT DRIVEN\nFRAME DAMAGE REPORTED\nOdometer: 5 km").notes).toBe(
      "VEHICLE NOT DRIVEN\nFRAME DAMAGE REPORTED",
    );
  });

  it("keeps a frame damage line that has no label", () => {
    expect(parseListing("2009 FORD RANGER\nSELLER REPORTS FRAME DAMAGE").notes).toBe("SELLER REPORTS FRAME DAMAGE");
  });

  test.each([
    ["ON - PERMIT NO BRAND", "NONE"],
    ["ON - PERMIT NO BRAND - UNFIT", "NONE"],
    ["ON - SALVAGE", "SALVAGE"],
    ["QC - REBUILT", "REBUILT"],
    ["ON - IRREPARABLE", "IRREPARABLE"],
    ["BC - NON-REPAIRABLE", "IRREPARABLE"],
    ["ON - UNFIT", "UNKNOWN"],
    ["REBUILT SALVAGE", "UNKNOWN"],
    ["BILL OF SALE", "UNKNOWN"],
  ])("reads the ownership text %j as %s", (text, brand) => {
    expect(parseListing(`Title code: ${text}`).brand).toBe(brand);
  });
});

describe("readNotes", () => {
  test.each([
    "FRAME DAMAGE",
    "Frame damage, ABS not working",
    "frame is bent",
    "damage to frame",
    "FRAME DAMAGE NOT REPAIRED",
    "no keys, frame damage",
    "No engine noise. Frame is cracked",
    "rotten frame",
  ])("marks the frame as failed: %j", (text) => {
    expect(readNotes(text).frameFailed).toBe(true);
  });

  test.each([
    "no frame damage",
    "No visible frame damage",
    "without any signs of frame damage",
    "frame is not damaged",
    "frame damage: none",
    "no damage to the frame",
    "frame damage not found",
    "door frame damage",
    "body damage",
    "",
  ])("does not mark the frame as failed: %j", (text) => {
    expect(readNotes(text).frameFailed).toBe(false);
  });

  it("warns about frame rust without failing the frame", () => {
    expect(readNotes("surface rust on frame")).toMatchObject({ frameFailed: false, frameRust: true });
    expect(readNotes("no rust on frame").frameRust).toBe(false);
  });

  it("adds an ABS issue", () => {
    expect(readNotes("ABS NOT WORKING").issues.map((issue) => issue.id)).toEqual(["listing-abs"]);
    expect(readNotes("ABS light on").issues).toHaveLength(1);
    expect(readNotes("no ABS issues").issues).toEqual([]);
    expect(readNotes("4 wheel ABS").issues).toEqual([]);
  });

  it("adds airbag and engine light issues", () => {
    expect(readNotes("AIRBAGS DEPLOYED. CHECK ENGINE LIGHT ON").issues.map((issue) => issue.repairCode)).toEqual([
      "AIRBAGS",
      "ENGINE_LIGHT",
    ]);
    expect(readNotes("airbags not deployed").issues).toEqual([]);
  });

  test.each([
    ["ENGINE KNOCK", "ENGINE"],
    ["does not start", "ENGINE"],
    ["TRANSMISSION SLIPS", "TRANSMISSION"],
    ["brakes not working", "BRAKES"],
    ["bent steering", "SUSPENSION"],
    ["rust on rocker panels", "RUST_PATCH"],
    ["NO KEYS", "KEY"],
  ])("reads %j as %s", (text, code) => {
    expect(readNotes(text).issues.map((issue) => issue.repairCode)).toEqual([code]);
  });

  test.each(["no engine noise", "no transmission issues", "no brake issues", "no rust", "surface rust on frame", "2 keys", "new brakes"])(
    "adds no repair for %j",
    (text) => {
      expect(readNotes(text).issues).toEqual([]);
    },
  );
});
