import type {
  SpeechError,
  SpeechLanguage,
  SpeechRecognitionAdapter,
  SpeechTranscript
} from "@pixel-voice-chess/shared";

interface BrowserSpeechRecognitionEvent {
  resultIndex: number;
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string; confidence: number };
  }>;
}

interface BrowserSpeechRecognitionErrorEvent {
  error: string;
  message?: string;
}

interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: ((event: BrowserSpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

type BrowserSpeechRecognitionConstructor = new () => BrowserSpeechRecognition;

interface SpeechWindow extends Window {
  SpeechRecognition?: BrowserSpeechRecognitionConstructor;
  webkitSpeechRecognition?: BrowserSpeechRecognitionConstructor;
}

function getConstructor(): BrowserSpeechRecognitionConstructor | null {
  if (typeof window === "undefined") return null;
  const speechWindow = window as SpeechWindow;
  return speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition ?? null;
}

function mapError(event: BrowserSpeechRecognitionErrorEvent): SpeechError {
  const code = (() => {
    switch (event.error) {
      case "not-allowed":
      case "service-not-allowed":
        return "permission-denied";
      case "no-speech":
        return "no-speech";
      case "audio-capture":
        return "audio-capture";
      case "network":
        return "network";
      case "aborted":
        return "aborted";
      default:
        return "unknown";
    }
  })();
  return {
    code,
    message: event.message || event.error || "Speech recognition error"
  };
}

export class WebSpeechRecognitionAdapter implements SpeechRecognitionAdapter {
  readonly #transcriptListeners = new Set<(result: SpeechTranscript) => void>();
  readonly #errorListeners = new Set<(error: SpeechError) => void>();
  #recognition: BrowserSpeechRecognition | null = null;
  #continuous = false;
  #manuallyStopped = true;
  #lastLanguage: SpeechLanguage = "auto";

  isSupported(): boolean {
    return getConstructor() !== null;
  }

  setContinuous(enabled: boolean): void {
    this.#continuous = enabled;
    if (this.#recognition) this.#recognition.continuous = enabled;
  }

  async start(language: SpeechLanguage): Promise<void> {
    const Constructor = getConstructor();
    if (!Constructor) {
      this.emitError({
        code: "not-supported",
        message: "Speech recognition is not supported by this browser."
      });
      throw new Error("Speech recognition is not supported");
    }

    this.stop();
    const recognition = new Constructor();
    this.#recognition = recognition;
    this.#manuallyStopped = false;
    this.#lastLanguage = language;
    recognition.lang = this.resolveLanguage(language);
    recognition.continuous = this.#continuous;
    recognition.interimResults = true;
    recognition.maxAlternatives = 3;
    recognition.onresult = (event) => {
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const result = event.results[index];
        const alternative = result?.[0];
        if (!result || !alternative) continue;
        this.emitTranscript({
          text: alternative.transcript.trim().slice(0, 240),
          isFinal: result.isFinal,
          confidence: Number.isFinite(alternative.confidence)
            ? alternative.confidence
            : null
        });
      }
    };
    recognition.onerror = (event) => this.emitError(mapError(event));
    recognition.onend = () => {
      if (this.#continuous && !this.#manuallyStopped) {
        try {
          recognition.start();
        } catch {
          this.emitError({ code: "unknown", message: "Unable to restart listening." });
        }
      }
    };

    try {
      recognition.start();
    } catch (error) {
      this.#recognition = null;
      const speechError: SpeechError = {
        code: "unknown",
        message: error instanceof Error ? error.message : "Unable to start microphone."
      };
      this.emitError(speechError);
      throw error;
    }
  }

  stop(): void {
    this.#manuallyStopped = true;
    if (!this.#recognition) return;
    this.#recognition.onend = null;
    try {
      this.#recognition.stop();
    } catch {
      this.#recognition.abort();
    }
    this.#recognition = null;
  }

  onTranscript(callback: (result: SpeechTranscript) => void): () => void {
    this.#transcriptListeners.add(callback);
    return () => this.#transcriptListeners.delete(callback);
  }

  onError(callback: (error: SpeechError) => void): () => void {
    this.#errorListeners.add(callback);
    return () => this.#errorListeners.delete(callback);
  }

  get activeLanguage(): SpeechLanguage {
    return this.#lastLanguage;
  }

  private resolveLanguage(language: SpeechLanguage): string {
    if (language !== "auto") return language;
    return navigator.language.toLowerCase().startsWith("en") ? "en-US" : "it-IT";
  }

  private emitTranscript(result: SpeechTranscript): void {
    for (const listener of this.#transcriptListeners) listener(result);
  }

  private emitError(error: SpeechError): void {
    for (const listener of this.#errorListeners) listener(error);
  }
}
