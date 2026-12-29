# Design system: Road sign

The verdict is an Ontario highway sign. Everything around it stays plain, so the answer is seen first.
Chosen by the project owner on 2026-12-28. Values live in `tokens.css`; use the tokens, not raw values.

A file at `design-system/pages/<screen>.md`, if one exists, overrides this file for that screen.

## Who it is for

Ordinary car shoppers in Ontario, mostly on a phone. Calm, trustworthy and easy to scan.

## The signs

| Verdict | Colour | Symbol | Says |
|---|---|---|---|
| Bid up to $X | `--sign-go` | Square with a check mark | The amount at `--text-bid`, then "Estimate. Allows for high repairs." |
| Check first | `--sign-check` | Diamond with "!" | What is missing. If only the frame check is, "If a mechanic says the frame is sound: up to $X" |
| Avoid at this price | `--sign-stop` | Octagon with a bar | Why the price is too high |
| Avoid | `--sign-stop` | Octagon with a bar | Why the vehicle is ruled out |

- One sign, directly under the vehicle's name.
- A 4px band of the sign colour, then a 3px line of the ink colour, inside a 16px radius.
- The symbol is 40px, top right. No text runs under or beside it closer than 12px.
- Colour never carries the verdict alone. The words and the symbol always appear.
- "Avoid" never shows a maximum bid. "Check first" shows one only with the sound-frame condition in the same sentence.
- Sign colours are for verdicts only. They are not used for buttons, tags or decoration.

## Type

Overpass, weights 400, 600, 700 and 800. The app serves its own copy, so no visitor contacts Google.

| Token | Weight | Use |
|---|---|---|
| `--text-bid` | 800 | The maximum bid. Line height 1 |
| `--text-verdict` | 700 | Verdict words |
| `--text-total` | 800 | All-in total |
| `--text-title` | 700 | Screen title, vehicle name |
| `--text-group` | 700 | Section headings |
| `--text-body` | 400 | Everything else. Line height 1.5 |
| `--text-small` | 400 | Sources, hints and estimate labels only |

Sentence case. Money uses tabular figures and lines up on the right. Text blocks stay under 68 characters wide.

## Costs

1. The total comes first, with the bid it is based on and which repair figure it uses. The totals with likely and low
   repairs follow. The bid can be changed right above them.
2. The winning bid follows as its own row.
3. Repairs are one row here. Every other cost sits in a group: auction and broker fees, invoice tax, towing and road costs.
4. One tap opens a group and shows all of its lines. Groups start closed.
5. The rows always add up to the total.
6. A blank cost says "Missing". It never shows as $0.00, and the total then says "Total so far".
7. Every line shows its label under its name: "Estimate, second-hand source", "Estimate, unverified",
   "Estimate, placeholder" or "You entered this". These labels are never hidden or shortened.

## Repairs

1. The section starts with the total repair cost, then the low to high range and its estimate label.
2. Every repair is visible without a tap, with the reason it is there. Likely repairs come before possible ones.
3. A likely repair shows its usual price and its range. A possible one counts only in the high total, at its usual price.
4. Damage that is unknown or not listed says "Missing", and the total then says "Repairs so far".

## Controls

- **Main button:** `--action` fill. One per screen.
- **Other buttons:** white with a 2px `--action` border.
- **Fields:** label above, 2px `--field-border`, hint below. Never use a placeholder as a label.
- **Cost groups:** the whole row is the tap target, with a chevron on the right.
- All controls are at least 48px tall with at least 8px between them.
- **Focus:** a 3px `--action` outline, 2px away from the control.
- **Icons:** drawn as SVG with rounded strokes: 2px for the chevron, 3.5px for the verdict and caution symbols. No emoji.
- **Pressed:** `--surface` behind outlined buttons, `--action-press` behind main buttons. Nothing moves.

## States

| State | How it looks |
|---|---|
| Empty | One sentence on what to do, then the main button |
| Field error | `--error` border and a sentence under the field saying how to fix it |
| Screen error | What failed, what still works, and a retry button |
| Caution note | `--caution-surface` with the diamond symbol. For "Run and Drive", frame rust and similar warnings |

None of these uses a verdict sign.

## Layout and movement

- Phone: one column, 16px side padding, nothing scrolls sideways at 375px.
- One screen. The listing and budget come first, then the sign, then costs.
- From 900px: the sign stays on the left while costs scroll on the right. Content is at most 1080px wide.
- Space inside a group is smaller than space between groups. Use the `--space-*` steps.
- Movement is limited to the chevron and colour changes at `--quick`. None under `prefers-reduced-motion`.
- No shadows, gradients, hero images or video.

## Limits

Text contrast is at least 4.5:1. Field borders and button edges are at least 3:1.
