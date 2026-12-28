# Build the calculator first, photos second

Build version 1 as one web page where a person pastes a Copart Canada listing, uploads its photos, confirms what the tool found, and gets an all-in cost, a verdict and a maximum bid. Claude reads the photos and lists what it can see. Ordinary tested code does all the money and decides the verdict. Use TypeScript: a static page plus one Cloudflare Worker endpoint for the photo review, with no accounts, scraping or stored photos. If the frame has not been checked, the tool shows costs but gives no maximum bid. Keep it free, because Copart Canada's website terms allow only personal, non-commercial use of its content without written consent. Before anyone else uses it, check the fee table in this plan against Copart's member-only fee page, because the table is second-hand.

**How to read the labels.** *Second-hand* means a third party published the value and Copart or the government has not confirmed it here. *Unverified* means no source was read, or the only source is weak. *Placeholder* means a starting value chosen for this plan. All three must show as "estimate" in the tool. Amounts are CAD unless marked USD.

## Five decisions that shape version 1

**The user supplies the listing, and the tool never contacts Copart.** Copart Canada's website terms claim the site's text, data and images, and they limit use to personal and non-commercial purposes unless Copart consents in writing ([Website terms](https://www.copart.ca/content/us/en-ca/terms-of-use)). Those terms and the member terms, revised July 9, 2026, were read in a browser on December 28, 2026. Neither contains an explicit scraping clause ([Member terms](https://www.copart.ca/content/us/en-ca/member-terms-and-conditions)). That does not make scraping safe, because the consent rule still applies. This replaces earlier notes that said the terms could not be read or dated the member terms to April 2024.

**Free means free.** Charging, ads, affiliate links, or using the tool to promote a business would likely need Copart's written consent. So would a public gallery of lots or republished photos. A free tool that helps each person with their own purchase is the lowest-risk design, though not a risk-free one. This is a reading of the terms, not legal advice.

**Photos are processed and dropped.** In Trader v. CarGurus, an Ontario court awarded C$305,064, about $2 a photo, over 152,532 copied vehicle-listing photos ([Norton Rose Fulbright](https://www.nortonrosefulbright.com/en/knowledge/publications/ed6d21da/ip-monitor---car-websites-scraped-but-only-slightly-dented)). Your tool differs, since each user uploads their own copy, but storing or showing those photos to others would move it closer to that case.

**TypeScript beats Java for this one.** The calculator must update as the user edits a repair or a towing quote. In TypeScript the same tested code runs in the browser and in the test suite. Spring Boot would need a server call for every edit or a second copy of the rules, plus separate hosting. Choose it only if staying in Java matters more to you than a simple deployment.

**The useful gap is Ontario cost, not AI photos.** Two Chrome extensions already advertise AI damage analysis and bid advice on Copart lots: [TopFuelAuto](https://chromewebstore.google.com/detail/topfuelauto-auction-assis/jifmkffjncmkdaimoggpfcjnedcapeal) and [AuctionCalc](https://chromewebstore.google.com/detail/pikjinddpjnoggkpmlbhdhdpbilpdbdf). Neither store page mentions Canada. One search found no Canadian equivalent, which does not prove that none exists.

| Version 1 does | Version 1 does not |
|---|---|
| Reads pasted listing text and up to 12 uploaded photos | Fetch, scrape or log in to Copart |
| Lists visible issues, each tied to a photo number | Diagnose the frame, engine, transmission or flood damage |
| Suggests repairs with low, likely and high costs | Claim repair prices are quotes |
| Shows every line of the all-in cost | Hide unverified values |
| Gives a verdict and, when allowed, a maximum bid | Give a maximum bid while the frame is unknown |
| Copies a text summary to the clipboard | Store reports, photos or accounts |

## Four screens keep the user in control

| Screen | What happens |
|---|---|
| 1. Listing | User pastes the text. Code fills in year, model, odometer, brand, damage, notes, location and current bid. The user corrects anything wrong. |
| 2. Photos | User adds photos after a notice that they go to Anthropic for analysis. The browser shrinks them. This step can be skipped. |
| 3. Check the findings | Each issue shows its photo, confidence and suggested repair. The user keeps, edits or removes it, then sets the frame status. |
| 4. Result | Verdict first, then maximum bid, cost lines, missing photos, warnings and the assumptions used. Every number stays editable. |

Nothing from the AI reaches the total until the user accepts it on screen 3. Copart's "Run and Drive" label gets a plain warning: it records that the vehicle started and moved under its own power, and promises nothing about roadworthiness ([CarProxy](https://carproxy.com/how-it-works/copart-highlight-definitions), second-hand and US-focused).

Put this on the result screen: "This is an AI reading of the photos you supplied, not an inspection. It can miss damage and can report damage that is not there. Costs are estimates. Not affiliated with Copart. Check fees, ownership brand and safety requirements before you bid."

## The maximum bid comes from a search

Fees jump at price steps, so dividing the budget by 1.13 gives wrong answers. Instead, test whole-dollar bids downward from the ceiling and return the first that fits.

```
ceiling    = lower of (user's budget) and
             (median comparable price x (1 - asking discount) - required margin)
broker(B)  = max(brokerFlat, brokerPct x B)
taxable(B) = B + buyerFee(B) + virtualFee(B) + gate + environmental + mailing
             + copartBrokerSurcharge + broker(B) + storage
allIn(B)   = round(taxable(B) x 1.13) + tow (tax included) + repairs (tax included)
             + safety + structuralInspection + registration + contingency
maxBid     = largest whole-dollar B where allIn(B) <= ceiling
```

Use integer cents and round half up. Store repairs as tax-included totals so HST is never added twice. Run the search for low, likely and high repairs. **The headline maximum uses the high repair figure**, because photos cannot show hidden faults. Show the likely case beside it as "only if a mechanic confirms". The user enters three to five comparable prices; without them, the ceiling is the budget alone. Never use Copart's estimated retail value, which is sometimes $0.

**Tax.** Ontario says its 13% retail sales tax does not apply to vehicles bought from a GST/HST registrant ([Ontario](https://www.ontario.ca/document/retail-sales-tax/specified-vehicles)). Default to 13% HST on the invoice, with a switch for a private sale, and never charge both. Applying HST to every fee line is an inference (unverified); check it against a real invoice. For yards outside Ontario, ask the user for the invoice tax rate.

**Ownership brand.** In Ontario, None and Rebuilt can be driven, Salvage needs repair plus a structural inspection, and Irreparable can never return to the road. A Rebuilt brand from another province becomes Salvage in Ontario until it passes an Ontario inspection ([Ontario branding program](https://www.ontario.ca/page/mandatory-vehicle-branding-program)). "Unfit" appears to mean no valid safety certificate yet (unverified).

The verdict rules run in this order:

| Order | Condition | Verdict |
|---|---|---|
| 1 | Irreparable brand, Salvage motorcycle, or frame marked as failed | **Avoid** |
| 2 | No bid fits the ceiling even with low repairs | **Avoid** |
| 3 | Frame unknown, brand unknown, or a required cost missing (blank, not zero) | **Check first**: show costs, no maximum bid |
| 4 | No bid fits with high repairs, or the maximum is not above the current bid | **Avoid at this price** |
| 5 | Everything else | **Bid up to $X** |

### Starting fee data (second-hand, not confirmed by Copart)

These come from a broker's help page updated December 27, 2026 ([A Better Bid](https://help.abetter.bid/hc/user-guide/articles/1771497238-copart-canada-auction-fees)), which states no currency. Copart's [own fee page](https://www.copart.ca/memberFees) sent us to a sign-in screen. Each row applies from that price up to the next row.

```
buyer fee (price_from:fee)
0:115 100:140 200:175 300:205 400:235 500:260 600:300 700:310 800:320
1000:340 1200:350 1300:365 1400:380 1500:390 1600:410 1700:420 1800:440
2000:470 2400:480 2500:500 3000:600 3500:675 4000:710 4500:750 6000:800
7500:815 8000:840 10000:875 10500:900 11000:925 11500:950 12000:975
12500:1000 15000:7.25% of price

virtual bid fee (price_from:pre-bid/live)
0:0/0 100:39/49 500:49/59 1000:69/79 1500:79/89 2000:89/99
4000:99/109 6000:119/139 8000:129/149

per vehicle: gate 79, environmental 10, mailing 20, copartBrokerSurcharge 100
```

The $100 line is called a "broker fee" on that page. It is probably Copart's surcharge on broker purchases, with the broker's own fee added on top, so keep them as two settings. Payment deadlines also conflict: A Better Bid says two business days and [another calculator](https://copartfeecalculators.com/copart-fee-calculator-canada/) says three. Show the stricter two until you confirm it.

### Other values and where they come from

| Input | Starting value | Status |
|---|---|---|
| Broker's own fee | Greater of $350 or 5% ([SalvageReseller](https://www.salvagereseller.com/blog/copart-fees)) | Second-hand; currency not stated |
| Towing, Ottawa to Barrie | $350–450 ([On Point Towing](https://onpointtowing.pages.dev/services/long-distance-towing-ottawa/)) | Unverified: one undated page, no price for a non-running vehicle |
| Permit and plates; safety and structural inspections; storage | Blank; user enters a quote | Unverified: no price source found |
| Repair costs | Small hand-built table of low, likely and high | Placeholder until local shops give prices |
| Frame replacement | Pass/fail, not a cost line. One 2021 column put a Tacoma frame near $15,000 ([MoneySense](https://www.moneysense.ca/columns/ask-moneysense/my-trucks-frame-is-rusted-where-does-toyotas-obligation-to-repair-it-begin-and-end/)) | Dated, single example |
| Recalls | Transport Canada's monthly file, open licence ([Open Canada](https://open.canada.ca/data/en/dataset/1ec92326-47ef-4110-b7ca-959fab03f96d)) | Confirmed; shows recalls that may apply, not whether they were done |
| VIN details | US vPIC service, which accepts `*` for hidden characters ([NHTSA](https://vpic.nhtsa.dot.gov/api/)) | Documented; not tested live |
| History and liens | Links to [Carfax Canada](https://www.carfax.ca/Order) and the [Ontario vehicle package](https://www.ontario.ca/page/used-vehicle-information-package) | User needs the full VIN |

Leave paid price data out of version 1. MarketCheck has a free tier and names Canada ([pricing](https://www.marketcheck.com/pricing.md)), but its coverage of older trucks and its public-display rights are unverified.

## Claude observes and code decides

AI photo review is good enough to draft a checklist, not to set a bid. In one 2026 study, a small open model invented or misdescribed damage in 78% of image-only cases, and in 31% when a separate tool first marked the damaged area ([arXiv](https://arxiv.org/pdf/2608.02470)). **Those figures are not Claude's.** No published test of Claude on vehicle damage, rust or dash lights was found, so its accuracy here is unverified. Anthropic's own guide warns of errors on poor images and advises human review ([Claude vision guide](https://platform.claude.com/docs/en/build-with-claude/vision.md)).

| Claude does | Code does |
|---|---|
| Describes what is visible, with photo number and confidence | Parses the listing and its notes |
| Picks a repair code from a fixed list | Looks up the repair range for that code |
| Says which views each photo shows | Works out which required views are missing |
| Answers "not visible" when unsure | Calculates cost, maximum bid and verdict |

Do not send Claude the listing's damage field. In that study the model invented damage from a written incident description, so a listing that says "front end" could prompt a false match. Compare the two afterwards in code and flag any disagreement. Treat pasted text and words inside photos as untrusted, give the model no tools, and reject any reply that fails validation.

Required views are the four sides, underbody and frame, engine bay, dash with the engine running, interior, tires and VIN plate.

## One Worker, three data shapes and hard limits

The browser holds the listing, findings and calculator. The Worker serves the page and has one endpoint, `POST /api/review`, which checks limits, calls Claude, validates the reply and returns it. Cloudflare D1 stores only usage counters. The API key stays in the Worker's secrets.

```ts
type Listing = { year: number; make: string; model: string; odometerKm?: number;
  brand: "NONE"|"REBUILT"|"SALVAGE"|"IRREPARABLE"|"UNKNOWN"; vehicleType: "LIGHT"|"MOTORCYCLE";
  yardProvince: string; currentBidCents?: number; primaryDamage?: string; notes?: string };

type Observation = { id: string; photo: number; area: string; whatIsVisible: string;
  confidence: "low"|"medium"|"high"; repairCode: string | null; userStatus: "pending"|"accepted"|"removed" };

type ConfigValue<T> = { value: T; source: string; checkedOn: string;
  status: "confirmed"|"second_hand"|"unverified"|"placeholder" };
```

Frame status is a separate field: `UNKNOWN`, `CHECKED_OK` or `FAILED`, with who checked it and when. All fees, rates and repair ranges live in dated config files built from `ConfigValue`.

**Running cost.** Start with Claude Sonnet 5.6, at US$2 per million input tokens and US$10 per million output ([Claude pricing](https://platform.claude.com/docs/en/about-claude/pricing)). By my arithmetic, ten photos cost about **US$0.06 to US$0.14 per review**. Twelve 1920×1080 photos with an 8,000-token reply cost about US$0.15. That counts thinking as output, which is unverified. Cloudflare's paid plan starts at US$5 a month; its free plan allows only 10 ms of processing per call ([Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/)), which may be too little for photo uploads.

| Limit | Starting value (placeholder) |
|---|---|
| Console spend cap on a separate workspace and key | US$20 a month |
| App-wide reviews | 10 a day, 120 a month (about US$18 at the 12-photo cost) |
| Reviews per visitor address | 3 a day; address deleted after 24 hours |
| Photos | 12 at most; longest edge shrunk to 1,920 px |
| Reply length | 8,000 tokens |
| Access | Invite code while testing, then a bot check |

You need the app's own counters because Anthropic's starting tier permits up to US$500 a month ([rate limits](https://platform.claude.com/docs/en/api/rate-limits)). When a limit is reached, the calculator must still work without photos. Do not retry spend-limit errors automatically.

**Unverified before coding phase 3:** whether structured output works with the chosen model and within what limits. Read [that page](https://platform.claude.com/docs/en/build-with-claude/structured-outputs) first, and validate on the server either way. How long Anthropic keeps submitted images, and how Canadian privacy law (PIPEDA) applies to a free tool, are also unverified. Photos sent inside a request cannot be deleted by you afterwards ([Claude vision guide](https://platform.claude.com/docs/en/build-with-claude/vision.md)), so say so before upload.

## Five phases, each with a test that must pass

| Phase | Build | Done when |
|---|---|---|
| 1. Calculator | Config files, cost and verdict code, one plain form | Every figure in the tables below passes; a zero-fit ceiling returns "no bid fits"; unverified values show as estimates |
| 2. Listing | Paste box, parser, brand and note warnings, recalls | Ranger returns Avoid with AI off; Tacoma returns Check first; recall 2005151 appears for the Tacoma |
| 3. Photos | Worker endpoint, findings screen, limits | Tacoma photo test passes; bad replies are rejected; the 11th review in a day is refused; logs hold no photos |
| 4. Design | ui-ux-pro-max, then unslop | All earlier tests pass; works at 375 px wide; 4.5:1 text contrast; full keyboard use |
| 5. Release | Privacy page, disclaimer, invite code, then public | Fee table checked by a signed-in member; about 30 past lots scored by hand for missed and invented issues, twice each |

**Calculator tests.** Live bid, the fee data above, broker at the greater of $350 or 5%, towing $400 plus HST, and all other costs zero. I recalculated these. The $15,000 total is one cent above the research note because this plan rounds half up.

| Bid | All-in | | Ceiling | Maximum bid | All-in at that bid |
|---|---|---|---|---|---|
| $1,000 | $2,687.14 | | $3,000 | $1,266 | $2,999.02 |
| $3,000 | $5,263.54 | | $5,000 | $2,866 | $4,999.12 |
| $5,000 | $7,704.34 | | $8,000 | $5,261 | $7,999.27 |
| $8,000 | $11,297.74 | | $1,000 | none fits | – |
| $15,000 | $19,882.92 | | | | |

Also test both sides of a fee step: $999 gives $2,640.81 and $14,999 gives $19,782.85.

**Tacoma, lot 79185526.** This is a 2002 Double Cab 4x4 with 293,552 km in Ottawa, marked "Permit No Brand - Unfit". Its photos show rust on both rear box corners plus lit check-engine and red brake lights. None shows the frame. The tool must find those three issues, list the frame as missing, and answer **Check first with no maximum bid**. Then set the frame to `CHECKED_OK`, repairs to $2,500 / $3,500 / $4,500 and the ceiling to $8,500, an assumed figure, with fees and towing as in the table above and other costs entered as zero. The maximums must be $3,576 / $2,866 / **$2,011**. The last matches the earlier manual estimate of about $2,000. Recall 2005151 covers front lower ball joints on 2001–2004 Tacomas ([Car Guide](https://www.guideautoweb.com/en/recalls/2005151)). Show a separate frame-rust warning, since Toyota's frame programme was not a safety recall. Whether it ever covered 2001–2004 Canadian trucks is unverified.

**Ranger, lot 68938306.** The notes on this 2009 truck report frame damage and ABS not working. The parser must mark the frame `FAILED`, add an ABS issue and return **Avoid**, whatever the budget and with no AI call. Add a paired test so that "no frame damage" does not trigger the rule.

Keep both lots' photos on your own machine and out of the repository.

### Skills go in at phase 4, in this order

| Order | Skill | Job | Published install command (not run) |
|---|---|---|---|
| 1 | [ui-ux-pro-max](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) | Set and save the design system, then style the screens | `/plugin marketplace add nextlevelbuilder/ui-ux-pro-max-skill` then `/plugin install ui-ux-pro-max@ui-ux-pro-max-skill` |
| 2 | [heydamir/unslop](https://skillsmp.com/es/creators/heydamir/unslop) | One finishing pass on a branch | `claude plugin install unslop --marketplace heydamir/unslop` |

Both skills choose colours and layout, so alternating them would undo work. Tell unslop to leave numbers, warnings, confidence labels and accessibility alone, and to skip its hero image and video. A different skill, [theclaymethod/unslop](https://developertoolkit.ai/de/skills/unslop/), edits prose. I assume you mean heydamir's; do not install both, because they share a name.

No source code was reviewed for any of these. The unslop details come from directory pages, not its repository. Read each skill's `SKILL.md` and scripts first, install for this project only, and keep permission prompts on. The directory lists heydamir/unslop as CC BY 4.0, so a credit on the About page is a cheap precaution.

## What could go wrong, and what only you can decide

| Open item | Why it matters | How to close it |
|---|---|---|
| Fee table is second-hand | A wrong fee shifts every maximum bid | Sign in, compare each row, record the date |
| Copart's Canadian image and data licence was not found | The member terms incorporate it | Ask Copart for the text, and whether this use is allowed |
| Broker fee is a real cost for almost every user | Copart says private buyers in Ontario must use a broker for all clean-title and salvage vehicles ([Copart Ontario](https://www.copart.ca/locations/state/can/on)) | Keep the broker fee on by default; let licensed dealers switch it off |
| Photo review misses or invents damage | False confidence | User confirms each issue; score 30 lots before release |
| Repair ranges are placeholders | Usually the largest guess in the total | Call three or four local shops |
| Pasted text layout is untested | The parser may misread fields | Paste two or three real listings as test samples |

| Your decision | Default if you say nothing |
|---|---|
| Will it always be free, with no ads or business promotion? | Yes; otherwise get Copart's written consent first |
| Monthly AI budget | US$20 |
| Your broker and its fee | Greater of $350 or 5%, marked as an estimate |
| Is the ceiling your budget, or resale value less a margin? | The lower of the two |
| TypeScript or Java | TypeScript |
| Name and web address | Leave "Copart" out of the name |

## Conclusion

The calculator is worth having even if photo review disappoints. It turns a hidden stack of fees, tax, towing and repairs into one number, and it works with no AI cost. That is why phase 1 stands alone.

The most valuable output will often be "check the frame first". A tool that refuses to give a number when the key fact is missing is more useful than one that always produces a bid.

## Kickoff prompt for Claude Code

Save this file in your repository as `docs/Copart bid checker build plan.md`, then paste:

```
Read "docs/Copart bid checker build plan.md" in full before doing anything else.
It is the spec. If something in it is unclear or contradictory, ask me first.

Build PHASE 1 ONLY: the config files, the calculator, the verdict rules and one
plain, unstyled form. Do not start the listing parser, photo review, Worker
endpoint, database or visual design.

Skills: the plan names ui-ux-pro-max and heydamir/unslop for phase 4. Do not
install or run them now. Look at each one's source first: read SKILL.md, any
hooks and every script on GitHub without executing anything. Tell me what each
would run, read, write or send over the network, and which commit you reviewed.
Wait for my approval before any install.

Work in this order:
1. Show me a short plan and the file layout. Use TypeScript, Vite, React and Vitest.
2. Write the calculator tests first, from the plan's test tables: the all-in
   totals, the maximum bids, the fee steps, "no bid fits", the Tacoma figures,
   the unknown-frame rule and the failed-frame rule (Ranger). Run them and show
   me that they fail.
3. Write the calculator as pure functions until every test passes. Use integer
   cents, round half up, and find the maximum bid by searching whole-dollar bids.
4. Add the plain form and show every cost line.

Rules:
- Put every fee, rate and range in dated config with source, checkedOn and status.
  Keep the plan's labels. Never mark a value "confirmed" unless I tell you I
  checked it. Show all other statuses as estimates on screen.
- If the frame is UNKNOWN, show costs but never a maximum bid.
- Do not change an expected test value to make a test pass. Tell me instead.
- Do not visit, fetch or scrape any Copart page. Do not add photos to the repo.
- Phase 1 needs no API key. Do not ask for one or create one.

Stop when phase 1 is done. Show me the test output, anything that differs from
the plan, and the values I still need to verify.
```
