import { useState, type ReactNode } from "react";

import { openCopy, saveCopy } from "../services/files";
import { checkGoogleKey } from "../services/google";
import { REPO } from "../services/github";
import { setClaudeKey, setGoogleKey, setLook, setTheme, useSettings, alwaysDark, type Look, type Theme } from "../services/settings";
import { toast } from "../services/store";
import { startSyncing, stopSyncing, syncNow, useSync } from "../services/sync";
import { APP_VERSION } from "../version";
import { Icons } from "./icons";
import { InsuranceList } from "./InsuranceList";
import { go } from "./route";

const NEW_REPO = `https://github.com/new?${new URLSearchParams({ name: REPO, description: "My CDs, saved by JuraCD", visibility: "private" })}`;
const NEW_KEY = `https://github.com/settings/personal-access-tokens/new?${new URLSearchParams({
  name: "JuraCD library",
  description: "Lets JuraCD keep my CD library the same on all my devices",
  expires_in: "none",
  contents: "write",
})}`;

const said = (e: unknown) => (e instanceof Error ? e.message : "That didn't work. Please try again.");

const LOOKS: Record<Look, string> = {
  usual: "JuraCD",
  clean: "Clean",
  modern: "Modern",
  contemporary: "Contemporary",
  jazz: "Jazz club",
  popart: "Pop art",
  americana: "Americana",
  coffee: "Coffee house",
  sixties: "Psychedelic 60s",
  hifi: "70s hi-fi",
  neon: "Neon 80s",
  black: "Plain black",
};
const SHADES: Record<Theme, string> = { system: "Same as this device", light: "Light", dark: "Dark" };

/** Whether this device can show a number on the app's icon. */
const canBadge = "setAppBadge" in navigator && "Notification" in window;

export type SettingsPage = "devices" | "covers" | "icon" | "colours" | "list" | "copy" | "about";
/** Each part of Settings, in the order they're listed. */
const PAGES: Record<SettingsPage, { title: string; icon: ReactNode; show: () => ReactNode }> = {
  devices: { title: "Your devices", icon: <Icons.Devices />, show: () => <Sharing /> },
  covers: { title: "Recognising covers", icon: <Icons.Camera />, show: () => <Recognising /> },
  icon: { title: "Number on the icon", icon: <Icons.Bell />, show: () => <AppIcon /> },
  colours: { title: "Appearance", icon: <Icons.Look />, show: () => <Appearance /> },
  list: { title: "Insurance list", icon: <Icons.Sheet />, show: () => <InsuranceList /> },
  copy: { title: "Save a copy", icon: <Icons.Save />, show: () => <Copies /> },
  about: { title: "About JuraCD", icon: <Icons.Disc />, show: () => <About /> },
};
const isPage = (id: string): id is SettingsPage => Object.hasOwn(PAGES, id);

export const settingsTitle = (id: string): string => (isPage(id) ? PAGES[id].title : "Settings");

/** The list of settings, or the one that's been opened. */
export function SettingsView({ page }: { page: string }) {
  return isPage(page) ? <div className="settings">{PAGES[page].show()}</div> : <SettingsList />;
}

function SettingsList() {
  const { connection, state } = useSync();
  const { googleKey, claudeKey, look, theme } = useSettings();
  const now: Record<SettingsPage, string> = {
    devices: !connection ? "Only on this device" : state === "error" ? "Needs a look" : "Sharing one library",
    covers: googleKey ? "Google is on" : claudeKey ? "Claude is on" : "Words only",
    icon: canBadge && Notification.permission === "granted" ? "On" : "Off",
    colours: look === "usual" ? SHADES[theme] : LOOKS[look],
    list: "Every CD, to print or save",
    copy: "A file to keep safe",
    about: `Version ${APP_VERSION}`,
  };
  return (
    <ul className="settings-list">
      {(Object.keys(PAGES) as SettingsPage[])
        .filter((id) => id !== "icon" || canBadge)
        .map((id) => (
          <li key={id}>
            <button onClick={() => go("settings", id)}>
              {PAGES[id].icon}
              <span>
                <strong>{PAGES[id].title}</strong>
                <small className={id === "devices" && state === "error" ? "wrong" : undefined}>{now[id]}</small>
              </span>
              <Icons.Next size={20} />
            </button>
          </li>
        ))}
    </ul>
  );
}

