"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { chooseFemaleVoice, loadVoices } from "@/lib/ask-spendli/female-voice";

/** Speaking a question and hearing the answer, using what the phone offers. */

interface Recognition {
  lang: string;
  interimResults: boolean;
  onresult:
    | ((event: {
        results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }>;
      }) => void)
    | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  abort: () => void;
}

type RecognitionClass = new () => Recognition;

function getRecognition(): RecognitionClass | undefined {
  const w = window as unknown as {
    SpeechRecognition?: RecognitionClass;
    webkitSpeechRecognition?: RecognitionClass;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}

const PROBLEMS: Record<string, string> = {
  "not-allowed": "Please allow the microphone for Spendli, then try again.",
  "service-not-allowed": "This phone does not allow speaking here. Please type instead.",
  "no-speech": "I could not hear anything. Tap the mic and try again.",
  "audio-capture": "No microphone was found.",
  "language-not-supported": "This phone cannot listen in that language. Please type instead.",
};

export function useListening(
  language: string,
  onText: (text: string, isFinal: boolean) => void,
  onProblem: (message: string) => void
) {
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const current = useRef<Recognition | null>(null);

  const stop = useCallback(() => {
    const recognition = current.current;
    current.current = null;
    setListening(false);
    if (recognition) {
      recognition.onresult = null;
      recognition.onerror = null;
      recognition.onend = null;
      recognition.abort();
    }
  }, []);

  useEffect(() => {
    setSupported(Boolean(getRecognition()));
    return stop;
  }, [stop]);

  function start() {
    const Recognizer = getRecognition();
    if (!Recognizer) return;
    stop();
    const recognition = new Recognizer();
    recognition.lang = language;
    recognition.interimResults = true;
    recognition.onresult = (event) => {
      const parts = Array.from(event.results);
      onText(
        parts.map((p) => p[0].transcript).join(" ").trim(),
        parts.every((p) => p.isFinal)
      );
    };
    recognition.onerror = (event) => {
      if (event.error !== "aborted") {
        onProblem(PROBLEMS[event.error] ?? "Could not listen. Please type instead.");
      }
    };
    recognition.onend = () => {
      current.current = null;
      setListening(false);
    };
    current.current = recognition;
    setListening(true);
    try {
      recognition.start();
    } catch {
      stop();
    }
  }

  return { supported, listening, start, stop };
}

export function useReadAloud() {
  const [supported, setSupported] = useState(false);
  const [readingId, setReadingId] = useState<string | null>(null);
  // Goes up on every start and stop, so a late voice list cannot start old text
  const runRef = useRef(0);

  const stop = useCallback(() => {
    runRef.current += 1;
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setReadingId(null);
  }, []);

  useEffect(() => {
    const canRead = "speechSynthesis" in window;
    setSupported(canRead);
    // Asking early means the voices are ready when Listen is tapped
    if (canRead) window.speechSynthesis.getVoices();
    return stop;
  }, [stop]);

  async function read(id: string, text: string, language: string) {
    stop();
    const run = runRef.current;
    setReadingId(id);
    const voices = await loadVoices();
    if (run !== runRef.current) return;
    const speech = new SpeechSynthesisUtterance(
      // "1200 rupees" is read better than "₹1,200"
      text.replace(/₹([\d,]+)/g, (_, n: string) =>
        language.startsWith("en") ? `${n.replace(/,/g, "")} rupees` : `₹${n.replace(/,/g, "")}`
      ).replace(/•/g, "")
    );
    speech.lang = language;
    const { voice, pitch } = chooseFemaleVoice(voices, language);
    if (voice) {
      speech.voice = voice;
      speech.lang = voice.lang;
    }
    speech.pitch = pitch;
    speech.onend = () => {
      if (run === runRef.current) setReadingId(null);
    };
    speech.onerror = speech.onend;
    window.speechSynthesis.speak(speech);
  }

  return { supported, readingId, read, stop };
}
