import type { ReactNode } from "react";
import type { Assessment } from "./calc";
import { estimateFor, fieldLabels, type Form, isPercent, MAX_DOLLARS, type NumberField, parseField } from "./form";

/** Opens the group a control is in and moves to it. */
export type Go = (field: string) => void;
export type SetForm = (change: Partial<Form> | ((form: Form) => Form)) => void;
export type FormProps = { form: Form; set: SetForm };

export function Field(props: { id: string; label: string; hint?: ReactNode; error?: string | false; children: (describedBy?: string) => ReactNode }) {
  const noteId = props.error || props.hint ? `${props.id}-note` : undefined;
  return (
    <div className="field">
      <label htmlFor={props.id}>{props.label}</label>
      {props.children(noteId)}
      {props.error ? (
        <p id={noteId} className="error">
          {props.error}
        </p>
      ) : (
        props.hint && (
          <p id={noteId} className="hint">
            {props.hint}
          </p>
        )
      )}
    </div>
  );
}

export const numberError = (percent = false) =>
  `Enter a number from 0 to ${percent ? "100" : MAX_DOLLARS.toLocaleString("en-CA")}, or leave it blank.`;

export function NumberInput({ field, form, set, hint }: FormProps & { field: NumberField; hint?: ReactNode }) {
  const invalid = parseField(field, form[field]) === undefined;
  const estimate = estimateFor(field, form);
  const note = estimate && `Leave blank to use our estimate, ${isPercent(field) ? `${estimate.value}%` : `$${estimate.value.toLocaleString("en-CA")}`}.`;
  return (
    <Field
      id={field}
      label={`${fieldLabels[field]} (${isPercent(field) ? "%" : "$"})`}
      hint={note || hint ? <>{note} {hint}</> : undefined}
      error={invalid && numberError(isPercent(field))}
    >
      {(describedBy) => (
        <input
          id={field}
          inputMode="decimal"
          autoComplete="off"
          value={form[field]}
          aria-invalid={invalid}
          aria-describedby={describedBy}
          onChange={(event) => set({ [field]: event.target.value })}
        />
      )}
    </Field>
  );
}

export function TextInput(props: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  hint?: string;
  error?: string | false;
  type?: "text" | "date";
  inputMode?: "numeric" | "decimal";
}) {
  return (
    <Field id={props.id} label={props.label} hint={props.hint} error={props.error}>
      {(describedBy) => (
        <input
          id={props.id}
          type={props.type ?? "text"}
          inputMode={props.inputMode}
          autoComplete="off"
          value={props.value}
          aria-invalid={Boolean(props.error)}
          aria-describedby={describedBy}
          onChange={(event) => props.onChange(event.target.value)}
        />
      )}
    </Field>
  );
}

export function Select<T extends string>(props: {
  id: string;
  label: string;
  value: T;
  options: [value: T, name: string][];
  onChange: (value: T) => void;
  hint?: string;
}) {
  return (
    <Field id={props.id} label={props.label} hint={props.hint}>
      {(describedBy) => (
        <select
          id={props.id}
          value={props.value}
          aria-describedby={describedBy}
          onChange={(event) => props.onChange(event.target.value as T)}
        >
          {props.options.map(([value, name]) => (
            <option key={value} value={value}>
              {name}
            </option>
          ))}
        </select>
      )}
    </Field>
  );
}

export function Choice(props: {
  type: "checkbox" | "radio";
  id: string;
  name?: string;
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="choice" htmlFor={props.id}>
      <input
        id={props.id}
        type={props.type}
        name={props.name}
        checked={props.checked}
        onChange={(event) => props.onChange(event.target.checked)}
      />
      {props.label}
    </label>
  );
}

const symbols = {
  go: (
    <>
      <rect x="3" y="3" width="34" height="34" rx="6" />
      <path d="M12 21l6 6 11-13" />
    </>
  ),
  check: (
    <>
      <rect x="8" y="8" width="24" height="24" rx="3" transform="rotate(45 20 20)" />
      <path d="M20 12.5v9.5M20 27.5v.01" />
    </>
  ),
  stop: (
    <>
      <path d="M13.5 3.5h13l10 10v13l-10 10h-13l-10-10v-13z" />
      <path d="M12.5 20h15" />
    </>
  ),
};

export function Symbol({ kind, size = 40 }: { kind: keyof typeof symbols; size?: number }) {
  return (
    <svg className="symbol" viewBox="0 0 40 40" width={size} height={size} aria-hidden="true">
      {symbols[kind]}
    </svg>
  );
}

const signKinds: Record<Assessment["verdict"], keyof typeof symbols> = {
  BID_UP_TO: "go",
  CHECK_FIRST: "check",
  AVOID_AT_THIS_PRICE: "stop",
  AVOID: "stop",
};

export function Sign(props: { verdict: Assessment["verdict"]; title: string; amount?: string; main?: string; note?: string }) {
  const kind = signKinds[props.verdict];
  return (
    <div className={`sign ${kind}`} role="status">
      <div className="sign-head">
        <p className="sign-title">{props.title}</p>
        <Symbol kind={kind} />
      </div>
      {props.amount && <p className="sign-amount">{props.amount}</p>}
      {props.main && <p className="sign-main">{props.main}</p>}
      {props.note && <p>{props.note}</p>}
    </div>
  );
}

export function Caution({ children }: { children: ReactNode }) {
  return (
    <div className="caution">
      <Symbol kind="check" size={28} />
      <div>{children}</div>
    </div>
  );
}

export function Group({ title, detail, amount, children }: { title: string; detail?: string; amount?: string; children: ReactNode }) {
  return (
    <details className="group">
      <summary>
        <span>
          {title}
          {detail && <small>{detail}</small>}
        </span>
        {amount && <b>{amount}</b>}
        <svg className="chevron" viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
          <path d="M5 7.5l5 5 5-5" />
        </svg>
      </summary>
      <div className="group-body">{children}</div>
    </details>
  );
}
