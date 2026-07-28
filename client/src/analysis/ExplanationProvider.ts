import type { InterfaceLanguage } from "@pixel-voice-chess/shared";
import type { EngineAnalysis, EngineMoveResult } from "../engine/types";

export type MoveQuality = "best" | "good" | "inaccuracy" | "mistake" | "blunder";

export interface MoveExplanationInput {
  beforeFen: string;
  afterFen: string;
  moveUci: string;
  moveSan: string;
  engineResult: EngineMoveResult | EngineAnalysis;
  evaluationBefore: number | null;
  evaluationAfter: number | null;
  language: InterfaceLanguage;
  actor: "player" | "engine";
}

export interface MoveExplanation {
  title: string;
  summary: string;
  details: string[];
  quality: MoveQuality;
  evaluationDelta: number | null;
  depth: number;
  principalVariation: string[];
}

export interface ExplanationProvider {
  explainMove(input: MoveExplanationInput): Promise<MoveExplanation>;
}
