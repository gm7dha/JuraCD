import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { App } from "./app/App";
import "./app/styles.css";
import "./app/themes.css";
import { dueDetails, duePictures } from "./model/library";
import { fillArtistPhotos } from "./services/artistPhotos";
import { fillDetails } from "./services/details";
import { initPitchfork } from "./services/pitchfork";
import { applyTheme } from "./services/settings";
import { initStack } from "./services/stack";
import { start, useStore } from "./services/store";
import { initSync } from "./services/sync";
import { checkArtists } from "./services/updates";

// Keep a copy of the app on this device so it opens offline (live site only).
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => undefined);
  });
}

applyTheme();
void start().then(async () => {
  // Before anything is shared, or an empty list could be taken for this device's.
  await initPitchfork();
  initSync();
  initStack();
  // Once a day for each artist: opening the app, or coming back to it, is when it looks.
  const look = () => {
    void checkArtists().then(fillDetails);
    void fillArtistPhotos();
  };
  look();
  // Another CD, whether added here or on another device.
  let count = 0;
  let faceless = 0;
  useStore.subscribe(({ lib }) => {
    const due = dueDetails(lib, Date.now()).length;
    if (due > count) void fillDetails();
    count = due;
    const artists = duePictures(lib, Date.now()).length;
    if (artists > faceless) void fillArtistPhotos();
    faceless = artists;
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") look();
  });
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
