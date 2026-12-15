/**
 * Phones and browsers do not say whether a voice is female, so it is
 * recognised by the names Google, Microsoft, Apple and Samsung give them.
 */
const FEMALE =
  /\bfemale\b|\b(heera|neerja|aashi|ananya|kavya|swara|kalpana|tanishaa|nabanita|shruti|aarohi|pallavi|gul|uzma|dhwani|sapna|sobhana|vaani|veena|isha|lekha|vani|geeta|soumya|piya|zira|aria|jenny|michelle|hazel|susan|libby|sonia|natasha|clara|samantha|karen|moira|tessa|fiona|victoria)\b|google (हिन्दी|us english)/i;
const MALE =
  /\bmale\b|\b(ravi|prabhat|rehaan|aarav|kunal|hemant|madhur|bashkar|pradeep|mohan|manohar|valluvar|salman|asad|niranjan|gagan|midhun|ojas|rishi|david|mark|george|guy|ryan|daniel|alex|fred|james|oliver|aaron|thomas)\b/i;

const codeOf = (voice: SpeechSynthesisVoice) =>
  voice.lang.replace("_", "-").toLowerCase();

export interface ChosenVoice {
  voice: SpeechSynthesisVoice | null;
  /** Raised when no female voice was found, so it sounds less deep */
  pitch: number;
}

/** The best female voice for the language, the Indian one first. */
export function chooseFemaleVoice(
  voices: SpeechSynthesisVoice[],
  language: string
): ChosenVoice {
  const wanted = language.toLowerCase();
  const exact = voices.filter((v) => codeOf(v) === wanted);
  const related = voices.filter(
    (v) => codeOf(v) !== wanted && codeOf(v).split("-")[0] === wanted.split("-")[0]
  );
  const all = [...exact, ...related];
  const female = all.find((v) => FEMALE.test(v.name));
  if (female) return { voice: female, pitch: 1 };
  const unknown = all.find((v) => !MALE.test(v.name));
  if (unknown) return { voice: unknown, pitch: 1.15 };
  return { voice: all[0] ?? null, pitch: 1.4 };
}

/** Chrome gives an empty list at first and fills it a moment later. */
export function loadVoices(): Promise<SpeechSynthesisVoice[]> {
  const synth = window.speechSynthesis;
  const ready = synth.getVoices();
  if (ready.length) return Promise.resolve(ready);
  return new Promise((resolve) => {
    const finish = () => {
      clearTimeout(timer);
      synth.removeEventListener("voiceschanged", finish);
      resolve(synth.getVoices());
    };
    const timer = setTimeout(finish, 1000);
    synth.addEventListener("voiceschanged", finish);
  });
}
