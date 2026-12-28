import { frameRustModels } from "./config";
import { damageMismatch } from "./findings";
import type { Form } from "./form";
import { readNotes } from "./listing";

/** Plain cautions that do not change the verdict by themselves. */
export function warnings(form: Form, photosReviewed: boolean): string[] {
  const { frameFailed, frameRust } = readNotes(`${form.primaryDamage}\n${form.notes}`);
  const year = Number(form.year);
  const rustModel = frameRustModels.value.some(
    ({ make, model, from, to }) =>
      form.make.toUpperCase() === make && form.model.toUpperCase().startsWith(model) && year >= from && year <= to,
  );
  const mismatch = photosReviewed ? damageMismatch(form.primaryDamage, form.findings) : null;

  return [
    frameFailed && form.frame !== "FAILED" && "The listing reports frame damage, but the frame is not marked as failed.",
    frameRust && "The listing mentions rust on the frame. Have it checked before you bid.",
    rustModel &&
      "Trucks like this are known for frame rust. Toyota's frame program was not a safety recall, so it is not in the recall list. Whether it covered this truck in Canada is unverified.",
    /run and drive/i.test(form.highlights) &&
      '"Run and Drive" only means the vehicle started and moved under its own power. It says nothing about whether it is roadworthy.',
    /\bunfit\b/i.test(form.ownershipText) &&
      '"Unfit" appears to mean the vehicle has no valid safety certificate yet. This is unverified, so check before you bid.',
    form.brand === "REBUILT" &&
      "A Rebuilt brand from another province counts as Salvage in Ontario until the vehicle passes an Ontario inspection. Check where it was branded.",
    mismatch,
  ].filter((warning) => typeof warning === "string");
}
