"use client";

import { useEffect, useState } from "react";
import styles from "./DictionaryPopover.module.css";

interface DictionaryPopoverProps {
  word: string;
  onClose: () => void;
}

interface Definition {
  definition: string;
  example?: string;
}

interface Meaning {
  partOfSpeech: string;
  definitions: Definition[];
}

interface Phonetic {
  text?: string;
  audio?: string;
}

interface DictionaryEntry {
  word: string;
  phonetic?: string;
  phonetics: Phonetic[];
  meanings: Meaning[];
}

// Shapes of the two dictionary APIs we query (Free Dictionary API first,
// Wiktionary REST as fallback). Fields are optional because neither API
// guarantees every field on every entry.
interface FreeDictionaryDefinition {
  definition: string;
  example?: string;
}

interface FreeDictionaryMeaning {
  partOfSpeech?: string;
  definitions?: FreeDictionaryDefinition[];
}

interface FreeDictionaryEntry {
  word?: string;
  phonetic?: string;
  phonetics?: Phonetic[];
  meanings?: FreeDictionaryMeaning[];
}

interface WiktionaryDefinition {
  definition: string;
  examples?: string[];
}

interface WiktionaryMeaning {
  partOfSpeech?: string;
  definitions?: WiktionaryDefinition[];
}

export function DictionaryPopover({ word, onClose }: DictionaryPopoverProps) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [entry, setEntry] = useState<DictionaryEntry | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    // Clean word from punctuation and keep letters, apostrophes, and hyphens
    const cleanWord = word.replace(/[^a-zA-Z'-]/g, "").trim().toLowerCase();

    if (!cleanWord) {
      setError("Invalid word selection.");
      setLoading(false);
      return;
    }

    // Helper to strip HTML tags from Wiktionary definition strings
    const stripHtml = (htmlStr: string) => {
      if (!htmlStr) return "";
      return htmlStr.replace(/<[^>]*>/g, "").trim();
    };

    // Primary source: Free Dictionary API (dictionaryapi.dev).
    // Free, no API key, wide coverage, clean definitions, and real
    // pronunciation audio. Returns null when the word isn't covered.
    const fromFreeDictionary = async (): Promise<DictionaryEntry | null> => {
      const res = await fetch(
        `https://api.dictionaryapi.dev/api/v2/entries/en/${cleanWord}`
      );
      if (!res.ok) return null;
      const data = (await res.json()) as FreeDictionaryEntry[];
      const first = Array.isArray(data) ? data[0] : null;
      if (!first || !Array.isArray(first.meanings) || first.meanings.length === 0) {
        return null;
      }
      return {
        word: first.word || cleanWord,
        phonetic:
          first.phonetic ||
          (first.phonetics || []).find((p) => p.text)?.text,
        phonetics: (first.phonetics || []).map((p) => ({
          text: p.text,
          audio: p.audio,
        })),
        meanings: first.meanings.map((meaning) => ({
          partOfSpeech: meaning.partOfSpeech || "word",
          definitions: (meaning.definitions || []).map((def) => ({
            definition: def.definition,
            example: def.example,
          })),
        })),
      };
    };

    // Fallback source: Wiktionary REST API. Covers some newer/slang words
    // the Free Dictionary API misses (e.g. "doomscrolling").
    const fromWiktionary = async (): Promise<DictionaryEntry | null> => {
      const res = await fetch(
        `https://en.wiktionary.org/api/rest_v1/page/definition/${cleanWord}`
      );
      if (!res.ok) return null;
      const data = (await res.json()) as Record<string, WiktionaryMeaning[]>;

      // Wiktionary API returns definitions grouped by language keys (e.g. "en")
      const langKeys = Object.keys(data);
      const langData = data.en || data[langKeys[0]];

      if (!Array.isArray(langData) || langData.length === 0) return null;

      return {
        word: cleanWord,
        phonetic: undefined,
        phonetics: [],
        meanings: langData.map((meaning) => ({
          partOfSpeech: meaning.partOfSpeech || "word",
          definitions: (meaning.definitions || []).map((def) => ({
            definition: stripHtml(def.definition),
            example:
              Array.isArray(def.examples) && def.examples.length > 0
                ? stripHtml(def.examples[0])
                : undefined,
          })),
        })),
      };
    };

    (async () => {
      try {
        const foundEntry =
          (await fromFreeDictionary()) ?? (await fromWiktionary());
        if (!active) return;
        if (foundEntry) {
          setEntry(foundEntry);
        } else {
          setError("No definition found for this word.");
        }
      } catch {
        if (!active) return;
        setError("Failed to fetch definition.");
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [word]);

  const speakWordFallback = (text: string) => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 0.85; // slightly slower for clear pronunciation
      window.speechSynthesis.speak(utterance);
    }
  };

  const playPronunciation = () => {
    if (!entry) return;
    const phoneticWithAudio = entry.phonetics.find((p) => p.audio);
    if (phoneticWithAudio?.audio) {
      const audio = new Audio(phoneticWithAudio.audio);
      audio.setAttribute("playsinline", "");
      audio.play().catch(() => {
        speakWordFallback(entry.word);
      });
    } else {
      speakWordFallback(entry.word);
    }
  };

  const hasAudio = true;

  return (
    <div className={styles.overlay} onClick={onClose}>
      <div className={styles.popover} onClick={(e) => e.stopPropagation()}>
        <button className={styles.closeBtn} onClick={onClose} aria-label="Close">
          ✕
        </button>

        {loading && <div className={styles.loading}>Looking up definition…</div>}

        {error && (
          <div className={styles.errorState}>
            <h3>No Definition Found</h3>
            <p className={styles.wordLabel}>&ldquo;{word}&rdquo;</p>
            <p className={styles.errorMsg}>{error}</p>
          </div>
        )}

        {!loading && !error && entry && (
          <div className={styles.content}>
            <div className={styles.header}>
              <h2 className={styles.word}>{entry.word}</h2>
              {hasAudio && (
                <button
                  className={styles.audioBtn}
                  onClick={playPronunciation}
                  title="Listen to pronunciation"
                  aria-label="Play pronunciation"
                >
                  🔊
                </button>
              )}
            </div>

            {entry.phonetic && <p className={styles.phonetic}>{entry.phonetic}</p>}

            <div className={styles.meaningsList}>
              {entry.meanings.slice(0, 3).map((meaning, idx) => (
                <div key={idx} className={styles.meaning}>
                  <span className={styles.partOfSpeech}>{meaning.partOfSpeech}</span>
                  <ol className={styles.definitions}>
                    {meaning.definitions.slice(0, 2).map((def, dIdx) => (
                      <li key={dIdx} className={styles.definitionItem}>
                        <p className={styles.definitionText}>{def.definition}</p>
                        {def.example && (
                          <p className={styles.exampleText}>
                            Example: &ldquo;{def.example}&rdquo;
                          </p>
                        )}
                      </li>
                    ))}
                  </ol>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
