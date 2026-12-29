import { frameRustModels } from "./config";
import type { Form } from "./form";
import { readNotes } from "./listing";

/** Plain cautions that do not change the verdict by themselves. */
export function warnings(form: Form): string[] {
  const { frameFailed, frameRust } = readNotes(`${form.primaryDamage}\n${form.secondaryDamage}\n${form.notes}`);
  const year = Number(form.year);
  const rustModel = frameRustModels.value.some(
    ({ make, model, from, to }) =>
      form.make.toUpperCase() === make && form.model.toUpperCase().startsWith(model) && year >= from && year <= to,
  );

  return [
    frameFailed && form.frame !== "FAILED" && "The listing reports frame damage, but the frame is not marked as failed.",
    frameRust && "The listing mentions rust on the frame. Have it checked before you bid.",
    rustModel &&
      "Trucks like this are known for frame rust. Toyota's frame program was not a safety recall, so it is not in the recall list. Whether it covered this truck in Canada is unverified.",
    /run and drive/i.test(form.highlights) &&
      '"Run and Drive" only means the vehicle started and moved under its own power. It says nothing about whether it is roadworthy.',
    /\bunfit\b/i.test(form.ownershipText) &&
      '"Unfit" appears to mean the vehicle has no valid safety certificate yet. This is unverified, so check before you bid.',
    /not actual/i.test(form.notes) && "The listing says the odometer is not actual, so the real distance could be higher.",
    /clean title/i.test(form.ownershipText) &&
      form.brand === "NONE" &&
      'The listing says "clean title", which this tool reads as no brand. That is unverified, so check the brand on the permit.',
    form.brand === "REBUILT" &&
      "A Rebuilt brand from another province counts as Salvage in Ontario until the vehicle passes an Ontario inspection. Check where it was branded.",
  ].filter((warning) => typeof warning === "string");
}
