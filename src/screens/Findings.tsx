import { useEffect, useRef, useState } from "react";
import type { FrameStatus, Level } from "../calc";
import { repairCosts, type RepairCode } from "../config";
import { type Area, areaNames, type Finding, startingCosts, usesStartingCosts } from "../findings";
import { acceptedFindings, hasHappened, LISTING_NOTES, parseNumber } from "../form";
import type { Photo } from "../photos";
import type { Review } from "../review";
import { levels, statusNames, wholeDollars } from "../summary";
import { Caution, Choice, type FormProps, type Go, numberError, Select, TextInput } from "../ui";

const levelNames: Record<Level, string> = { low: "Low", likely: "Likely", high: "High" };
const confidenceNames = { low: "Low confidence", medium: "Medium confidence", high: "High confidence" };
const repairOptions: [RepairCode | "", string][] = [
  ["", "Something else, I have a quote"],
  ...(Object.keys(repairCosts.value) as RepairCode[]).map((code): [RepairCode, string] => [code, repairCosts.value[code].name]),
];

export function Findings({ form, set, photos, review, go }: FormProps & { photos: Photo[]; review: Review; go: Go }) {
  const [editing, setEditing] = useState<string | null>(null);
  const pending = form.findings.filter((finding) => finding.userStatus === "pending").length;
  const change = (id: string, update: Partial<Finding>) =>
    set((current) => ({
      ...current,
      findings: current.findings.map((finding) => (finding.id === id ? { ...finding, ...update } : finding)),
    }));

  function addIssue() {
    const id = crypto.randomUUID();
    set((current) => ({
      ...current,
      findings: [
        ...current.findings,
        {
          id,
          source: "you",
          photoId: null,
          area: "other",
          whatIsVisible: "",
          confidence: null,
          repairCode: null,
          userStatus: "accepted",
          ...startingCosts(null),
        },
      ],
    }));
    setEditing(id);
  }

  return (
    <>
      <h1 tabIndex={-1}>Check the findings</h1>
      {review.status === "done" && (
        <Caution>
          <p>
            {form.findings.some((finding) => finding.source === "photo")
              ? "An AI wrote the photo findings. It can miss damage and can report damage that is not there, so compare each one with its photo."
              : "The AI reported no problems in your photos. It can miss damage, so this does not mean there is none."}
          </p>
        </Caution>
      )}

      <section id="findings" tabIndex={-1} aria-label="Issues found">
        <p role="status">
          {form.findings.length === 0
            ? "No issues yet. Add any you know about."
            : pending > 0
              ? `${pending} of ${form.findings.length} still need your decision. Only what you keep is counted.`
              : "Every finding has your decision. Only what you kept is counted."}
        </p>
        {form.findings.map((finding) => (
          <Card
            key={finding.id}
            finding={finding}
            photos={photos}
            editing={editing === finding.id}
            setEditing={(on) => setEditing(on ? finding.id : null)}
            change={(update) => change(finding.id, update)}
            discard={() => {
              set((current) => ({ ...current, findings: current.findings.filter(({ id }) => id !== finding.id) }));
              document.getElementById("findings")?.focus();
            }}
          />
        ))}
        <button type="button" onClick={addIssue}>
          Add an issue
        </button>
        {acceptedFindings(form).length === 0 && (
          <Choice
            type="checkbox"
            id="noRepairs"
            label="I expect no repairs, so count $0"
            checked={form.noRepairs}
            onChange={(noRepairs) => set({ noRepairs })}
          />
        )}
      </section>

      <Frame form={form} set={set} />
      <button type="button" className={pending > 0 ? "" : "main"} onClick={() => go("result")}>
        Next: see the result
      </button>
    </>
  );
}

