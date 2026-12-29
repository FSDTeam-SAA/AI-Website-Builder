"use client";
import { useEffect, useRef, useState } from "react";

type Recognition = {
  lang: string; interimResults: boolean; continuous: boolean;
  start: () => void; stop: () => void; abort: () => void;
  onresult: ((event: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((event: { error: string }) => void) | null;
};
type VoiceWindow = Window & { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };

/** Turns speech into text with the browser's own recognition. The owner always sees the words before sending them. */
export function useVoice(onText: (text: string) => void, onError: (message: string) => void) {
  const [listening, setListening] = useState(false);
  const [supported, setSupported] = useState(false);
  const active = useRef<Recognition | null>(null);
  useEffect(() => {
    const browser = window as VoiceWindow;
    setSupported(!!(browser.SpeechRecognition || browser.webkitSpeechRecognition));
    return () => active.current?.abort();
  }, []);
  function toggle() {
    if (active.current) { active.current.stop(); return; }
    const browser = window as VoiceWindow, Voice = browser.SpeechRecognition || browser.webkitSpeechRecognition;
    if (!Voice) return;
    const voice = new Voice();
    // People speak their own language to Kora, whatever language the website uses.
    voice.lang = navigator.language || "en-US";
    voice.interimResults = false;
    voice.continuous = true;
    voice.onresult = (event) => {
      let said = "";
      for (let i = event.resultIndex; i < event.results.length; i++) if (event.results[i].isFinal) said += event.results[i][0].transcript;
      if (said.trim()) onText(said.trim());
    };
    voice.onerror = (event) => {
      if (event.error === "not-allowed" || event.error === "service-not-allowed") onError("Allow the microphone in your browser to talk to Kora.");
      else if (event.error !== "aborted" && event.error !== "no-speech") onError("I couldn't hear that. Please try again, or type it.");
    };
    voice.onend = () => { active.current = null; setListening(false); };
    active.current = voice;
    try { voice.start(); setListening(true); } catch { active.current = null; }
  }
  return { supported, listening, toggle };
}
