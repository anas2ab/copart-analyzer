import { useEffect, useState } from "react";
import { allIn, assess, type Assessment, type CostLine, costLines, type Inputs, missingItems, type Need } from "../calc";
import * as config from "../config";
import { missingViews, requiredViews } from "../findings";
import { acceptedFindings, type Form, parseNumber, toInputs, vehicleName } from "../form";
import { findRecalls, type RecallResult } from "../recalls";
import type { Review } from "../review";
import { assumptions, costedBid, disclaimer, money, statusNames, summaryText, verdictNames, wholeDollars } from "../summary";
import { Caution, Choice, type FormProps, type Go, Group, NumberInput, type Screen, Select, Sign } from "../ui";
import { warnings } from "../warnings";

const fieldScreens: Record<string, Screen> = {
  frame: "findings",
  frameCheckedBy: "findings",
  findings: "findings",
  brand: "listing",
  yardProvince: "listing",
  currentBid: "listing",
};

export function Result({ form, set, review, go }: FormProps & { review: Review; go: Go }) {
  const inputs = toInputs(form);
  const result = assess(inputs);
  const bid = costedBid(form, inputs, result);
  const reviewed = review.status === "done";
  const missingPhotos = reviewed ? missingViews(review.views) : Object.values(requiredViews);
  const cautions = warnings(form, reviewed);
  const needs: Need[] = [
    ...(inputs.frame === "UNKNOWN" ? [{ label: "A frame check", field: "frame" }] : []),
    ...(inputs.brand === "UNKNOWN" ? [{ label: "The ownership brand", field: "brand" }] : []),
    ...missingItems(inputs),
  ];

  return (
    <div className="result">
      <div className="answer">
        <h1 tabIndex={-1}>{vehicleName(form)}</h1>
        <p className="muted">
          {[
            form.odometerKm && `${Number(form.odometerKm).toLocaleString("en-CA")} km.`,
            inputs.currentBidCents !== null && `Bidding is at ${wholeDollars(inputs.currentBidCents / 100)}.`,
          ]
            .filter(Boolean)
            .join(" ")}
        </p>
        <Verdict inputs={inputs} result={result} needs={needs} />
        {result.verdict === "CHECK_FIRST" && (
          <section aria-labelledby="needs">
            <h2 id="needs">Still needed for a maximum bid</h2>
            <ul className="needs">
              {needs.map((need) => (
                <li key={need.field + need.label}>
                  <button type="button" onClick={() => go(fieldScreens[need.field] ?? "result", need.field)}>
                    {need.label}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      <div className="details">
        {bid === null ? (
          <section>
            <h2>All-in cost</h2>
            <p>Enter a bid to see every cost.</p>
          </section>
        ) : (
          <Costs form={form} inputs={inputs} bid={bid} go={go} />
        )}
        <NumberInput
          field="costBid"
          form={form}
          set={set}
          hint="Leave blank to use the maximum bid, or the current bid if there is no maximum."
        />

        <section>
          <h2>Your numbers</h2>
          <Numbers form={form} set={set} inputs={inputs} />
        </section>

        {cautions.length > 0 && (
          <section>
            <h2>Warnings</h2>
            {cautions.map((caution) => (
              <Caution key={caution}>
                <p>{caution}</p>
              </Caution>
            ))}
          </section>
        )}

        <Recalls form={form} />

        <section>
          <h2>{reviewed ? "Photos still needed" : "Photos to ask for"}</h2>
          {missingPhotos.length === 0 ? (
            <p>Every useful view is covered.</p>
          ) : (
            <ul>
              {missingPhotos.map((view) => (
                <li key={view}>{view}</li>
              ))}
            </ul>
          )}
        </section>

        <section>
          <h2>Before you bid</h2>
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

        <CopySummary text={() => summaryText(form, cautions, missingPhotos)} />
        <p className="muted">{disclaimer}</p>
      </div>
    </div>
  );
}

function Verdict({ inputs, result, needs }: { inputs: Inputs; result: Assessment; needs: Need[] }) {
  const title = verdictNames[result.verdict];
  if (result.verdict === "BID_UP_TO") {
    const { likely, low } = result.maxBids;
    return (
      <>
        <Sign
          verdict={result.verdict}
          title={title}
          amount={wholeDollars(result.maxBid)}
          note="Estimate. Allows for high repairs."
        />
        {low !== null && likely !== null && low > result.maxBid && (
          <p>
            Only if a mechanic confirms: <b>{wholeDollars(likely)}</b> with likely repairs, or <b>{wholeDollars(low)}</b> with
            low repairs. Both are estimates.
          </p>
        )}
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

  const [main, note] =
    inputs.frame === "UNKNOWN"
      ? ["Nobody has checked the frame", "No maximum bid until someone does."]
      : inputs.brand === "UNKNOWN"
        ? ["The ownership brand is unknown", "No maximum bid until you know it."]
        : [needs.length === 1 ? "One thing is still needed" : `${needs.length} things are still needed`, "No maximum bid until then."];
  return <Sign verdict={result.verdict} title={title} main={main} note={note} />;
}

function Costs({ form, inputs, bid, go }: { form: Form; inputs: Inputs; bid: number; go: Go }) {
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
  const accepted = acceptedFindings(form);
  const { low, likely } = inputs.repairsCents;

  return (
    <section>
      <h2>Estimated all-in cost at a {wholeDollars(bid)} bid</h2>
      <p className="total">
        <span>{incomplete ? "Total so far, with costs missing" : "Total, with high repairs"}</span>
        <b>{money(allIn(bid, inputs, "high"))}</b>
      </p>
      <p className="winning">
        <span>
          Winning bid<small>The bid being costed</small>
        </span>
        <b>{money(bid * 100)}</b>
      </p>
      <Group title="Auction and broker fees" detail={detail("fees")} amount={amount("fees")}>
        {list("fees")}
        <button type="button" onClick={() => go("result", inputs.licensedDealer ? "storage" : "brokerFlat")}>
          {inputs.licensedDealer ? "Change storage" : "Change broker fee or storage"}
        </button>
      </Group>
      <Group title="Repairs, tax included" detail="High figure used" amount={amount("repairs")}>
        <ul className="lines">
          {accepted.length === 0 ? (
            <Line label="Repairs" status={statusNames.entered} cents={inputs.repairsCents.high} />
          ) : (
            accepted.map((finding) => {
              const high = parseNumber(finding.high);
              return (
                <Line
                  key={finding.id}
                  label={finding.whatIsVisible || "Issue you added"}
                  status={statusNames[inputs.repairsStatus]}
                  cents={high == null ? null : Math.round(high * 100)}
                />
              );
            })
          )}
        </ul>
        {low !== null && likely !== null && (
          <p>
            All repairs together: low {money(low)}, likely {money(likely)}.
          </p>
        )}
        <button type="button" onClick={() => go("findings", "findings")}>
          Change repairs
        </button>
      </Group>
      <Group title="Tax" detail={statusNames[inGroup("tax")[0]!.status]} amount={amount("tax")}>
        {list("tax")}
      </Group>
      <Group title="Towing and road costs" detail={detail("road")} amount={amount("road")}>
        {list("road")}
        <button type="button" onClick={() => go("result", "tow")}>
          Change these costs
        </button>
      </Group>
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
      <NumberInput field="budget" form={form} set={set} hint="The most you can spend in total, repairs included." />
      <Group title="Quotes" detail="Towing, inspections, plates and storage">
        <p>Enter a quote for each, or 0 if it does not apply.</p>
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
  repairCosts: "Starting repair costs",
  maxPhotos: "Photo limit",
  maxPhotoEdge: "Photo size",
  maxPhotoBytes: "Photo file size",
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
