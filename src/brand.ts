import brandJson from "../knowledge/brand.json" with { type: "json" };

export type Lang = "hi" | "kn" | "te";
export const brand = brandJson as typeof brandJson & { languages: Lang[] };

export const LANG_NAMES: Record<Lang, string> = { hi: "Hindi", kn: "Kannada", te: "Telugu" };

/** Unicode blocks used to check that a native-language line is really in that script. */
export const LANG_SCRIPT: Record<Lang, RegExp> = {
  hi: /[ऀ-ॿ]/,
  kn: /[ಀ-೿]/,
  te: /[ఀ-౿]/,
};
