import { useEffect, useRef, useState } from "react";
import { emptyForm, type Form } from "./form";
import type { Photo } from "./photos";
import { type Review, reviewPhotos, toFindings } from "./review";
import { About } from "./screens/About";
import { Findings } from "./screens/Findings";
import { Listing } from "./screens/Listing";
import { Photos } from "./screens/Photos";
import { Result } from "./screens/Result";
import type { Go, Screen, SetForm } from "./ui";

const steps: [Screen, string][] = [
  ["listing", "Listing"],
  ["photos", "Photos"],
  ["findings", "Findings"],
  ["result", "Result"],
];
const screenFromAddress = (): Screen => {
  const address = globalThis.location?.hash;
  return address === "#about" ? "about" : (steps.find(([name]) => `#${name}` === address)?.[0] ?? "listing");
};

export function App(props: { form?: Form; screen?: Screen; review?: Review }) {
  const [form, setForm] = useState(props.form ?? emptyForm);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [inviteCode, setInviteCode] = useState("");
  const [review, setReview] = useState<Review>(props.review ?? { status: "none" });
  const [place, setPlace] = useState<{ screen: Screen; field?: string }>({ screen: props.screen ?? screenFromAddress() });
  const nextField = useRef<string>(undefined);
  const firstPlace = useRef(place);

  const set: SetForm = (change) =>
    setForm((current) => (typeof change === "function" ? change(current) : { ...current, ...change }));

  const go: Go = (screen, field) => {
    if (screen === place.screen) return setPlace({ screen, field });
    nextField.current = field;
    window.location.hash = screen;
  };

  useEffect(() => {
    const follow = () => {
      setPlace({ screen: screenFromAddress(), field: nextField.current });
      nextField.current = undefined;
    };
    window.addEventListener("hashchange", follow);
    return () => window.removeEventListener("hashchange", follow);
  }, []);

  useEffect(() => {
    if (place === firstPlace.current) return;
    const target = place.field ? document.getElementById(place.field) : document.querySelector<HTMLElement>("h1");
    const group = target?.closest("details");
    if (group) group.open = true;
    if (!place.field) window.scrollTo(0, 0);
    target?.focus({ preventScroll: !place.field });
    if (place.field) target?.scrollIntoView({ block: "center" });
  }, [place]);

  async function startReview() {
    setReview({ status: "loading" });
    const reply = await reviewPhotos(photos, inviteCode).catch(() => ({ status: "error" as const }));
    if (reply.status !== "ok") return setReview(reply);
    set((current) => ({
      ...current,
      findings: [
        ...current.findings.filter((finding) => finding.source !== "photo"),
        ...toFindings(reply.observations, photos),
      ],
    }));
    setReview({ status: "done", views: reply.views, photoIds: photos.map((photo) => photo.id) });
    if (window.location.hash === "#photos") go("findings");
  }

  return (
    <>
      <header>
        <p>Auction bid checker for Ontario</p>
        <nav aria-label="Steps">
          <ol>
            {steps.map(([name, label], index) => (
              <li key={name}>
                <button type="button" aria-current={place.screen === name ? "step" : undefined} onClick={() => go(name)}>
                  <span>{index + 1}</span> {label}
                </button>
              </li>
            ))}
          </ol>
        </nav>
      </header>
      <main className={place.screen}>
        {place.screen === "listing" && <Listing form={form} set={set} go={go} />}
        {place.screen === "photos" && (
          <Photos
            photos={photos}
            setPhotos={setPhotos}
            inviteCode={inviteCode}
            setInviteCode={setInviteCode}
            review={review}
            startReview={() => void startReview()}
            go={go}
          />
        )}
        {place.screen === "findings" && <Findings form={form} set={set} photos={photos} review={review} go={go} />}
        {place.screen === "result" && <Result form={form} set={set} review={review} go={go} />}
        {place.screen === "about" && <About />}
      </main>
      <footer>
        <p>Free to use, with no accounts or ads. Not affiliated with Copart.</p>
        <a href="#about">About this tool</a>
      </footer>
    </>
  );
}
