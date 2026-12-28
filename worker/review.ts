import { maxPhotoBytes, maxPhotos } from "../src/config";
import type { ReviewReply } from "../src/findings";
import { askClaude } from "./claude";
import { release, reserve, visitor } from "./usage";

export type Env = {
  DB: D1Database;
  /** Secrets. Set them in .dev.vars on your computer, or with "wrangler secret put" once deployed. */
  ANTHROPIC_API_KEY?: string;
  INVITE_CODE?: string;
};

const answer = (reply: ReviewReply, status: number) =>
  Response.json(reply, { status, headers: { "Cache-Control": "no-store" } });

export async function review(request: Request, env: Env, now = Date.now()): Promise<Response> {
  if (request.method !== "POST") return new Response(null, { status: 405, headers: { Allow: "POST" } });
  if (!env.ANTHROPIC_API_KEY || !env.INVITE_CODE) {
    console.error("review is off: ANTHROPIC_API_KEY or INVITE_CODE is not set");
    return answer({ status: "off" }, 503);
  }
  if (!(await sameText(request.headers.get("X-Invite-Code") ?? "", encodeURIComponent(env.INVITE_CODE)))) {
    return answer({ status: "invite" }, 403);
  }

  // Check the size before reading, because the whole upload is held in memory.
  const size = Number(request.headers.get("Content-Length") ?? NaN);
  if (!(size <= maxPhotos.value * maxPhotoBytes.value + 10_000)) return answer({ status: "error" }, 413);
  const photos = await readPhotos(request);
  if (!photos) return answer({ status: "error" }, 400);

  const place = await reserve(env.DB, visitor(request.headers.get("CF-Connecting-IP")), now);
  if ("until" in place) return answer({ status: "limit", until: place.until }, 429);

  const outcome = await askClaude(env.ANTHROPIC_API_KEY, photos);
  if (outcome.status === "ok") return answer(outcome, 200);
  if (outcome.status === "limit" || !outcome.charged) await release(env.DB, place.id);
  return outcome.status === "limit" ? answer(outcome, 429) : answer({ status: "error" }, 502);
}

/** Returns the photos as base64, or null unless every part is a JPEG within the limits. */
async function readPhotos(request: Request): Promise<string[] | null> {
  const form = await request.formData().catch(() => null);
  const files = form?.getAll("photo") ?? [];
  if (files.length < 1 || files.length > maxPhotos.value) return null;
  const photos: string[] = [];
  for (const file of files) {
    if (typeof file === "string" || file.size > maxPhotoBytes.value) return null;
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) return null;
    photos.push(toBase64(bytes));
  }
  return photos;
}

function toBase64(bytes: Uint8Array): string {
  let text = "";
  for (let start = 0; start < bytes.length; start += 0x8000) {
    text += String.fromCharCode(...bytes.subarray(start, start + 0x8000));
  }
  return btoa(text);
}

/** Compares hashes, so the time taken says nothing about how much of a guess was right. */
async function sameText(a: string, b: string): Promise<boolean> {
  const hash = async (text: string) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
  const [left, right] = await Promise.all([hash(a), hash(b)]);
  return left.every((byte, index) => byte === right[index]);
}
