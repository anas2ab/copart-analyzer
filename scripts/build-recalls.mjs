// Turns Transport Canada's monthly recall file into one small JSON file per make.
// Usage: node scripts/build-recalls.mjs [already-downloaded.csv]
import { createReadStream } from "node:fs";
import { mkdir, rm, stat, writeFile } from "node:fs/promises";
import { Readable } from "node:stream";

const SOURCE = "https://opendatatc.tc.canada.ca/vrdb_full_monthly.csv";
const OUT = new URL("../public/recalls/", import.meta.url);
const CATEGORIES = new Set(["Car", "SUV", "Minivan", "Light Truck & Van", "Motorcycle"]);

const file = process.argv[2];
let stream;
let updated;
if (file) {
  stream = createReadStream(file);
  updated = (await stat(file)).mtime;
} else {
  const response = await fetch(SOURCE);
  if (!response.ok) throw new Error(`Recall file answered ${response.status}`);
  stream = Readable.fromWeb(response.body);
  updated = new Date(response.headers.get("last-modified") ?? Date.now());
}

async function* rows(source) {
  let row = [];
  let field = "";
  let quoted = false;
  let pendingQuote = false;
  for await (const chunk of source.setEncoding("utf8")) {
    for (const char of chunk) {
      if (pendingQuote) {
        pendingQuote = false;
        if (char === '"') {
          field += '"';
          continue;
        }
        quoted = false;
      }
      if (quoted) {
        if (char === '"') pendingQuote = true;
        else field += char;
      } else if (char === '"') quoted = true;
      else if (char === ",") {
        row.push(field);
        field = "";
      } else if (char === "\n") {
        row.push(field.replace(/\r$/, ""));
        yield row;
        row = [];
        field = "";
      } else field += char;
    }
  }
  if (field || row.length) yield [...row, field];
}

const makes = new Map();
let columns;
for await (const row of rows(stream)) {
  if (!columns) {
    columns = Object.fromEntries(row.map((name, index) => [name.replace(/^\uFEFF/, ""), index]));
    for (const name of ["RECALL_NUMBER_NUM", "YEAR", "CATEGORY_ETXT", "MAKE_NAME_NM", "MODEL_NAME_NM", "COMMENT_ETXT"]) {
      if (!(name in columns)) throw new Error(`The recall file no longer has a ${name} column`);
    }
    continue;
  }
  const get = (name) => (row[columns[name]] ?? "").trim();
  const year = Number.parseInt(get("YEAR"), 10);
  if (!CATEGORIES.has(get("CATEGORY_ETXT")) || get("NOTIFICATION_TYPE_ETXT") === "Inconsequential" || !year) continue;

  const slug = get("MAKE_NAME_NM").toLowerCase().replace(/[^a-z0-9]+/g, "-");
  if (!makes.has(slug)) makes.set(slug, { recalls: {}, models: {} });
  const make = makes.get(slug);
  const number = get("RECALL_NUMBER_NUM");
  make.recalls[number] = [get("RECALL_DATE_DTE"), get("SYSTEM_TYPE_ETXT"), get("COMMENT_ETXT").replace(/\s+/g, " ")];
  const numbers = ((make.models[get("MODEL_NAME_NM").replace(/\s+/g, " ")] ??= {})[year] ??= []);
  if (!numbers.includes(number)) numbers.push(number);
}
if (makes.size < 50) throw new Error(`Only ${makes.size} makes found, so the old files were kept`);

await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });
for (const [slug, data] of makes) await writeFile(new URL(`${slug}.json`, OUT), JSON.stringify(data));
await writeFile(
  new URL("index.json", OUT),
  JSON.stringify({ source: SOURCE, updated: updated.toISOString().slice(0, 10), makes: [...makes.keys()].sort() }),
);
console.log(`${makes.size} makes written, file dated ${updated.toISOString().slice(0, 10)}`);
