import { type Finding, type Observation, type ReviewReply, startingCosts, type View } from "./findings";
import type { Photo } from "./photos";

/** What the photo step remembers. photoIds records which photos the last review looked at. */
export type Review =
  | { status: "none" }
  | { status: "loading" }
  | { status: "done"; views: View[]; photoIds: string[] }
  | Exclude<ReviewReply, { status: "ok" }>;

/** Sends only the photos. The listing stays in the browser. */
export async function reviewPhotos(photos: Photo[], inviteCode: string): Promise<ReviewReply> {
  const body = new FormData();
  for (const { blob } of photos) body.append("photo", blob, "photo.jpg");
  const response = await fetch("/api/review", {
    method: "POST",
    headers: { "X-Invite-Code": encodeURIComponent(inviteCode.trim()) },
    body,
  });
  return response.json();
}

export function toFindings(observations: Observation[], photos: Photo[]): Finding[] {
  return observations.map(({ photo, ...observation }) => ({
    ...observation,
    id: crypto.randomUUID(),
    source: "photo",
    photoId: photos[photo - 1]?.id ?? null,
    userStatus: "pending",
    ...startingCosts(observation.repairCode),
  }));
}
