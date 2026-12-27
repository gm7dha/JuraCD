declare const __APP_VERSION__: string;

/** JuraCD's version, from package.json (history in CHANGELOG.md). */
export const APP_VERSION: string = typeof __APP_VERSION__ === "string" ? __APP_VERSION__ : "dev";