function Sharing() {
  const { connection, state, message, lastSync } = useSync();
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  if (connection) {
    return (
      <section>
        {state === "error" ? <p className="note">{message}</p> : <p>{state === "busy" ? "Syncing…" : lastSync ? `In step as of ${new Date(lastSync).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}.` : "Connected."}</p>}
        <p className="muted">
          To connect another device, open JuraCD on it, go to Settings, then Your devices, and paste the same key.
        </p>
        <div className="row">
          <button
            onClick={() =>
              void navigator.clipboard.writeText(connection.token).then(
                () => toast("Key copied. Paste it into JuraCD's Settings on your other device."),
                () => toast("The key couldn't be copied."),
              )
            }
          >
            Copy the key
          </button>
          <button disabled={state === "busy"} onClick={() => void syncNow()}>
            Sync now
          </button>
          <button onClick={stopSyncing}>Stop on this device</button>
        </div>
      </section>
    );
  }
  return (
    <section>
      <p>
        Your library is only on this device so far. To see it on your iPhone and your Mac, JuraCD can keep it in a private place on your GitHub account.
        Set it up once (easiest on the Mac), then paste the same key on the other device.
      </p>
      <ol>
        <li>
          <a href={NEW_REPO} target="_blank" rel="noreferrer">
            Make a private repository
          </a>{" "}
          called <strong>{REPO}</strong>. Check it says Private, then press Create repository.
        </li>
        <li>
          <a href={NEW_KEY} target="_blank" rel="noreferrer">
            Make a key
          </a>
          . Under Repository access choose “Only select repositories” and pick <strong>{REPO}</strong>, then press Generate token and copy it.
        </li>
        <li>Paste the key here:</li>
      </ol>
      <form
        className="type"
        onSubmit={(e) => {
          e.preventDefault();
          setBusy(true);
          setProblem(null);
          startSyncing(key)
            .then(
              () => {
                setKey("");
                toast("Connected. Your library is now shared.");
              },
              (err) => setProblem(said(err)),
            )
            .finally(() => setBusy(false));
        }}
      >
        <input type="password" autoComplete="off" placeholder="github_pat_…" aria-label="GitHub key" value={key} onChange={(e) => setKey(e.target.value)} />
        <button type="submit" className="primary" disabled={!key.trim() || busy}>
          {busy ? "Checking…" : "Connect"}
        </button>
      </form>
      {problem && <p className="note">{problem}</p>}
    </section>
  );
}

const GOOGLE_KEYS = "https://aistudio.google.com/apikey";

function Recognising() {
  const { googleKey, claudeKey } = useSettings();
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  return (
    <section>
      {googleKey ? (
        <>
          <p>Picture recognition is on. Google looks at each cover you photograph, so ones with no words can be recognised too.</p>
          <div className="row">
            <button onClick={() => setGoogleKey(null)}>Turn it off</button>
          </div>
        </>
      ) : (
        <>
          <p>
            By itself, JuraCD can only read the words on a cover. Google can recognise the picture, even with no words on it, and has a free daily allowance. You need a free key of your own, on the device you take
            photos with.
          </p>
          <ol>
            <li>
              <a href={GOOGLE_KEYS} target="_blank" rel="noreferrer">
                Open Google AI Studio
              </a>{" "}
              and sign in with a Google account. It doesn't ask for a card.
            </li>
            <li>Copy the key it shows. If there isn't one, press Create API key first.</li>
            <li>Paste the key here:</li>
          </ol>
          <form
            className="type"
            onSubmit={(e) => {
              e.preventDefault();
              const typed = key.trim();
              setBusy(true);
              setProblem(null);
              checkGoogleKey(typed)
                .then(
                  () => {
                    setGoogleKey(typed);
                    setKey("");
                    toast("Picture recognition is on.");
                  },
                  (err) => setProblem(said(err)),
                )
                .finally(() => setBusy(false));
            }}
          >
            <input type="password" autoComplete="off" placeholder="Google key" aria-label="Google key" value={key} onChange={(e) => setKey(e.target.value)} />
            <button type="submit" className="primary" disabled={!key.trim() || busy}>
              {busy ? "Checking…" : "Turn on"}
            </button>
          </form>
          {problem && <p className="note">{problem}</p>}
          <p className="muted">Don't set up billing in Google AI Studio, and it can't cost you anything. The key stays on this device, and your cover photos are sent to Google.</p>
        </>
      )}
      {claudeKey ? (
        <div className="row">
          <span>{googleKey ? "Claude is asked when Google doesn't know." : "Claude is helping on this device."}</span>
          <button onClick={() => setClaudeKey(null)}>Remove the Claude key</button>
        </div>
      ) : (
        <ClaudeKey />
      )}
    </section>
  );
}

