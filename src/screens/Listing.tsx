import { useState } from "react";
import type { Brand } from "../calc";
import { applyListing, syncNotes } from "../form";
import { parseListing, provinceNames } from "../listing";
import { type FormProps, type Go, NumberInput, Select, TextInput } from "../ui";

const wanted = [
  ["year", "year"],
  ["make", "make"],
  ["model", "model"],
  ["odometerKm", "odometer"],
  ["ownershipText", "ownership brand"],
  ["primaryDamage", "damage"],
  ["yardProvince", "yard province"],
  ["currentBid", "current bid"],
  ["notes", "notes"],
] as const;

export function Listing({ form, set, go }: FormProps & { go: Go }) {
  const [text, setText] = useState("");
  const [message, setMessage] = useState<{ error: boolean; text: string } | null>(null);
  const filled = Boolean(form.year || form.make || form.model);

  function read() {
    if (!text.trim()) return setMessage({ error: true, text: "Paste the listing text first." });
    const parsed = parseListing(text);
    const missing = wanted.filter(([key]) => !parsed[key]).map(([, name]) => name);
    if (missing.length === wanted.length) {
      return setMessage({ error: true, text: "No vehicle details were found in that text. Fill in the fields below yourself." });
    }
    set((current) => applyListing(current, parsed));
    setMessage({
      error: false,
      text: missing.length
        ? `Filled in what was there. Not found: ${missing.join(", ")}. Check every field below.`
        : "Every field was filled in. Check each one below.",
    });
  }

  return (
    <>
      <h1 tabIndex={-1}>Paste the listing</h1>
      <p>Copy the text of the auction page and paste it here. It stays in your browser.</p>
      <div className="field">
        <label htmlFor="listing-text">Listing text</label>
        <textarea
          id="listing-text"
          rows={6}
          value={text}
          aria-invalid={Boolean(message?.error)}
          aria-describedby="listing-message"
          onChange={(event) => setText(event.target.value)}
        />
        <p id="listing-message" role="status" className={message?.error ? "error" : "hint"}>
          {message?.text ?? "You can also skip this and fill in the fields yourself."}
        </p>
      </div>
      <button type="button" className={filled ? "" : "main"} onClick={read}>
        Read listing
      </button>

      <h2>Vehicle details</h2>
      <div className="columns">
        <TextInput id="year" label="Year" inputMode="numeric" value={form.year} onChange={(year) => set({ year })} />
        <TextInput id="make" label="Make" value={form.make} onChange={(make) => set({ make })} />
        <TextInput id="model" label="Model" value={form.model} onChange={(model) => set({ model })} />
        <TextInput
          id="odometerKm"
          label="Odometer (km)"
          inputMode="numeric"
          value={form.odometerKm}
          onChange={(odometerKm) => set({ odometerKm })}
        />
        <Select<Brand>
          id="brand"
          label="Ownership brand"
          value={form.brand}
          onChange={(brand) => set({ brand })}
          hint={form.ownershipText ? `The listing says "${form.ownershipText}".` : undefined}
          options={[
            ["UNKNOWN", "Unknown"],
            ["NONE", "None"],
            ["REBUILT", "Rebuilt"],
            ["SALVAGE", "Salvage"],
            ["IRREPARABLE", "Irreparable"],
          ]}
        />
        <Select
          id="vehicleType"
          label="Vehicle type"
          value={form.vehicleType}
          onChange={(vehicleType) => set({ vehicleType })}
          options={[
            ["LIGHT", "Car, truck, van or SUV"],
            ["MOTORCYCLE", "Motorcycle"],
          ]}
        />
        <Select
          id="yardProvince"
          label="Province of the yard"
          value={form.yardProvince}
          onChange={(yardProvince) => set({ yardProvince })}
          options={[["", "Not set"], ...Object.entries(provinceNames)]}
        />
        <NumberInput field="currentBid" form={form} set={set} hint="In Canadian dollars. Leave blank if there is none." />
        <TextInput
          id="primaryDamage"
          label="Damage listed"
          value={form.primaryDamage}
          onChange={(primaryDamage) => set((current) => syncNotes({ ...current, primaryDamage }))}
        />
        <TextInput
          id="highlights"
          label="Highlights"
          value={form.highlights}
          onChange={(highlights) => set({ highlights })}
          hint='For example, "Run and Drive".'
        />
      </div>
      <div className="field">
        <label htmlFor="notes">Notes</label>
        <textarea
          id="notes"
          rows={3}
          value={form.notes}
          aria-describedby="notes-hint"
          onChange={(event) => set((current) => syncNotes({ ...current, notes: event.target.value }))}
        />
        <p id="notes-hint" className="hint">
          Reports of frame damage, ABS, airbag or engine light problems are picked up from here.
        </p>
      </div>
      <button type="button" className={filled ? "main" : ""} onClick={() => go("photos")}>
        Next: photos
      </button>
    </>
  );
}
