export type InterfaceLanguage = "it" | "en";
export type SpeechLanguage = "it-IT" | "en-US" | "auto";
export type VoiceLanguage = "it" | "en" | "auto";

export interface SpeechTranscript {
  text: string;
  isFinal: boolean;
  confidence: number | null;
}

export type SpeechErrorCode =
  | "not-supported"
  | "permission-denied"
  | "no-speech"
  | "audio-capture"
  | "network"
  | "aborted"
  | "unknown";

export interface SpeechError {
  code: SpeechErrorCode;
  message: string;
}

export interface ChessPosition {
  fen: string;
}

export interface VoiceMoveCandidate {
  uci: string;
  san: string;
  from: string;
  to: string;
  piece: "p" | "n" | "b" | "r" | "q" | "k";
  promotion?: "q" | "r" | "b" | "n";
}

export type VoiceMoveParseResult =
  | {
      status: "matched";
      normalized: string;
      candidate: VoiceMoveCandidate;
      confidence: "exact" | "contextual";
    }
  | {
      status: "ambiguous";
      normalized: string;
      candidates: VoiceMoveCandidate[];
      messageKey: "choose_origin";
    }
  | {
      status: "invalid";
      normalized: string;
      reason:
        | "empty"
        | "unrecognized"
        | "no_legal_match"
        | "illegal_san"
        | "game_over";
      details?: string;
    }
  | {
      status: "intent";
      normalized: string;
      intent: "explain_last" | "best_move" | "analyze_mistake";
    };

export interface SpeechRecognitionAdapter {
  isSupported(): boolean;
  start(language: SpeechLanguage): Promise<void>;
  stop(): void;
  onTranscript(callback: (result: SpeechTranscript) => void): () => void;
  onError(callback: (error: SpeechError) => void): () => void;
}

export interface VoiceMoveParser {
  parse(
    transcript: string,
    position: ChessPosition,
    language: VoiceLanguage
  ): VoiceMoveParseResult;
}
