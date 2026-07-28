import { useEffect, useRef, useState, type FormEvent } from "react";
import type {
  VoiceMoveCandidate,
  VoiceMoveParseResult
} from "@pixel-voice-chess/shared";
import { PixelIcon } from "../ui/PixelIcon";
import { useSettings } from "../../settings/SettingsContext";
import { useGameAudio } from "../../hooks/useGameAudio";
import { useLocaleText } from "../../hooks/useLocaleText";
import { WebSpeechRecognitionAdapter } from "../../voice/WebSpeechRecognitionAdapter";
import {
  ContextualVoiceMoveParser,
  resolveAmbiguityAnswer
} from "../../voice/VoiceMoveParser";
import styles from "./VoiceControls.module.css";

type VoiceUiState =
  | "inactive"
  | "listening"
  | "processing"
  | "recognized"
  | "ambiguous"
  | "invalid"
  | "permission-denied"
  | "unsupported";

interface VoiceControlsProps {
  fen: string;
  disabled?: boolean;
  compact?: boolean;
  onMove(uci: string): void;
  onIntent?(intent: "explain_last" | "best_move" | "analyze_mistake"): void;
}

function displayMove(candidate: VoiceMoveCandidate): string {
  return `${candidate.san} · ${candidate.from}→${candidate.to}`;
}

