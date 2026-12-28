import { useState } from "react";

import { checkGigKey } from "../services/gigs";
import { setGigKey, useSettings } from "../services/settings";
import { toast } from "../services/store";

const JOIN = "https://developer-account.ticketmaster.com/user/register";

/** Turning concerts on, with a free Ticketmaster key, or off again. */
export function GigKey() {
  const gigKey = useSettings((s) => s.gigKey);
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  if (gigKey) {
    return (
      <section>
        <p>Concerts are on. They're on the New tab, and come from Ticketmaster.</p>
        <div className="row">
          <button onClick={() => setGigKey(null)}>Turn them off</button>
        </div>
      </section>
    );
  }
  return (
    <section>
      <p>JuraCD can list the UK concerts coming up by artists you have a CD of. They come from Ticketmaster, which needs a free key of your own.</p>
      <ol>
        <li>
          <a href={JOIN} target="_blank" rel="noreferrer">
            Make a free Ticketmaster developer account
          </a>{" "}
          and log in. It's separate from the one you buy tickets with. If it asks for a website, use this app's address.
        </li>
        <li>Tap your name at the top, then My Apps. If there's no app listed, add one and call it JuraCD.</li>
        <li>Open the app and copy its Consumer Key (not the Consumer Secret).</li>
        <li>Paste it here:</li>
      </ol>
      <form
        className="type"
        onSubmit={(e) => {
          e.preventDefault();
          const typed = key.trim();
          setBusy(true);
          setProblem(null);
          checkGigKey(typed)
            .then(
              () => {
                setGigKey(typed);
                toast("Concerts are on.");
              },
              (err) => setProblem(err instanceof Error ? err.message : "That didn't work. Please try again."),
            )
            .finally(() => setBusy(false));
        }}
      >
        <input type="password" autoComplete="off" placeholder="Consumer Key" aria-label="Ticketmaster key" value={key} onChange={(e) => setKey(e.target.value)} />
        <button type="submit" className="primary" disabled={!key.trim() || busy}>
          {busy ? "Checking…" : "Turn on"}
        </button>
      </form>
      {problem && <p className="note">{problem}</p>}
      <p className="muted">The key stays on this device. Concerts sold only by others, such as small local venues, won't be listed.</p>
    </section>
  );
}
