export type RecallFile = {
  recalls: Record<string, [date: string, system: string, text: string]>;
  models: Record<string, Record<string, string[]>>;
};
export type Recall = { number: string; date: string; system: string; text: string };
export type RecallResult = { status: "found"; recalls: Recall[]; updated: string } | { status: "unknown_make"; updated: string };

const squash = (text: string) => text.toUpperCase().replace(/[^A-Z0-9]/g, "");

/** Matches "TACOMA DOUBLE CAB" to TACOMA and "F150 SUPERCREW" to F-150, but never part of a word. */
export function matchRecalls(file: RecallFile, model: string, year: string): Recall[] {
  const words = model.split(/\s+/).map(squash).filter(Boolean);
  const names = new Set(words.map((_, index) => words.slice(0, index + 1).join("")));
  const numbers = Object.entries(file.models)
    .filter(([name]) => names.has(squash(name)))
    .flatMap(([, years]) => years[year] ?? []);
  return [...new Set(numbers)]
    .map((number) => {
      const [date, system, text] = file.recalls[number]!;
      return { number, date, system, text };
    })
    .sort((a, b) => b.date.localeCompare(a.date));
}

/** Reads this site's own copy of the recall file, one make at a time. */
export async function findRecalls(make: string, model: string, year: string, signal: AbortSignal): Promise<RecallResult> {
  const read = async (name: string) => {
    const response = await fetch(`/recalls/${name}.json`, { signal });
    if (!response.ok) throw new Error(`Recall data answered ${response.status}`);
    return response.json();
  };
  const index: { updated: string; makes: string[] } = await read("index");
  const slug = make.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  if (!index.makes.includes(slug)) return { status: "unknown_make", updated: index.updated };
  return { status: "found", recalls: matchRecalls(await read(slug), model, year), updated: index.updated };
}