export function VoiceControls({
  fen,
  disabled = false,
  compact = false,
  onMove,
  onIntent
}: VoiceControlsProps): React.JSX.Element {
  const { settings } = useSettings();
  const l = useLocaleText();
  const playSound = useGameAudio();
  const adapterRef = useRef<WebSpeechRecognitionAdapter | null>(null);
  const onMoveRef = useRef(onMove);
  const onIntentRef = useRef(onIntent);
  const parserRef = useRef(new ContextualVoiceMoveParser());
  const [state, setState] = useState<VoiceUiState>("inactive");
  const [transcript, setTranscript] = useState("");
  const [feedback, setFeedback] = useState("");
  const [textCommand, setTextCommand] = useState("");
  const [candidates, setCandidates] = useState<VoiceMoveCandidate[]>([]);
  const candidatesRef = useRef<VoiceMoveCandidate[]>([]);

  useEffect(() => {
    candidatesRef.current = candidates;
  }, [candidates]);

  useEffect(() => {
    onMoveRef.current = onMove;
    onIntentRef.current = onIntent;
  }, [onIntent, onMove]);

  const supported = adapterRef.current?.isSupported() ?? (() => {
    const adapter = new WebSpeechRecognitionAdapter();
    adapterRef.current = adapter;
    return adapter.isSupported();
  })();

  const executeCandidate = (candidate: VoiceMoveCandidate): void => {
    setState("recognized");
    setFeedback(`${l("Mossa interpretata", "Interpreted move")}: ${displayMove(candidate)}`);
    setCandidates([]);
    playSound("recognized");
    onMoveRef.current(candidate.uci);
  };

  const handleResult = (result: VoiceMoveParseResult, spoken: string): void => {
    setTranscript(spoken);
    if (result.status === "matched") {
      executeCandidate(result.candidate);
      return;
    }
    if (result.status === "ambiguous") {
      setState("ambiguous");
      setCandidates(result.candidates);
      setFeedback(l(
        "Più mosse legali corrispondono al comando. Quale pezzo?",
        "Several legal moves match. Which piece?"
      ));
      return;
    }
    if (result.status === "intent") {
      setState("recognized");
      setFeedback(l("Richiesta di analisi riconosciuta.", "Analysis request recognized."));
      playSound("recognized");
      onIntentRef.current?.(result.intent);
      return;
    }
    setState("invalid");
    const destination = result.normalized
      .split(" ")
      .reverse()
      .find((token) => /^[a-h][1-8]$/.test(token));
    const message =
      result.reason === "game_over"
        ? l("La partita è già terminata.", "The game is already over.")
        : result.reason === "illegal_san"
          ? l("La mossa SAN non è legale in questa posizione.", "That SAN move is illegal in this position.")
          : result.reason === "no_legal_match" && destination
            ? l(
                `Nessuna mossa legale può raggiungere ${destination} con quei vincoli.`,
                `No legal move can reach ${destination} with those constraints.`
              )
            : result.reason === "empty"
              ? l("Pronuncia o scrivi una mossa.", "Say or type a move.")
              : l(
                  "Il comando non corrisponde a una mossa legale.",
                  "The command does not match a legal move."
                );
    setFeedback(message);
    playSound("invalid");
  };

  const parseCommand = (command: string): void => {
    const trimmed = command.trim().slice(0, 240);
    if (!trimmed) return;
    setState("processing");
    const activeCandidates = candidatesRef.current;
    if (activeCandidates.length > 0) {
      const resolved = resolveAmbiguityAnswer(trimmed, activeCandidates);
      if (resolved) {
        setTranscript(trimmed);
        executeCandidate(resolved);
        return;
      }
    }
    const language =
      settings.speechLanguage === "it-IT"
        ? "it"
        : settings.speechLanguage === "en-US"
          ? "en"
          : "auto";
    handleResult(parserRef.current.parse(trimmed, { fen }, language), trimmed);
  };

  useEffect(() => {
    const adapter = adapterRef.current!;
    adapter.setContinuous(settings.voiceMode === "continuous");
    const removeTranscript = adapter.onTranscript((result) => {
      setTranscript(result.text);
      if (result.isFinal) {
        parseCommand(result.text);
        if (settings.voiceMode === "push") adapter.stop();
      }
    });
    const removeError = adapter.onError((error) => {
      setState(error.code === "permission-denied" ? "permission-denied" : "invalid");
      const messages = {
        "permission-denied": l(
          "Permesso microfono negato. Abilitalo nelle impostazioni del browser.",
          "Microphone permission denied. Enable it in your browser settings."
        ),
        "no-speech": l(
          "Non è stata rilevata alcuna voce.",
          "No speech was detected."
        ),
        "audio-capture": l(
          "Microfono non disponibile o già in uso.",
          "The microphone is unavailable or already in use."
        ),
        network: l(
          "Il servizio vocale del browser non è raggiungibile.",
          "The browser speech service is unavailable."
        ),
        aborted: l("Ascolto interrotto.", "Listening stopped."),
        "not-supported": l(
          "Riconoscimento vocale non supportato.",
          "Speech recognition is not supported."
        ),
        unknown: error.message
      } as const;
      setFeedback(messages[error.code]);
      playSound("invalid");
    });
    return () => {
      removeTranscript();
      removeError();
      adapter.stop();
    };
  }, [fen, settings.language, settings.speechLanguage, settings.voiceMode]);

  const toggleListening = async (): Promise<void> => {
    const adapter = adapterRef.current!;
    if (state === "listening") {
      adapter.stop();
      setState("inactive");
      return;
    }
    if (!supported) {
      setState("unsupported");
      setFeedback(l(
        "Il browser non supporta il riconoscimento vocale.",
        "This browser does not support speech recognition."
      ));
      return;
    }
    try {
      playSound("microphone");
      setState("listening");
      setFeedback(l("Pronuncia una mossa…", "Say a move…"));
      await adapter.start(settings.speechLanguage);
    } catch {
      setState("invalid");
    }
  };

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent): void => {
      if (event.code !== settings.voiceShortcut || event.repeat) return;
      const target = event.target;
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLSelectElement ||
        target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      event.preventDefault();
      void toggleListening();
    };
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, [settings.voiceShortcut, state, supported]);

  const submitText = (event: FormEvent): void => {
    event.preventDefault();
    parseCommand(textCommand);
    setTextCommand("");
  };

  const stateLabel: Record<VoiceUiState, string> = {
    inactive: l("Microfono inattivo", "Microphone inactive"),
    listening: l("In ascolto", "Listening"),
    processing: l("Elaborazione", "Processing"),
    recognized: l("Comando riconosciuto", "Command recognized"),
    ambiguous: l("Comando ambiguo", "Ambiguous command"),
    invalid: l("Comando non valido", "Invalid command"),
    "permission-denied": l("Permesso microfono negato", "Microphone permission denied"),
    unsupported: l("Voce non supportata", "Voice unsupported")
  };

  return (
    <section
      className={`${styles.panel} ${compact ? styles.compact : ""}`}
      aria-labelledby="voice-title"
    >
      <div className={styles.heading}>
        <div>
          <span
            className="status-dot"
            data-state={state === "listening" ? "listening" : supported ? "ready" : "warning"}
          />
          <div>
            <h2 id="voice-title">{l("Controllo voce", "Voice control")}</h2>
            <p aria-live="polite">{stateLabel[state]}</p>
          </div>
        </div>
        <button
          type="button"
          className={styles.mic}
          data-listening={state === "listening"}
          onClick={() => void toggleListening()}
          disabled={disabled}
          aria-pressed={state === "listening"}
          aria-label={state === "listening"
            ? l("Ferma microfono", "Stop microphone")
            : l("Attiva microfono", "Start microphone")}
        >
          <PixelIcon name="mic" size={28} />
        </button>
      </div>

      {!compact && (
        <>
          <form className={styles.textForm} onSubmit={submitText}>
            <label className="sr-only" htmlFor="text-move">
              {l("Scrivi una mossa", "Type a move")}
            </label>
            <input
              id="text-move"
              className="pixel-input"
              value={textCommand}
              onChange={(event) => setTextCommand(event.target.value.slice(0, 240))}
              placeholder={l("es. Cavallo in f3 / Nf3", "e.g. Knight to f3 / Nf3")}
              autoComplete="off"
              disabled={disabled}
            />
            <button className="pixel-button" type="submit" disabled={disabled}>
              <PixelIcon name="keyboard" size={20} />
              {l("Esegui", "Play")}
            </button>
          </form>
          {(transcript || feedback) && (
            <div className={styles.feedback} aria-live="polite">
              {transcript && (
                <p>
                  <span>{l("Hai detto:", "You said:")}</span> “{transcript}”
                </p>
              )}
              {feedback && <p data-error={state === "invalid"}>{feedback}</p>}
            </div>
          )}
        </>
      )}

      {candidates.length > 0 && (
        <div
          className={styles.ambiguity}
          role="dialog"
          aria-label={l("Scegli la mossa", "Choose the move")}
        >
          <strong>{l("Quale pezzo?", "Which piece?")}</strong>
          {candidates.map((candidate, index) => (
            <button
              key={candidate.uci}
              type="button"
              onClick={() => executeCandidate(candidate)}
            >
              {index + 1}. {candidate.san} {l("da", "from")} {candidate.from}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
