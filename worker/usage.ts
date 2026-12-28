import { reviewsPerDay, reviewsPerMonth, reviewsPerVisitorPerDay } from "./limits";

const DAY = 24 * 60 * 60 * 1000;
const monthStart = (now: number) => Date.UTC(new Date(now).getUTCFullYear(), new Date(now).getUTCMonth(), 1);

/** Counts a review before it runs. One statement, so requests that arrive together cannot pass the limit. */
export async function reserve(db: D1Database, address: string, now: number): Promise<{ id: number } | { until: "day" | "month" }> {
  const row = await db
    .prepare(
      `INSERT INTO reviews (at, address)
       SELECT ?1, ?2
       WHERE (SELECT count(*) FROM reviews WHERE at > ?3) < ?5
         AND (SELECT count(*) FROM reviews WHERE at >= ?4) < ?6
         AND (SELECT count(*) FROM reviews WHERE at > ?3 AND address = ?2) < ?7
       RETURNING id`,
    )
    .bind(now, address, now - DAY, monthStart(now), reviewsPerDay.value, reviewsPerMonth.value, reviewsPerVisitorPerDay.value)
    .first<{ id: number }>();
  if (row) return row;
  const used = await db.prepare("SELECT count(*) AS used FROM reviews WHERE at >= ?1").bind(monthStart(now)).first<number>("used");
  return { until: (used ?? 0) >= reviewsPerMonth.value ? "month" : "day" };
}

/** Gives a review back when Claude refused the request, because nothing was reviewed. */
export async function release(db: D1Database, id: number): Promise<void> {
  await db.prepare("DELETE FROM reviews WHERE id = ?1").bind(id).run();
}

/** Clears addresses after 24 hours and drops counters that no limit needs any more. */
export async function forget(db: D1Database, now: number): Promise<void> {
  await db.batch([
    db.prepare("UPDATE reviews SET address = NULL WHERE address IS NOT NULL AND at <= ?1").bind(now - DAY),
    db.prepare("DELETE FROM reviews WHERE at < ?1").bind(now - 62 * DAY),
  ]);
}

/** One home usually holds a whole IPv6 /64, so count that as one visitor. */
export function visitor(address: string | null): string {
  if (!address) return "unknown";
  if (!address.includes(":")) return address;
  const [head = "", tail] = address.split("::");
  const start = head.split(":").filter(Boolean);
  const end = tail?.split(":").filter(Boolean) ?? [];
  const zeros = tail === undefined ? 0 : Math.max(0, 8 - start.length - end.length);
  return [...start, ...Array<string>(zeros).fill("0"), ...end]
    .slice(0, 4)
    .map((part) => parseInt(part, 16).toString(16))
    .join(":");
}
