/** Colours taken from a cover, for its album's page and its spine on the shelf. */

/** A colour as lightness (0…1), how strong it is (0 = grey, about 0.3 = as strong as can be) and its place round the rainbow in degrees. */
export interface Tone {
  light: number;
  strength: number;
  hue: number;
}
/** A cover's main colour, and one that stands out from it. */
export interface Palette {
  main: Tone;
  second: Tone;
}

const linear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const curved = (c: number) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);

/** From red, green and blue (0…255), by way of OKLab, where equal steps look equal. */
export function toneOf(red: number, green: number, blue: number): Tone {
  const [r, g, b] = [linear(red / 255), linear(green / 255), linear(blue / 255)];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const x = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const y = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return { light: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, strength: Math.hypot(x, y), hue: ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360 };
}

function mix({ light, strength, hue }: Tone): number[] {
  const x = strength * Math.cos((hue * Math.PI) / 180);
  const y = strength * Math.sin((hue * Math.PI) / 180);
  const l = (light + 0.3963377774 * x + 0.2158037573 * y) ** 3;
  const m = (light - 0.1055613458 * x - 0.0638541728 * y) ** 3;
  const s = (light - 0.0894841775 * x - 1.291485548 * y) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
}

/** As #rrggbb; one stronger than a screen can show is weakened until it can. */
export function hex(tone: Tone): string {
  let { strength } = tone;
  let rgb = mix(tone);
  while (strength > 0 && rgb.some((c) => c < -0.0005 || c > 1.0005)) rgb = mix({ ...tone, strength: (strength = Math.max(0, strength - 0.004)) });
  return `#${rgb
    .map((c) => Math.round(curved(Math.min(1, Math.max(0, c))) * 255)
      .toString(16)
      .padStart(2, "0"))
    .join("")}`;
}

const brightness = (colour: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => linear(parseInt(colour.slice(i, i + 2), 16) / 255));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
/** How far apart two colours are for reading: 1 = the same, 21 = black on white. */
export function contrast(a: string, b: string): number {
  const [x, y] = [brightness(a), brightness(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

const SLICES = 24;
const GREY = 0.035;
const apart = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);

interface Pile {
  count: number;
  light: number;
  strength: number;
  x: number;
  y: number;
}
const toneOfPile = (p: Pile): Tone => ({ light: p.light / p.count, strength: p.strength / p.count, hue: ((Math.atan2(p.y, p.x) * 180) / Math.PI + 360) % 360 });

/** A picture's colours, from its pixels (red, green, blue, alpha, one after another). */
export function paletteOf(pixels: ArrayLike<number>): Palette {
  const empty = (): Pile => ({ count: 0, light: 0, strength: 0, x: 0, y: 0 });
  const slices = Array.from({ length: SLICES }, empty);
  const greys = empty();
  for (let i = 0; i < pixels.length; i += 4) {
    const t = toneOf(pixels[i]!, pixels[i + 1]!, pixels[i + 2]!);
    const pile = t.strength < GREY ? greys : slices[Math.floor(t.hue / (360 / SLICES)) % SLICES]!;
    pile.count++;
    pile.light += t.light;
    pile.strength += t.strength;
    pile.x += t.strength * Math.cos((t.hue * Math.PI) / 180);
    pile.y += t.strength * Math.sin((t.hue * Math.PI) / 180);
  }
  const all = pixels.length / 4;
  const coloured = slices.filter((p) => p.count);
  const grey: Tone = greys.count ? { ...toneOfPile(greys), strength: 0 } : { light: 0.5, strength: 0, hue: 0 };
  // A speck of colour on a black and white cover is not its colour.
  if (all - greys.count < all * 0.04 || !coloured.length) return { main: grey, second: grey };
  const most = (by: (p: Pile) => number, from: Pile[]) => from.reduce((a, b) => (by(b) > by(a) ? b : a));
  const main = toneOfPile(most((p) => p.count * Math.sqrt(p.strength / p.count), coloured));
  const others = coloured.filter((p) => p.count > all * 0.01 && apart(toneOfPile(p).hue, main.hue) > 40);
  return { main, second: others.length ? toneOfPile(most((p) => p.strength, others)) : main };
}

/** The same colour made lighter or darker, a little at a time, until it can be read on each of `on`. */
function readable(tone: Tone, on: string[], least: number, lighter: boolean): string {
  for (let light = tone.light; light >= 0 && light <= 1; light += lighter ? 0.01 : -0.01) {
    const colour = hex({ ...tone, light });
    if (on.every((back) => contrast(colour, back) >= least)) return colour;
  }
  return lighter ? "#ffffff" : "#000000";
}

/** The colours of an album's page, as the names the stylesheet uses. Everything on it stays easy to read, whatever the cover. */
export function pageColours({ main, second }: Palette, dark: boolean): Record<string, string> {
  const strength = (most: number) => Math.min(main.strength, most);
  const back = (light: number, most: number) => hex({ light, strength: strength(most), hue: main.hue });
  const top = dark ? back(0.36, 0.1) : back(0.87, 0.07);
  const panel = dark ? back(0.25, 0.05) : back(0.95, 0.028);
  const subtle = dark ? back(0.31, 0.06) : back(0.91, 0.04);
  const box = dark ? back(0.2, 0.035) : back(0.985, 0.012);
  const backs = [top, panel, subtle, box];
  const ink = (light: number, least: number) => readable({ light, strength: strength(0.03), hue: main.hue }, backs, least, dark);
  const loud: Tone = second.strength > main.strength * 0.6 ? second : main;
  const link = readable({ light: dark ? 0.7 : 0.55, strength: loud.strength && Math.max(loud.strength, 0.1), hue: loud.hue }, backs, 4.5, dark);
  return {
    "--page-top": top,
    "--panel": panel,
    "--subtle": subtle,
    "--box": box,
    "--line": dark ? back(0.42, 0.06) : back(0.8, 0.06),
    "--line-2": dark ? back(0.34, 0.05) : back(0.86, 0.05),
    "--ink": ink(dark ? 0.95 : 0.24, 7),
    "--ink-2": ink(dark ? 0.86 : 0.38, 5.5),
    "--ink-3": ink(dark ? 0.76 : 0.48, 4.5),
    "--accent": link,
    "--accent-dark": link,
    "--button": link,
    "--on-button": contrast("#ffffff", link) >= 4.5 ? "#ffffff" : "#000000",
  };
}

/** A spine's colour, and the words' on it. */
export function spineColours({ main, second }: Palette): { back: string; ink: string } {
  const back = hex({ ...main, light: Math.min(0.92, Math.max(0.16, main.light)) });
  const lighter = contrast("#ffffff", back) > contrast("#000000", back);
  return { back, ink: readable({ ...second, light: lighter ? 0.85 : 0.35, strength: Math.min(second.strength, 0.12) }, [back], 4.5, lighter) };
}

const PLAIN_SPINES = ["#23303f", "#6b2737", "#2f4a3c", "#8a6a2f", "#3b3558", "#c9c2b2", "#1c1c1f", "#a4512f", "#35617a", "#dfe3e6"];
/** A spine's colours when its cover's can't be read: always the same for the same album. */
export function plainSpine(id: string): { back: string; ink: string } {
  let sum = 0;
  for (const c of id) sum = (sum * 31 + c.charCodeAt(0)) >>> 0;
  const back = PLAIN_SPINES[sum % PLAIN_SPINES.length]!;
  return { back, ink: contrast("#ffffff", back) > contrast("#1b1b1b", back) ? "#ffffff" : "#1b1b1b" };
}
