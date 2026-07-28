import type { EngineDifficulty } from "@pixel-voice-chess/shared";

export interface EngineSearchOptions {
  depth?: number;
  moveTimeMs?: number;
}

export interface AnalysisOptions extends EngineSearchOptions {
  multiPv?: 1 | 2 | 3;
}

export interface EngineScore {
  type: "cp" | "mate";
  value: number;
}

export interface PrincipalVariation {
  rank: number;
  depth: number;
  score: EngineScore;
  moves: string[];
}

export interface EngineMoveResult {
  bestMove: string;
  ponder: string | null;
  depth: number;
  score: EngineScore | null;
  principalVariation: string[];
}

export interface EngineAnalysis {
  depth: number;
  lines: PrincipalVariation[];
}

export interface ChessEngineAdapter {
  initialize(): Promise<void>;
  setDifficulty(level: EngineDifficulty): Promise<void>;
  getBestMove(fen: string, options: EngineSearchOptions): Promise<EngineMoveResult>;
  analyze(fen: string, options: AnalysisOptions): Promise<EngineAnalysis>;
  stop(): void;
  dispose(): void;
}

export interface EngineWorker {
  postMessage(message: string): void;
  terminate(): void;
  addEventListener(
    type: "message",
    listener: (event: MessageEvent<unknown>) => void
  ): void;
  addEventListener(type: "error", listener: (event: ErrorEvent) => void): void;
  removeEventListener(
    type: "message",
    listener: (event: MessageEvent<unknown>) => void
  ): void;
  removeEventListener(type: "error", listener: (event: ErrorEvent) => void): void;
}
