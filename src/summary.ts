import { allIn, assess, type Assessment, type CostLine, costLines, type Inputs } from "./calc";
import * as config from "./config";
import { enteredRepairs, type Form, listedRepairs, parseField, toInputs, vehicleName } from "./form";

export const statusNames: Record<CostLine["status"], string> = {
  confirmed: "Confirmed",
  second_hand: "Estimate, second-hand source",
  unverified: "Estimate, unverified",
  placeholder: "Estimate, placeholder",
  entered: "You entered this",
};
export const disclaimer =
  "This is an estimate from the listing's own text, not an inspection. A listing can leave out damage. Costs are estimates. Not affiliated with Copart. Check fees, ownership brand and safety requirements before you bid.";

export const money = (cents: number) =>
  (cents / 100).toLocaleString("en-CA", { style: "currency", currency: "CAD", currencyDisplay: "narrowSymbol" });
export const wholeDollars = (dollars: number) => `$${dollars.toLocaleString("en-CA")}`;

export const verdictNames: Record<Assessment["verdict"], string> = {
  AVOID: "Avoid",
  CHECK_FIRST: "Check first",
  AVOID_AT_THIS_PRICE: "Avoid at this price",
  BID_UP_TO: "Bid up to",
};

/** The bid the cost list is based on: the one asked for, the maximum, the current bid, then the maximum for a sound frame. */
export function costedBid(form: Form, inputs: Inputs, result: Assessment): number | null {
  const asked = parseField("costBid", form.costBid) || null;
  const ifSound = result.verdict === "CHECK_FIRST" && result.ifFrameSound?.verdict === "BID_UP_TO" ? result.ifFrameSound.maxBid : 0;
  const dollars = asked ?? (result.verdict === "BID_UP_TO" ? result.maxBid : (inputs.currentBidCents ?? 0) / 100 || ifSound);
  return dollars > 0 ? Math.floor(dollars) : null;
}

export function assumptions(inputs: Inputs): string[] {
  return [
    "The maximum bid uses the high repair cost.",
    ...(inputs.repairsStatus === "entered" ? [] : ["Repairs are guessed from the damage, notes, highlights and odometer in the listing. Possible repairs count only in the high total."]),
    ...(inputs.estimated?.storage ? ["You collect the vehicle before storage charges start."] : []),
    inputs.bidMode === "live" ? "You bid live, not in advance." : "You bid in advance, not live.",
    inputs.licensedDealer
      ? "You are a licensed dealer, so there are no broker fees."
      : "You buy through a broker, who charges the greater of a flat fee or a percentage.",
    inputs.privateSale
      ? "The seller is private: Ontario retail sales tax applies to the bid and invoice tax to the fees."
      : "The seller charges tax on the bid and on every fee.",
    inputs.comparablesCents.length >= 3
      ? "Your ceiling is the lower of your budget and resale value after the discount and margin."
      : "Your ceiling is your budget alone, because fewer than three comparable prices are entered.",
    `Payment is due within ${config.paymentDeadlineDays.value} business days (${statusNames[config.paymentDeadlineDays.status].toLowerCase()}).`,
  ];
}

/** What a sound frame would allow. Always worded as a condition. */
export function ifFrameSoundText(result: Assessment): string | null {
  if (result.verdict !== "CHECK_FIRST" || !result.ifFrameSound) return null;
  const { ifFrameSound } = result;
  if (ifFrameSound.verdict === "BID_UP_TO") return `If a mechanic says the frame is sound: up to ${wholeDollars(ifFrameSound.maxBid)}`;
  const { high } = ifFrameSound.maxBids;
  return high === null
    ? "Even with a sound frame, no bid fits your ceiling with high repairs"
    : `Even with a sound frame, bidding has reached your ${wholeDollars(high)} maximum`;
}

export function summaryText(form: Form, warningList: string[]): string {
  const inputs = toInputs(form);
  const result = assess(inputs);
  const bid = costedBid(form, inputs, result);
  const section = (title: string, lines: string[]) => (lines.length ? ["", title, ...lines.map((line) => `- ${line}`)] : []);

  return [
    vehicleName(form),
    result.verdict === "BID_UP_TO" ? `Bid up to ${wholeDollars(result.maxBid)} (estimate)` : verdictNames[result.verdict],
    ...result.reasons.map((reason) => `- ${reason}`),
    ...(ifFrameSoundText(result) ? [`${ifFrameSoundText(result)} (estimate)`] : []),
    ...section(
      "Repairs counted",
      enteredRepairs(form) ? ["Your own figures"] : listedRepairs(form).map(({ name, reason, certainty }) => `${name}, ${certainty} (${reason})`),
    ),
    ...(bid === null
      ? []
      : [
          ...section(
            `Estimated all-in cost at a ${wholeDollars(bid)} bid, with high repairs`,
            costLines(bid, inputs, "high").map(
              (line) =>
                `${line.label}: ${line.cents === null ? "missing" : money(line.cents)}${line.group === "bid" ? "" : ` (${statusNames[line.status].toLowerCase()})`}`,
            ),
          ),
          `${costLines(bid, inputs, "high").some((line) => line.cents === null) ? "Total so far, with costs missing" : "Total"}: ${money(allIn(bid, inputs, "high"))}`,
        ]),
    ...section("Warnings", warningList),
    ...section("Assumptions", assumptions(inputs)),
    "",
    disclaimer,
  ].join("\n");
}
