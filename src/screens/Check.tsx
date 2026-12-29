import { useEffect, useState } from "react";
import { allIn, assess, type Assessment, type Brand, type CostLine, costLines, type FrameStatus, type Inputs, type Level, missingItems, type Need, type Priced } from "../calc";
import * as config from "../config";
import { enteredRepairs, type Form, hasHappened, listedRepairs, LISTING_NOTES, type Repair, syncNotes, toInputs, vehicleName } from "../form";
import { parseListing, provinceNames } from "../listing";
import { findRecalls, type RecallResult } from "../recalls";
import { assumptions, costedBid, disclaimer, ifFrameSoundText, money, statusNames, summaryText, verdictNames, wholeDollars } from "../summary";
import { Caution, Choice, type FormProps, type Go, Group, NumberInput, Select, Sign, TextInput } from "../ui";
import { warnings } from "../warnings";

const wanted = [
  ["year", "year"],
  ["make", "make"],
  ["model", "model"],
  ["odometerKm", "odometer"],
  ["ownershipText", "ownership brand"],
  ["primaryDamage", "damage"],
  ["highlights", "highlights"],
  ["yardProvince", "yard province"],
  ["currentBid", "current bid"],
] as const;

/** What to tell the user about the text in the box. */
function reading(text: string): { error: boolean; message: string } {
  if (!text.trim()) return { error: false, message: "On the listing page, select everything, copy it and paste it here." };
  if (/^https?:\/\/\S+$/.test(text.trim())) {
    if (parseListing(text).make) {
      return {
        error: false,
        message:
          "The link only gives the vehicle, title and province. Copart blocks this tool from opening links. For the damage, odometer and bid, copy the text of the page, or use the bookmark button.",
      };
    }
    return { error: true, message: "Copart blocks this tool from opening links. Copy the text of the page instead, or use the bookmark button." };
  }
  const parsed = parseListing(text);
  const missing = wanted.filter(([key]) => !parsed[key]).map(([, name]) => name);
  if (missing.length === wanted.length) return { error: true, message: "No vehicle details were found in that text." };
  return {
    error: false,
    message: missing.length ? `Listing read. Not found: ${missing.join(", ")}.` : "Listing read. Every detail was found.",
  };
}