function ClaudeKey() {
  const [key, setKey] = useState("");
  return (
    <details>
      <summary>Use Claude instead (paid)</summary>
      <p>
        With an API key from the{" "}
        <a href="https://platform.claude.com/settings/keys" target="_blank" rel="noreferrer">
          Claude Console
        </a>
        , for roughly a penny or two a photo. This is separate from a Claude subscription.
      </p>
      <form
        className="type"
        onSubmit={(e) => {
          e.preventDefault();
          setClaudeKey(key.trim());
        }}
      >
        <input type="password" autoComplete="off" placeholder="sk-ant-…" aria-label="Anthropic API key" value={key} onChange={(e) => setKey(e.target.value)} />
        <button type="submit" disabled={!key.trim()}>
          Save
        </button>
      </form>
    </details>
  );
}

function AppIcon() {
  const [allowed, setAllowed] = useState(canBadge && Notification.permission);
  if (!canBadge) return <p>This device can't show a number on JuraCD's icon.</p>;
  return (
    <section>
      {allowed === "granted" ? (
        <p>JuraCD's icon shows how many new albums are waiting. It looks for them once a day, when you open it.</p>
      ) : allowed === "denied" ? (
        <p>Notifications are turned off for JuraCD, so its icon can't show a number. You can change that in your device's settings.</p>
      ) : (
        <>
          <p>JuraCD can show the number of new albums on its icon. Your device calls this a notification and will ask you to allow it.</p>
          <button onClick={() => void Notification.requestPermission().then(setAllowed)}>Show the number</button>
        </>
      )}
    </section>
  );
}

function Appearance() {
  const { look, theme } = useSettings();
  return (
    <section>
      {alwaysDark(look) ? (
        <p className="muted">{LOOKS[look]} is always dark.</p>
      ) : (
        <label className="sort">
          <span>Colours</span>
          <select value={theme} onChange={(e) => setTheme(e.target.value as Theme)}>
            {(Object.keys(SHADES) as Theme[]).map((t) => (
              <option key={t} value={t}>
                {SHADES[t]}
              </option>
            ))}
          </select>
        </label>
      )}
      <fieldset className="looks">
        <legend>Theme</legend>
        {(Object.keys(LOOKS) as Look[]).map((l) => (
          <label key={l} className="look">
            <input type="radio" name="look" checked={l === look} onChange={() => setLook(l)} />
            <span className="look-picture" data-look={l} aria-hidden="true">
              <b>Albums</b>
              <i />
              <span>
                <em />
                <em />
                <em />
              </span>
            </span>
            <span>{LOOKS[l]}</span>
          </label>
        ))}
      </fieldset>
      <p className="muted">Each of your devices keeps its own choice.</p>
    </section>
  );
}

function Copies() {
  return (
    <section>
      <p>A file with everything in your library, except cover pictures. Opening one adds to what's here and never deletes anything.</p>
      <div className="row">
        <button onClick={() => void saveCopy().catch((e) => toast(said(e)))}>Save a copy</button>
        <label className="button">
          Open a copy
          <input
            type="file"
            accept=".json,application/json"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) void openCopy(file).catch((err) => toast(said(err)));
            }}
          />
        </label>
      </div>
    </section>
  );
}

function About() {
  return (
    <section>
      <p>Version {APP_VERSION}</p>
      <p>
        Album details come from{" "}
        <a href="https://musicbrainz.org" target="_blank" rel="noreferrer">
          MusicBrainz
        </a>{" "}
        and covers from the{" "}
        <a href="https://coverartarchive.org" target="_blank" rel="noreferrer">
          Cover Art Archive
        </a>
        . Artists' photos come from{" "}
        <a href="https://commons.wikimedia.org" target="_blank" rel="noreferrer">
          Wikimedia Commons
        </a>
        . All three are free and made by volunteers.
      </p>
    </section>
  );
}