function Card(props: {
  finding: Finding;
  photos: Photo[];
  editing: boolean;
  setEditing: (on: boolean) => void;
  change: (update: Partial<Finding>) => void;
  discard: () => void;
}) {
  const { finding, photos, editing, setEditing, change, discard } = props;
  const card = useRef<HTMLElement>(null);
  // The pressed button disappears, so keep keyboard and screen reader users on this card.
  const decide = (userStatus: Finding["userStatus"]) => {
    change({ userStatus });
    setEditing(false);
    card.current?.focus({ preventScroll: true });
  };
  useEffect(() => {
    if (editing) document.getElementById(`${finding.id}-what`)?.focus();
  }, [editing, finding.id]);
  const index = photos.findIndex((photo) => photo.id === finding.photoId);
  const photo = photos[index];
  const name = finding.whatIsVisible || "Issue you added";
  const source =
    finding.source === "photo"
      ? `${photo ? `Photo ${index + 1}` : "Photo removed"}. ${confidenceNames[finding.confidence ?? "low"]}.`
      : finding.source === "listing"
        ? "From the listing notes."
        : "Added by you.";

  if (finding.userStatus === "removed") {
    return (
      <article className="finding removed" ref={card} tabIndex={-1} aria-label={`Removed: ${name}`}>
        <p>Removed: {name}</p>
        <button type="button" onClick={() => decide("pending")} aria-label={`Put back: ${name}`}>
          Put back
        </button>
      </article>
    );
  }

  const costs = levels.map((level) => parseNumber(finding[level]));
  const readable = costs.every((cost) => typeof cost === "number");
  return (
    <article className="finding" ref={card} tabIndex={-1} aria-label={name}>
      {photo && (
        <a className="finding-photo" href={photo.url} target="_blank">
          <img src={photo.url} alt={`Photo ${index + 1}`} />
          Open full size in a new tab
        </a>
      )}
      <div className="finding-body">
        <h2>{name}</h2>
        <p>
          {areaNames[finding.area]}. {source}
        </p>
        <p>Suggested repair: {finding.repairCode ? repairCosts.value[finding.repairCode].name.toLowerCase() : "none, needs a quote"}.</p>
        <p className={readable ? "finding-cost" : "finding-cost error"}>
          {readable
            ? `Low ${wholeDollars(costs[0]!)}, likely ${wholeDollars(costs[1]!)}, high ${wholeDollars(costs[2]!)}, tax included.`
            : "Add a low, likely and high cost before this can be counted."}
          {readable && <small>{statusNames[usesStartingCosts(finding) ? repairCosts.status : "entered"]}</small>}
        </p>

        {editing && (
          <div className="edit">
            <TextInput
              id={`${finding.id}-what`}
              label="What is wrong"
              value={finding.whatIsVisible}
              onChange={(whatIsVisible) => change({ whatIsVisible })}
            />
            <Select<Area>
              id={`${finding.id}-area`}
              label="Where"
              value={finding.area}
              onChange={(area) => change({ area })}
              options={Object.entries(areaNames) as [Area, string][]}
            />
            <Select<RepairCode | "">
              id={`${finding.id}-repair`}
              label="Repair"
              value={finding.repairCode ?? ""}
              onChange={(code) => change({ repairCode: code || null, ...startingCosts(code || null) })}
              options={repairOptions}
              hint="Choosing a repair fills in placeholder costs."
            />
            <div className="columns three">
              {levels.map((level) => (
                <TextInput
                  key={level}
                  id={`${finding.id}-${level}`}
                  label={`${levelNames[level]} ($)`}
                  inputMode="decimal"
                  value={finding[level]}
                  error={parseNumber(finding[level]) === undefined && numberError()}
                  onChange={(value) => change({ [level]: value })}
                />
              ))}
            </div>
          </div>
        )}

        <div className="actions row">
          {editing ? (
            <button type="button" className="main" onClick={() => decide("accepted")}>
              Save and keep
            </button>
          ) : (
            <>
              {finding.userStatus === "accepted" ? (
                <p className="kept">Kept</p>
              ) : (
                <button type="button" className="main" aria-label={`Keep: ${name}`} onClick={() => decide("accepted")}>
                  Keep
                </button>
              )}
              <button type="button" aria-label={`Edit: ${name}`} onClick={() => setEditing(true)}>
                Edit
              </button>
            </>
          )}
          <button
            type="button"
            aria-label={`Remove: ${name}`}
            onClick={() => (finding.source === "you" ? discard() : decide("removed"))}
          >
            Remove
          </button>
        </div>
      </div>
    </article>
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
      <legend>Frame</legend>
      <p>Photos cannot show that a frame is sound. Without a check in person, you will see costs but no maximum bid.</p>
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
