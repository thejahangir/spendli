/** Languages for answers and for speaking. The code is also used by the phone's voice. */
export const ASK_LANGUAGES = [
  { code: "en-IN", name: "English", label: "English" },
  { code: "hi-IN", name: "Hindi", label: "हिन्दी" },
  { code: "bn-IN", name: "Bengali", label: "বাংলা" },
  { code: "te-IN", name: "Telugu", label: "తెలుగు" },
  { code: "mr-IN", name: "Marathi", label: "मराठी" },
  { code: "ta-IN", name: "Tamil", label: "தமிழ்" },
  { code: "ur-IN", name: "Urdu", label: "اردو" },
  { code: "gu-IN", name: "Gujarati", label: "ગુજરાતી" },
  { code: "kn-IN", name: "Kannada", label: "ಕನ್ನಡ" },
  { code: "ml-IN", name: "Malayalam", label: "മലയാളം" },
  { code: "pa-IN", name: "Punjabi", label: "ਪੰਜਾਬੀ" },
] as const;

export type AskLanguage = (typeof ASK_LANGUAGES)[number];

export const findLanguage = (code: unknown): AskLanguage =>
  ASK_LANGUAGES.find((l) => l.code === code) ?? ASK_LANGUAGES[0];

/** Every number in a text, whatever the script, so ₹1,200 and १,२०० are the same. */
export function readNumbers(text: string): string[] {
  const latin = text.replace(/\p{Nd}/gu, (digit) => {
    const code = digit.codePointAt(0) ?? 0;
    if (code < 128) return digit;
    // Digits of each script sit together in blocks of ten, starting at zero
    let zero = code;
    while (/\p{Nd}/u.test(String.fromCodePoint(zero - 1)) && code - zero < 9) {
      zero -= 1;
    }
    return String(code - zero);
  });
  return (latin.match(/\d[\d,]*(?:\.\d+)?/g) ?? [])
    .map((n) => n.replace(/,/g, ""))
    .sort();
}

/** A translation is only used when it kept every amount and date. */
export const hasSameNumbers = (a: string, b: string) =>
  readNumbers(a).join(" ") === readNumbers(b).join(" ");
