import { useState } from "react";
import { maxPhotos } from "../config";
import { type Photo, shrinkPhoto } from "../photos";
import type { Review } from "../review";
import { type Go, TextInput } from "../ui";

export function Photos(props: {
  photos: Photo[];
  setPhotos: (update: (photos: Photo[]) => Photo[]) => void;
  inviteCode: string;
  setInviteCode: (code: string) => void;
  review: Review;
  startReview: () => void;
  go: Go;
}) {
  const { photos, setPhotos, inviteCode, setInviteCode, review, startReview, go } = props;
  const [problems, setProblems] = useState<string[]>([]);
  const [adding, setAdding] = useState(false);
  const limit = maxPhotos.value;
  const loading = review.status === "loading";
  const stopped = review.status === "limit" || review.status === "off";
  const changed =
    review.status === "done" && photos.map((photo) => photo.id).join() !== review.photoIds.join();

  async function add(files: File[]) {
    setAdding(true);
    const found: string[] = [];
    const room = limit - photos.length;
    if (files.length > room) found.push(`Only ${limit} photos fit, so ${files.length - room} were left out.`);
    const added: Photo[] = [];
    for (const file of files.slice(0, room)) {
      try {
        added.push(await shrinkPhoto(file));
      } catch {
        found.push(`${file.name} could not be read. Try saving it as a JPEG.`);
      }
    }
    setPhotos((current) => [...current, ...added]);
    setProblems(found);
    setAdding(false);
  }

  function remove(photo: Photo) {
    URL.revokeObjectURL(photo.url);
    setPhotos((current) => current.filter(({ id }) => id !== photo.id));
  }

  return (
    <>
      <h1 tabIndex={-1}>Add photos</h1>
      <p>
        When you press "Review photos", they go to Anthropic, the company that makes the Claude AI, to be described. This
        site does not keep them. Anthropic says it deletes them within 30 days, or keeps them longer if they are flagged or
        the law requires it. A photo cannot be taken back once it is sent. You can skip this step.
      </p>
      <p>
        Useful photos: all four sides, the frame from underneath, engine bay, dash with the engine running, interior, tires
        and VIN plate.
      </p>

      <div className="field">
        <label htmlFor="photo-files">
          Photos ({photos.length} of {limit})
        </label>
        <input
          id="photo-files"
          type="file"
          className={photos.length > 0 ? "has-photos" : ""}
          accept="image/*"
          multiple
          disabled={loading || adding || photos.length >= limit}
          onChange={(event) => {
            const files = [...(event.target.files ?? [])];
            event.target.value = "";
            void add(files);
          }}
        />
        <div role="status">
          {adding && <p className="hint">Shrinking your photos.</p>}
          {problems.map((problem) => (
            <p key={problem} className="error">
              {problem}
            </p>
          ))}
        </div>
      </div>

      {photos.length === 0 ? (
        <p className="empty">No photos yet. Add some above, or go on without them.</p>
      ) : (
        <ul className="photo-list">
          {photos.map((photo, index) => (
            <li key={photo.id}>
              <img src={photo.url} alt={`Photo ${index + 1}, ${photo.name}`} />
              <span>Photo {index + 1}</span>
              <button
                type="button"
                disabled={loading}
                aria-label={`Remove photo ${index + 1}`}
                onClick={() => remove(photo)}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}

      {photos.length > 0 && !stopped && (
        <TextInput
          id="inviteCode"
          label="Invite code"
          value={inviteCode}
          onChange={setInviteCode}
          hint="Photo review is being tested, so it needs a code."
          error={review.status === "invite" && "That code did not work. Check it and try again."}
        />
      )}

      <div role="status">
        {loading && (
          <>
            <p>
              Looking at {photos.length} {photos.length === 1 ? "photo" : "photos"}. This can take a minute or two. Keep this page open.
            </p>
            <div className="outline" aria-hidden="true">
              <i />
              <i />
              <i />
            </div>
          </>
        )}
        {review.status === "limit" && (
          <div className="notice">
            <h2>Photo review is used up for now</h2>
            <p>
              {review.until === "month"
                ? "There is a monthly limit so the tool can stay free. Try again next month."
                : "There is a daily limit so the tool can stay free. Try again tomorrow."}{" "}
              The calculator still works without photos.
            </p>
          </div>
        )}
        {review.status === "off" && (
          <div className="notice">
            <h2>Photo review is not switched on</h2>
            <p>Your photos were not reviewed. The calculator still works without them.</p>
          </div>
        )}
        {review.status === "error" && (
          <div className="notice">
            <h2>The photos could not be reviewed</h2>
            <p>Your photos and listing are still here. Try again, or go on and add the issues yourself.</p>
          </div>
        )}
        {changed && <p>Your photos have changed since the last review. A new review replaces the earlier photo findings.</p>}
      </div>

      <div className="actions">
        {photos.length > 0 && !stopped && (review.status !== "done" || changed) && (
          <button type="button" className="main" disabled={loading || adding || !inviteCode.trim()} onClick={startReview}>
            {review.status === "error" || review.status === "invite" ? "Try again" : changed ? "Review again" : "Review photos"}
          </button>
        )}
        <button
          type="button"
          className={photos.length === 0 || stopped || (review.status === "done" && !changed) ? "main" : ""}
          disabled={loading}
          onClick={() => go("findings")}
        >
          {review.status === "done" ? "Next: check the findings" : "Skip photo review"}
        </button>
      </div>
    </>
  );
}