export function Check(props: FormProps & { go: Go; text: string; readListing: (text: string) => void }) {
  const { form, set, go, text, readListing } = props;
  const inputs = toInputs(form);
  const result = assess(inputs);
  const bid = costedBid(form, inputs, result);
  const cautions = warnings(form);
  const read = reading(text);
  const started = Boolean(form.make || form.primaryDamage || form.brand !== "UNKNOWN");
  const needs: Need[] = [
    ...(inputs.frame === "UNKNOWN" ? [{ label: "A frame check", field: "frame" }] : []),
    ...(inputs.brand === "UNKNOWN" ? [{ label: "The ownership brand", field: "brand" }] : []),
    ...missingItems(inputs),
  ];

  return (
    <div className="result">
      <div className="answer">
        <h1 tabIndex={-1}>Check a listing</h1>
        <div className="field">
          <label htmlFor="listing-text">Listing text</label>
          <textarea
            id="listing-text"
            rows={started ? 2 : 6}
            value={text}
            aria-invalid={read.error}
            aria-describedby="listing-message"
            onChange={(event) => readListing(event.target.value)}
          />
          <p id="listing-message" role="status" className={read.error ? "error" : "hint"}>
            {read.message}
          </p>
        </div>
        <NumberInput field="budget" form={form} set={set} hint="The most you can spend in total, repairs included. This browser remembers it." />
        {started && (
          <>
            <div>
              <h2 className="vehicle">{vehicleName(form)}</h2>
              <p className="muted">
                {[
                  form.odometerKm && `${Number(form.odometerKm).toLocaleString("en-CA")} km.`,
                  inputs.currentBidCents !== null && `Bidding is at ${wholeDollars(inputs.currentBidCents / 100)}.`,
                ]
                  .filter(Boolean)
                  .join(" ")}
              </p>
            </div>
            <Verdict inputs={inputs} result={result} needs={needs} />
            {result.verdict === "CHECK_FIRST" && (
              <section aria-labelledby="needs">
                <h2 id="needs">Still needed for a maximum bid</h2>
                <ul className="needs">
                  {needs.map((need) => (
                    <li key={need.field + need.label}>
                      <button type="button" onClick={() => go(need.field)}>
                        {need.label}
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </div>

      <div className="details">
        {(!started || !form.primaryDamage) && <BookmarkButton />}
        {started && (
          <>
            <section>
              <h2>{bid === null ? "All-in cost" : `Estimated all-in cost at a ${wholeDollars(bid)} bid`}</h2>
              <NumberInput
                field="costBid"
                form={form}
                set={set}
                hint="Try any bid. Leave blank to use the maximum bid, or the current bid if there is no maximum."
              />
              {bid === null ? <p>Enter a budget or a bid to see every cost.</p> : <Costs inputs={inputs} bid={bid} go={go} />}
            </section>
            <Repairs form={form} inputs={inputs} go={go} />
          </>
        )}
        {started && cautions.length > 0 && (
          <section>
            <h2>Warnings</h2>
            {cautions.map((caution) => (
              <Caution key={caution}>
                <p>{caution}</p>
              </Caution>
            ))}
          </section>
        )}
        <section>
          <h2>{started ? "Change anything" : "No listing text? Fill it in yourself"}</h2>
          <Vehicle form={form} set={set} />
          {started && <Numbers form={form} set={set} inputs={inputs} />}
        </section>
        {started && (
          <>
            <Recalls form={form} />
            <section>
              <h2>Before you bid</h2>
              <p>
                Look through the photos yourself. This tool does not see them. Check for rust, lit warning lights and damage the
                text leaves out, and ask for any missing view, above all the frame from underneath.
              </p>
              <p>With the full VIN, you can check the vehicle's history and whether money is owed on it.</p>
              <ul>
                <li>
                  <a href="https://www.carfax.ca/Order">Carfax Canada report</a>
                </li>
                <li>
                  <a href="https://www.ontario.ca/page/used-vehicle-information-package">Ontario used vehicle information package</a>
                </li>
              </ul>
              <Group title="Assumptions used">
                <ul>
                  {assumptions(inputs).map((assumption) => (
                    <li key={assumption}>{assumption}</li>
                  ))}
                </ul>
              </Group>
              <Sources />
            </section>
            <CopySummary text={() => summaryText(form, cautions)} />
          </>
        )}
        <p className="muted">{disclaimer}</p>
      </div>
    </div>
  );
}

/** Runs in the user's own browser, on a page they opened, and hands its text to this one. */
function BookmarkButton() {
  const [copied, setCopied] = useState<boolean | null>(null);
  const code = () =>
    `javascript:void open(${JSON.stringify(`${window.location.origin}${window.location.pathname}#listing=`)}+encodeURIComponent(location.href+"\\n"+document.body.innerText),"bid-checker")`;
  return (
    <section>
      <h2>Skip the copying next time</h2>
      <p>On a computer, drag this button to your bookmarks bar. Then open a listing and click it. The result opens in a new tab.</p>
      <p>
        {/* React blocks "javascript:" links, so the address is set directly. */}
        <a
          className="bookmark"
          href="#"
          ref={(link) => link?.setAttribute("href", code())}
          onClick={(event) => {
            event.preventDefault();
            navigator.clipboard.writeText(code()).then(
              () => setCopied(true),
              () => setCopied(false),
            );
          }}
        >
          Check this listing
        </a>
      </p>
      <p className="hint" role="status">
        {copied === null
          ? "Cannot drag it? Press it to copy its address, then paste that as the address of a new bookmark."
          : copied
            ? "Copied. Paste it as the address of a new bookmark."
            : "Your browser blocked copying. Drag the button to your bookmarks bar instead."}
      </p>
    </section>
  );
}

function Verdict({ inputs, result, needs }: { inputs: Inputs; result: Assessment; needs: Need[] }) {
  const title = verdictNames[result.verdict];
  if (result.verdict === "BID_UP_TO") {
    return (
      <>
        <Sign
          verdict={result.verdict}
          title={title}
          amount={wholeDollars(result.maxBid)}
          note="Estimate. Allows for high repairs."
        />
        <LowerRepairs result={result} lead="Only if a mechanic confirms" />
      </>
    );
  }
  if (result.verdict === "AVOID_AT_THIS_PRICE") {
    const { high } = result.maxBids;
    return (
      <Sign
        verdict={result.verdict}
        title={title}
        main={
          high === null
            ? "No bid fits your ceiling with high repairs"
            : `Bidding has reached your ${wholeDollars(high)} maximum`
        }
        note={high === null ? undefined : "The maximum is an estimate."}
      />
    );
  }
  if (result.verdict === "AVOID") return <Sign verdict={result.verdict} title={title} main={result.reasons.join(" ")} />;

  const ifSound = result.verdict === "CHECK_FIRST" ? result.ifFrameSound : undefined;
  if (ifSound) {
    return (
      <>
        <Sign
          verdict={result.verdict}
          title={title}
          main={ifFrameSoundText(result)!}
          note="Estimate. Nobody has checked the frame. Allows for high repairs."
        />
        <LowerRepairs result={ifSound} lead="Only if the frame is sound and a mechanic confirms lower repairs" />
      </>
    );
  }
  const [main, note] =
    inputs.frame === "UNKNOWN"
      ? ["Nobody has checked the frame", "No maximum bid until the items below are filled in."]
      : inputs.brand === "UNKNOWN"
        ? ["The ownership brand is unknown", "No maximum bid until you know it."]
        : [needs.length === 1 ? "One thing is still needed" : `${needs.length} things are still needed`, "No maximum bid until then."];
  return <Sign verdict={result.verdict} title={title} main={main} note={note} />;
}

function LowerRepairs({ result, lead }: { result: Priced; lead: string }) {
  const { low, likely, high } = result.maxBids;
  if (low === null || (high !== null && low <= high)) return null;
  return (
    <p>
      {lead}: {likely !== null && <><b>{wholeDollars(likely)}</b> with likely repairs, or </>}
      <b>{wholeDollars(low)}</b> with low repairs. {likely !== null ? "Both are estimates." : "This is an estimate."}
    </p>
  );
}

function Costs({ inputs, bid, go }: { inputs: Inputs; bid: number; go: Go }) {
  const lines = costLines(bid, inputs, "high");
  const incomplete = lines.some((line) => line.cents === null);
  const inGroup = (group: CostLine["group"]) => lines.filter((line) => line.group === group);
  const amount = (group: CostLine["group"]) => {
    const members = inGroup(group);
    const total = members.reduce((sum, line) => sum + (line.cents ?? 0), 0);
    return total === 0 && members.some((line) => line.cents === null) ? "Missing" : money(total);
  };
  const detail = (group: CostLine["group"]) => {
    const members = inGroup(group);
    const blank = members.filter((line) => line.cents === null).length;
    const count = `${members.length} ${members.length === 1 ? "line" : "lines"}`;
    return blank > 0 && blank < members.length ? `${count}, ${blank} missing` : count;
  };
  const list = (group: CostLine["group"]) => (
    <ul className="lines">
      {inGroup(group).map((line) => (
        <Line key={line.label} label={line.label} status={statusNames[line.status]} cents={line.cents} />
      ))}
    </ul>
  );

  return (
    <>
      <p className="total">
        <span>{incomplete ? "Total so far, with costs missing" : "Total, with high repairs"}</span>
        <b>{money(allIn(bid, inputs, "high"))}</b>
      </p>
      {!incomplete &&
        (["likely", "low"] as const).map((level) => (
          <p key={level} className="winning">
            <span>Total, with {level} repairs</span>
            <b>{money(allIn(bid, inputs, level))}</b>
          </p>
        ))}
      <p className="winning">
        <span>
          Winning bid<small>The bid being costed</small>
        </span>
        <b>{money(bid * 100)}</b>
      </p>
      <Group title="Auction and broker fees" detail={detail("fees")} amount={amount("fees")}>
        {list("fees")}
        <button type="button" onClick={() => go(inputs.licensedDealer ? "storage" : "brokerFlat")}>
          {inputs.licensedDealer ? "Change storage" : "Change broker fee or storage"}
        </button>
      </Group>
      <p className="winning">
        <span>
          Repairs, tax included<small>High figure used. {statusNames[inputs.repairsStatus]}</small>
        </span>
        <b>{amount("repairs")}</b>
      </p>
      <Group title="Tax" detail={statusNames[inGroup("tax")[0]!.status]} amount={amount("tax")}>
        {list("tax")}
      </Group>
      <Group title="Towing and road costs" detail={detail("road")} amount={amount("road")}>
        {list("road")}
        <button type="button" onClick={() => go("tow")}>
          Change these costs
        </button>
      </Group>
    </>
  );
}

/** Every repair the listing points to, and what they come to. */
function Repairs({ form, inputs, go }: { form: Form; inputs: Inputs; go: Go }) {
  const own = enteredRepairs(form);
  const listed = own ? [] : listedRepairs(form);
  const missing = Object.values(inputs.repairsCents).includes(null);
  const total = (level: Level) =>
    inputs.repairsCents[level] ?? listed.reduce((sum, { [level]: dollars }) => sum + (dollars ?? 0) * 100, 0);
  const row = ({ name, reason, certainty, low, likely, high }: Repair) => (
    <li key={name + reason}>
      <span>
        {name}
        <small>{reason}</small>
      </span>
      {low === null || likely === null || high === null ? (
        <b>Missing</b>
      ) : certainty === "possible" ? (
        <b>{wholeDollars(high)}</b>
      ) : (
        <b>
          {wholeDollars(likely)}
          <small>
            {wholeDollars(low)} to {wholeDollars(high)}
          </small>
        </b>
      )}
    </li>
  );
  const group = (certainty: Repair["certainty"]) => listed.filter((repair) => repair.certainty === certainty);

  return (
    <section>
      <h2>Repairs it may need</h2>
      <p className="total">
        <span>{missing ? "Repairs so far, with costs missing" : "Total repair cost, likely"}</span>
        <b>{money(total("likely"))}</b>
      </p>
      <p className="winning">
        <span>
          Low to high<small>{statusNames[inputs.repairsStatus]}. Tax included.</small>
        </span>
        <b>
          {wholeDollars(total("low") / 100)} to {wholeDollars(total("high") / 100)}
        </b>
      </p>
      {own && <p>These are your own figures, so the guesses from the listing are not used.</p>}
      {group("likely").length > 0 && (
        <>
          <h3>Likely</h3>
          <ul className="lines">{group("likely").map(row)}</ul>
        </>
      )}
      {group("possible").length > 0 && (
        <>
          <h3>Possible</h3>
          <p>Nothing in the listing confirms these. They count only in the high total, at their usual price.</p>
          <ul className="lines">{group("possible").map(row)}</ul>
        </>
      )}
      <button type="button" onClick={() => go("repairLow")}>
        {own ? "Change repair costs" : "Enter your own repair costs"}
      </button>
    </section>
  );
}

function Line({ label, status, cents }: { label: string; status: string; cents: number | null }) {
  return (
    <li>
      <span>
        {label}
        {cents !== null && <small>{status}</small>}
      </span>
      <b>{cents === null ? "Missing" : money(cents)}</b>
    </li>
  );
}

function Numbers({ form, set, inputs }: FormProps & { inputs: Inputs }) {
  const { low, high, route } = config.towingHint.value;
  const comparables = inputs.comparablesCents.length;
  return (
    <>
      <Group title="Frame" detail={frameOptions.find(([frame]) => frame === form.frame)![1]}>
        <Frame form={form} set={set} />
      </Group>
      <Group title="Repairs" detail={enteredRepairs(form) ? "Your own figures" : "Guessed from the listing"}>
        <p>Enter your own figures, tax included, to replace the guess. Use 0 for none.</p>
        <div className="columns three">
          <NumberInput field="repairLow" form={form} set={set} />
          <NumberInput field="repairLikely" form={form} set={set} />
          <NumberInput field="repairHigh" form={form} set={set} />
        </div>
      </Group>
      <Group title="Quotes" detail="Towing, inspections, plates and storage">
        <p>Replace each estimate when you have a quote. Use 0 if it does not apply.</p>
        <div className="columns">
          <NumberInput
            field="tow"
            form={form}
            set={set}
            hint={`Tax included. One unverified price for ${route} was ${wholeDollars(low)} to ${wholeDollars(high)}.`}
          />
          <NumberInput field="safety" form={form} set={set} />
          <NumberInput
            field="structuralInspection"
            form={form}
            set={set}
            hint="Needed for Salvage, and for Rebuilt from another province."
          />
          <NumberInput field="registration" form={form} set={set} />
          <NumberInput field="storage" form={form} set={set} hint="Before tax. It is taxed with the invoice." />
          <NumberInput field="contingency" form={form} set={set} hint="Extra money for surprises." />
        </div>
      </Group>
      <Group title="Resale value" detail={comparables ? `${comparables} of 5 prices entered` : "Optional"}>
        <p>Enter three to five asking prices for similar vehicles to keep your bid below resale value.</p>
        <div className="columns">
          <NumberInput field="comparable1" form={form} set={set} />
          <NumberInput field="comparable2" form={form} set={set} />
          <NumberInput field="comparable3" form={form} set={set} />
          <NumberInput field="comparable4" form={form} set={set} />
          <NumberInput field="comparable5" form={form} set={set} />
          <NumberInput field="askingDiscount" form={form} set={set} hint="How far below the asking price these usually sell." />
          <NumberInput field="requiredMargin" form={form} set={set} hint="How far below resale value to stay. 0 for none." />
        </div>
        {comparables > 0 && comparables < 3 && <p>Not used yet. Enter at least three prices.</p>}
      </Group>
      <Group title="Bidding, broker and tax">
        <Select
          id="bidMode"
          label="How you will bid"
          value={form.bidMode}
          onChange={(bidMode) => set({ bidMode })}
          options={[
            ["live", "Live"],
            ["preBid", "In advance"],
          ]}
        />
        <Choice
          type="checkbox"
          id="licensedDealer"
          label="I am a licensed dealer and need no broker"
          checked={form.licensedDealer}
          onChange={(licensedDealer) => set({ licensedDealer })}
        />
        {!form.licensedDealer && (
          <>
            <p>The broker charges whichever is greater. The starting values are estimates from a second-hand source.</p>
            <div className="columns">
              <NumberInput field="brokerFlat" form={form} set={set} />
              <NumberInput field="brokerPercent" form={form} set={set} />
            </div>
          </>
        )}
        <Choice
          type="checkbox"
          id="privateSale"
          label="The seller is private, so I pay Ontario retail sales tax"
          checked={form.privateSale}
          onChange={(privateSale) => set({ privateSale })}
        />
        {form.yardProvince !== "" && form.yardProvince !== "ON" && (
          <NumberInput field="outsideOntarioTax" form={form} set={set} hint="Ask the auction which rate goes on the invoice." />
        )}
      </Group>
    </>
  );
}

const sentenceCase = (text: string) => text.slice(0, 1) + text.slice(1).toLowerCase();

function Vehicle({ form, set }: FormProps) {
  const listed = (change: Partial<Form>) => set((current) => syncNotes({ ...current, ...change }));
  return (
    <Group title="Vehicle details" detail="Year, brand, damage, notes and current bid">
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
        <TextInput id="primaryDamage" label="Damage listed" value={form.primaryDamage} onChange={(primaryDamage) => listed({ primaryDamage })} />
        <TextInput
          id="secondaryDamage"
          label="Secondary damage"
          value={form.secondaryDamage}
          onChange={(secondaryDamage) => listed({ secondaryDamage })}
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
        <textarea id="notes" rows={3} value={form.notes} aria-describedby="notes-hint" onChange={(event) => listed({ notes: event.target.value })} />
        <p id="notes-hint" className="hint">
          Reports of frame, engine, transmission, brake, steering, ABS, airbag, rust or key problems are picked up from here.
        </p>
      </div>
    </Group>
  );
}

const frameOptions: [FrameStatus, string][] = [
  ["UNKNOWN", "Nobody has checked it"],
  ["CHECKED_OK", "Checked in person, and it is sound"],
  ["FAILED", "Damaged, bent or rusted through"],
];

function Frame({ form, set }: FormProps) {
  return (
    <fieldset id="frame" tabIndex={-1}>
      <legend className="hidden">Frame</legend>
      <p>A listing cannot show that a frame is sound. Until someone checks it in person, any maximum bid depends on that check.</p>
      {frameOptions.map(([frame, label]) => (
        <Choice
          key={frame}
          type="radio"
          name="frame"
          id={`frame-${frame}`}
          label={label}
          checked={form.frame === frame}
          onChange={() => set({ frame, frameCheckedBy: "", frameCheckedOn: "" })}
        />
      ))}
      {form.frame === "FAILED" && form.frameCheckedBy === LISTING_NOTES && (
        <Caution>
          <p>Marked as failed because the listing reports frame damage.</p>
        </Caution>
      )}
      {form.frame === "CHECKED_OK" && (
        <div className="columns">
          <TextInput
            id="frameCheckedBy"
            label="Who checked it"
            value={form.frameCheckedBy}
            onChange={(frameCheckedBy) => set({ frameCheckedBy })}
            hint="For example, the mechanic or shop."
          />
          <TextInput
            id="frameCheckedOn"
            label="Date checked"
            type="date"
            value={form.frameCheckedOn}
            onChange={(frameCheckedOn) => set({ frameCheckedOn })}
            error={form.frameCheckedOn !== "" && !hasHappened(form.frameCheckedOn) && "Enter today's date or an earlier one."}
          />
        </div>
      )}
    </fieldset>
  );
}

function Recalls({ form }: { form: Form }) {
  const { make, model, year } = form;
  const [state, setState] = useState<{ status: "loading" } | { status: "error" } | RecallResult>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const ready = Boolean(make.trim() && model.trim() && /^\d{4}$/.test(year));

  useEffect(() => {
    if (!ready) return;
    const abort = new AbortController();
    setState({ status: "loading" });
    findRecalls(make, model, year, abort.signal).then(setState, () => {
      if (!abort.signal.aborted) setState({ status: "error" });
    });
    return () => abort.abort();
  }, [make, model, year, ready, attempt]);

  return (
    <section>
      <h2>Recalls</h2>
      {!ready ? (
        <p>Fill in the year, make and model to look up recalls.</p>
      ) : state.status === "loading" ? (
        <p role="status">Looking up recalls.</p>
      ) : state.status === "error" ? (
        <div role="alert">
          <p>The recall list could not be loaded. Everything else still works.</p>
          <button type="button" onClick={() => setAttempt((count) => count + 1)}>
            Try again
          </button>
        </div>
      ) : (
        <>
          {state.status === "found" && state.recalls.length > 0 ? (
            <>
              <p>
                {state.recalls.length} may apply to a {year} {make} {model}. This list does not show whether the work was done.
                Ask a dealer, using the full VIN.
              </p>
              {state.recalls.map((recall) => (
                <Group key={recall.number} title={sentenceCase(recall.system)} detail={`Recall ${recall.number}, ${recall.date}`}>
                  <p>{recall.text}</p>
                </Group>
              ))}
            </>
          ) : (
            <p>
              No recall matched "{year} {make} {model}". That does not prove there are none, because names can differ. Search
              Transport Canada's recall site to be sure.
            </p>
          )}
          <p className="hint">
            Transport Canada recall file dated {state.updated}. Contains information licensed under the{" "}
            <a href="https://open.canada.ca/en/open-government-licence-canada">Open Government Licence – Canada</a>.
          </p>
        </>
      )}
    </section>
  );
}

const sourceNames: Record<keyof typeof config, string> = {
  buyerFee: "Buyer fee",
  virtualFee: "Virtual bid fee",
  gateFee: "Gate fee",
  environmentalFee: "Environmental fee",
  mailingFee: "Mailing fee",
  brokerSurcharge: "Auction surcharge on broker purchases",
  brokerFlat: "Broker's flat fee",
  brokerPercent: "Broker's percentage",
  ontarioHstPercent: "13% HST on the invoice",
  privateSaleTaxPercent: "13% retail sales tax on a private sale",
  towingHint: "Towing price example",
  paymentDeadlineDays: "Payment deadline",
  startingContingency: "Starting contingency",
  repairCosts: "Cost of each repair",
  damageRepairs: "Repairs each damage type points to",
  wearRepairs: "Wear parts by odometer reading",
  towingCosts: "Towing by province",
  safetyCost: "Safety inspection",
  structuralInspectionCost: "Structural inspection",
  registrationCost: "Permit and plates",
  storageCost: "Storage",
  outsideOntarioTaxPercent: "13% tax for a yard outside Ontario",
  frameRustModels: "Frame rust warning",
};

function Sources() {
  return (
    <Group title="Sources and dates">
      <ul className="sources">
        {(Object.keys(sourceNames) as (keyof typeof config)[]).map((name) => {
          const { status, checkedOn, source } = config[name];
          return (
            <li key={name}>
              <b>{sourceNames[name]}</b>
              <small>
                {statusNames[status]}. Checked {checkedOn}.{" "}
                {source.startsWith("https://") ? <a href={source}>{new URL(source).hostname}</a> : source}
              </small>
            </li>
          );
        })}
      </ul>
    </Group>
  );
}

function CopySummary({ text }: { text: () => string }) {
  const [state, setState] = useState<{ copied: true } | { copied: false; text: string } | null>(null);
  async function copy() {
    const summary = text();
    try {
      await navigator.clipboard.writeText(summary);
      setState({ copied: true });
    } catch {
      setState({ copied: false, text: summary });
    }
  }
  return (
    <section>
      <button type="button" className="main" onClick={() => void copy()}>
        Copy a text summary
      </button>
      <div role="status">
        {state?.copied === true && <p>Copied.</p>}
        {state?.copied === false && (
          <div className="field">
            <label htmlFor="summary">Your browser blocked copying. Select this text and copy it yourself.</label>
            <textarea id="summary" rows={10} readOnly value={state.text} />
          </div>
        )}
      </div>
    </section>
  );
}
