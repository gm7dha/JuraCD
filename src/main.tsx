import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { App } from "./app/App";
import "./app/styles.css";
import { applyTheme } from "./services/settings";
import { start } from "./services/store";
import { initSync } from "./services/sync";
import { checkArtists } from "./services/updates";

// Keep a copy of the app on this device so it opens offline (live site only).
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => undefined);
  });
}

applyTheme();
void start().then(() => {
  initSync();
  // Once a day for each artist: opening the app, or coming back to it, is when it looks.
  void checkArtists();
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") void checkArtists();
  });
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
