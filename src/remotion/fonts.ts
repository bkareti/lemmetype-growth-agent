import { continueRender, delayRender, staticFile } from "remotion";

const FACES: Array<[string, string, string]> = [
  ["Inter", "inter-latin-400-normal.woff2", "400"],
  ["Inter", "inter-latin-600-normal.woff2", "600"],
  ["Inter", "inter-latin-800-normal.woff2", "800"],
  ["Noto Sans Devanagari", "noto-sans-devanagari-devanagari-400-normal.woff2", "400"],
  ["Noto Sans Devanagari", "noto-sans-devanagari-devanagari-700-normal.woff2", "700"],
  ["Noto Sans Kannada", "noto-sans-kannada-kannada-400-normal.woff2", "400"],
  ["Noto Sans Kannada", "noto-sans-kannada-kannada-700-normal.woff2", "700"],
  ["Noto Sans Telugu", "noto-sans-telugu-telugu-400-normal.woff2", "400"],
  ["Noto Sans Telugu", "noto-sans-telugu-telugu-700-normal.woff2", "700"],
];

let loaded = false;
export function loadFonts(): void {
  if (loaded || typeof document === "undefined") return;
  loaded = true;
  const handle = delayRender("fonts");
  Promise.all(
    FACES.map(([family, file, weight]) => {
      const face = new FontFace(family, `url(${staticFile(`fonts/${file}`)})`, { weight });
      document.fonts.add(face);
      return face.load();
    }),
  )
    .then(() => continueRender(handle))
    .catch((e) => {
      console.error(e);
      continueRender(handle);
    });
}
