import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, test, vi } from "vitest";
import { getPlatformProxy } from "wrangler";
import { maxPhotoBytes, maxPhotos } from "../src/config";
import worker from "./index";
import table from "./migrations/0001_reviews.sql?raw";
import { type Env, review } from "./review";
import { forget, visitor } from "./usage";

const NOW = Date.UTC(2026, 11, 28, 12);
const DAY = 24 * 60 * 60 * 1000;
let db: D1Database;
let stop: () => Promise<void>;

beforeAll(async () => {
  // A real local D1 in memory. Only DB is used, so nobody's secrets reach the tests.
  const proxy = await getPlatformProxy<Env>({ persist: false });
  db = proxy.env.DB;
  stop = proxy.dispose;
  for (const statement of table.replace(/--.*$/gm, "").split(";")) if (statement.trim()) await db.prepare(statement).run();
});
afterAll(() => stop());

const good = {
  photos: [
    { photo: 1, views: ["rear", "left"] },
    { photo: 2, views: ["dash", "rear"] },
  ],
  observations: [
    { photo: 1, area: "rear", whatIsVisible: "Rust on the left rear box corner", confidence: "high", repairCode: "RUST_PATCH" },
    { photo: 2, area: "dash", whatIsVisible: "Red brake light is lit", confidence: "medium", repairCode: null },
  ],
};
const claudeSays = (reply: unknown, stop_reason = "end_turn") =>
  Response.json({
    id: "msg_test",
    type: "message",
    role: "assistant",
    model: "claude-sonnet-5-6",
    content: [{ type: "text", text: typeof reply === "string" ? reply : JSON.stringify(reply) }],
    stop_reason,
    stop_sequence: null,
    usage: { input_tokens: 100, output_tokens: 50 },
  });
const claudeRefuses = (status: number, type: string, error_code?: string) =>
  Response.json({ type: "error", error: { type, message: "SECRET-DETAIL", details: error_code ? { error_code } : undefined } }, { status });

