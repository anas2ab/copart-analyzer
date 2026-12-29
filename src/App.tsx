import { useEffect, useRef, useState } from "react";
import { applyListing, emptyForm, type Form } from "./form";
import { parseListing } from "./listing";
import { About } from "./screens/About";
import { Check } from "./screens/Check";
import type { Go, SetForm } from "./ui";

const LISTING = "#listing=";
const isAbout = () => globalThis.location?.hash === "#about";

/** The budget is the only thing kept between visits. Storage can be switched off, which is fine. */
function savedBudget(): string {
  try {
    return globalThis.window?.localStorage.getItem("budget") ?? "";
  } catch {
    return "";
  }
}

export function App(props: { form?: Form; about?: boolean }) {
  const [form, setForm] = useState<Form>(() => props.form ?? { ...emptyForm, budget: savedBudget() });
  const [text, setText] = useState("");
  const [about, setAbout] = useState(props.about ?? isAbout());
  const firstAbout = useRef(about);

  const set: SetForm = (change) =>
    setForm((current) => (typeof change === "function" ? change(current) : { ...current, ...change }));

  function readListing(listing: string) {
    setText(listing);
    const parsed = parseListing(listing);
    if (Object.keys(parsed).length > 0) set((current) => applyListing(current, parsed));
  }

  const go: Go = (field) => {
    const target = document.getElementById(field);
    const group = target?.closest("details");
    if (group) group.open = true;
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: "center" });
  };

  // The bookmark button puts the listing after the "#", which browsers never send to a server.
  useEffect(() => {
    const follow = () => {
      const { hash } = window.location;
      if (hash.startsWith(LISTING)) {
        window.history.replaceState(null, "", window.location.pathname);
        try {
          readListing(decodeURIComponent(hash.slice(LISTING.length)));
        } catch {
          setText("");
        }
      }
      setAbout(isAbout());
    };
    follow();
    window.addEventListener("hashchange", follow);
    return () => window.removeEventListener("hashchange", follow);
  }, []);

  useEffect(() => {
    if (about === firstAbout.current) return;
    firstAbout.current = about;
    window.scrollTo(0, 0);
    document.querySelector<HTMLElement>("h1")?.focus({ preventScroll: true });
  }, [about]);

  useEffect(() => {
    try {
      window.localStorage.setItem("budget", form.budget);
    } catch {
      // Without storage, the buyer types the budget each visit.
    }
  }, [form.budget]);

  return (
    <>
      <header>
        <p>Auction bid checker for Ontario</p>
      </header>
      <main className={about ? "about" : "check"}>
        {about ? <About /> : <Check form={form} set={set} go={go} text={text} readListing={readListing} />}
      </main>
      <footer>
        <p>Free to use, with no accounts or ads. Not affiliated with Copart.</p>
        {about ? <a href="#">Back to the checker</a> : <a href="#about">About this tool</a>}
      </footer>
    </>
  );
}