const claude = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
const logged = vi.fn();
beforeEach(async () => {
  await db.prepare("DELETE FROM reviews").run();
  claude.mockReset().mockImplementation(async () => claudeSays(good));
  logged.mockReset();
  vi.stubGlobal("fetch", claude);
  vi.spyOn(console, "log").mockImplementation(logged);
  vi.spyOn(console, "error").mockImplementation(logged);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const jpeg = (size = 40_000) => {
  const bytes = new Uint8Array(size).fill(7);
  bytes.set([0xff, 0xd8, 0xff]);
  return new Blob([bytes], { type: "image/jpeg" });
};
type Options = { photos?: Blob[]; code?: string; address?: string; now?: number; env?: Partial<Env>; length?: string | null };
async function send({ photos = [jpeg(), jpeg()], code = "test-code", address = "1.2.3.4", now = NOW, env, length }: Options = {}) {
  const form = new FormData();
  for (const photo of photos) form.append("photo", photo, "photo.jpg");
  const packed = new Response(form);
  const body = await packed.arrayBuffer();
  const headers = new Headers({
    "Content-Type": packed.headers.get("Content-Type")!,
    "X-Invite-Code": encodeURIComponent(code),
    "CF-Connecting-IP": address,
  });
  if (length !== null) headers.set("Content-Length", length ?? String(body.byteLength));
  const request = new Request("https://example.test/api/review", { method: "POST", headers, body });
  const response = await review(request, { DB: db, ANTHROPIC_API_KEY: "fake-key", INVITE_CODE: "test-code", ...env }, now);
  return { http: response.status, reply: await response.json<Record<string, unknown>>() };
}
const used = () => db.prepare("SELECT count(*) AS n FROM reviews").first<number>("n");

describe("a good review", () => {
  it("returns the observations and the views, without repeats", async () => {
    const { http, reply } = await send();
    expect(http).toBe(200);
    expect(reply).toEqual({ status: "ok", observations: good.observations, views: ["rear", "left", "dash"] });
    expect(await used()).toBe(1);
  });

  it("accepts a vehicle with no visible problems", async () => {
    claude.mockResolvedValue(claudeSays({ photos: [], observations: [] }));
    expect((await send()).reply).toEqual({ status: "ok", observations: [], views: [] });
  });

  it("sends numbered photos only, with no tools, prices or listing", async () => {
    await send();
    const body = JSON.parse(String(claude.mock.calls[0]![1].body));
    expect(body.model).toBe("claude-sonnet-5-6");
    expect(body.max_tokens).toBe(8000);
    expect(body.tools).toBeUndefined();
    expect(body.output_config.format.type).toBe("json_schema");
    expect(body.messages[0].content.map((part: { type: string; text?: string }) => part.text ?? part.type)).toEqual([
      "Photo 1:",
      "image",
      "Photo 2:",
      "image",
      "Describe these 2 photos.",
    ]);
    const sent = atob(body.messages[0].content[1].source.data);
    expect([sent.length, sent.charCodeAt(0), sent.charCodeAt(39_999)]).toEqual([40_000, 0xff, 7]);
    expect(body.system).toContain("RUST_PATCH");
    expect(body.system).not.toMatch(/\d{3}/);
  });
});

describe("replies that break the rules", () => {
  const change = (update: object) => ({ ...good, observations: [{ ...good.observations[0], ...update }] });
  test.each<[string, unknown]>([
    ["text that is not JSON", "The truck looks fine"],
    ["JSON that is cut short", '{"photos": ['],
    ["a missing list", { photos: [] }],
    ["a photo that was not sent", change({ photo: 3 })],
    ["photo zero", change({ photo: 0 })],
    ["a view of a photo that was not sent", { ...good, photos: [{ photo: 9, views: ["front"] }] }],
    ["an invented repair code", change({ repairCode: "NEW_ENGINE" })],
    ["an invented area", change({ area: "gearbox" })],
    ["an invented confidence", change({ confidence: "certain" })],
    ["an empty description", change({ whatIsVisible: "  " })],
    ["a very long description", change({ whatIsVisible: "x".repeat(201) })],
    ["a price", change({ whatIsVisible: "Rust, about $500 to fix" })],
    ["too many observations", { ...good, observations: Array(41).fill(good.observations[0]) }],
  ])("rejects %s", async (_, reply) => {
    claude.mockResolvedValue(claudeSays(reply));
    expect(await send()).toEqual({ http: 502, reply: { status: "error" } });
    expect(await used()).toBe(1); // It was charged, so it still counts.
  });

  test.each(["max_tokens", "refusal", "schema_enforcement_failed"])("rejects a reply that stopped with %s", async (reason) => {
    claude.mockResolvedValue(claudeSays(good, reason));
    expect((await send()).reply).toEqual({ status: "error" });
  });
});

describe("limits", () => {
  it("refuses the 11th review in a day, then allows one the next day", async () => {
    for (let visit = 1; visit <= 10; visit++) expect((await send({ address: `10.0.0.${visit}` })).http).toBe(200);
    expect(await send({ address: "10.0.0.11" })).toEqual({ http: 429, reply: { status: "limit", until: "day" } });
    expect(claude).toHaveBeenCalledTimes(10);
    expect((await send({ address: "10.0.0.11", now: NOW + DAY + 1 })).http).toBe(200);
  });

  it("refuses a visitor's 4th review in a day, but not other visitors", async () => {
    for (let visit = 1; visit <= 3; visit++) expect((await send()).http).toBe(200);
    expect((await send()).reply).toEqual({ status: "limit", until: "day" });
    expect((await send({ address: "5.6.7.8" })).http).toBe(200);
  });

  it("refuses the 121st review in a calendar month", async () => {
    const add = db.prepare("INSERT INTO reviews (at) VALUES (?1)");
    await db.batch(Array.from({ length: 120 }, (_, index) => add.bind(Date.UTC(2026, 11, 1) + index)));
    expect((await send()).reply).toEqual({ status: "limit", until: "month" });
    expect((await send({ now: Date.UTC(2027, 0, 1) })).http).toBe(200);
  });

  it("holds when requests arrive together", async () => {
    const results = await Promise.all(Array.from({ length: 15 }, (_, index) => send({ address: `10.0.1.${index}` })));
    expect(results.filter(({ http }) => http === 200)).toHaveLength(10);
    expect(claude).toHaveBeenCalledTimes(10);
  });
});

describe("when Claude turns the request away", () => {
  test.each([
    ["a spending cap", 429, "rate_limit_error", "enforced_spend_limit_reached", { status: "limit", until: "month" }],
    ["a billing problem", 402, "billing_error", undefined, { status: "limit", until: "month" }],
    ["a busy service", 529, "overloaded_error", undefined, { status: "error" }],
    ["a rejected key", 401, "authentication_error", undefined, { status: "error" }],
  ])("asks once and does not count %s", async (_, status, type, code, reply) => {
    claude.mockResolvedValue(claudeRefuses(status, type, code));
    expect((await send()).reply).toEqual(reply);
    expect(claude).toHaveBeenCalledTimes(1);
    expect(await used()).toBe(0);
  });

  it("asks once and still counts a lost connection, which may have been charged", async () => {
    claude.mockRejectedValue(new TypeError("network"));
    expect((await send()).reply).toEqual({ status: "error" });
    expect(claude).toHaveBeenCalledTimes(1);
    expect(await used()).toBe(1);
  });
});

describe("requests that never reach Claude", () => {
  const text = new Blob(["not a photo"], { type: "image/jpeg" });
  test.each<[string, Options, number, string]>([
    ["a wrong invite code", { code: "guess" }, 403, "invite"],
    ["no invite code", { code: "" }, 403, "invite"],
    ["a missing key", { env: { ANTHROPIC_API_KEY: "" } }, 503, "off"],
    ["an unset invite code", { env: { INVITE_CODE: undefined }, code: "" }, 503, "off"],
    ["no photos", { photos: [] }, 400, "error"],
    ["too many photos", { photos: Array(maxPhotos.value + 1).fill(jpeg()) }, 400, "error"],
    ["a file that is not a JPEG", { photos: [jpeg(), text] }, 400, "error"],
    ["a photo that is too big", { photos: [jpeg(maxPhotoBytes.value + 1)] }, 400, "error"],
    ["an upload that says it is huge", { length: "999999999" }, 413, "error"],
    ["an upload that hides its size", { length: null }, 413, "error"],
  ])("stops %s", async (_, options, http, status) => {
    expect(await send(options)).toEqual({ http, reply: { status } });
    expect(claude).not.toHaveBeenCalled();
    expect(await used()).toBe(0);
  });

  it("answers only a POST to /api/review", async () => {
    const env = { DB: db, ANTHROPIC_API_KEY: "fake-key", INVITE_CODE: "test-code" };
    expect((await review(new Request("https://example.test/api/review"), env)).status).toBe(405);
    const fetchPage = worker.fetch as unknown as (request: Request, env: Env) => Promise<Response>;
    expect((await fetchPage(new Request("https://example.test/api/other"), env)).status).toBe(404);
  });
});

describe("privacy", () => {
  it("logs no photo, address, invite code, key or error text", async () => {
    await send();
    claude.mockResolvedValue(claudeRefuses(400, "invalid_request_error"));
    await send();
    const log = JSON.stringify(logged.mock.calls);
    expect(logged).toHaveBeenCalledTimes(2);
    for (const secret of ["1.2.3.4", "test-code", "fake-key", "SECRET-DETAIL", "BwcHBwcH", "Rust"]) expect(log).not.toContain(secret);
  });

  it("clears addresses after 24 hours but keeps the count", async () => {
    await send();
    await forget(db, NOW + DAY - 1);
    expect(await db.prepare("SELECT address FROM reviews").first("address")).toBe("1.2.3.4");
    await forget(db, NOW + DAY);
    expect(await db.prepare("SELECT address FROM reviews").first("address")).toBeNull();
    expect(await used()).toBe(1);
    await forget(db, NOW + 63 * DAY);
    expect(await used()).toBe(0);
  });

  test.each([
    ["1.2.3.4", "1.2.3.4"],
    ["2001:db8:1:2:3:4:5:6", "2001:db8:1:2"],
    ["2001:0db8:1:2::9", "2001:db8:1:2"],
    ["2001:db8::1", "2001:db8:0:0"],
    ["::1", "0:0:0:0"],
    [null, "unknown"],
  ])("counts %s as %s", (address, expected) => {
    expect(visitor(address)).toBe(expected);
  });
});
