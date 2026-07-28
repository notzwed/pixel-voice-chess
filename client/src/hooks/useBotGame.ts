import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Chess } from "chess.js";
import type { ChessColor, GamePhase, GameResult } from "@pixel-voice-chess/shared";
import type { BotGameConfig } from "../game/botConfig";
import {
  moveToUci,
  replayFen,
  resultFromChess,
  type LocalMoveRecord
} from "../chess/gameRules";
import { StockfishAdapter } from "../engine/StockfishAdapter";
import type {
  EngineAnalysis,
  EngineMoveResult,
  EngineScore
} from "../engine/types";
import { LocalExplanationProvider, scoreToCentipawns } from "../analysis/LocalExplanationProvider";
import type {
  MoveExplanation,
  MoveExplanationInput
} from "../analysis/ExplanationProvider";

interface MoveContext {
  beforeFen: string;
  afterFen: string;
  moveUci: string;
  moveSan: string;
  actor: "player" | "engine";
  engineResult?: EngineMoveResult;
}

export interface BotGameState {
  fen: string;
  liveFen: string;
  phase: GamePhase;
  playerColor: ChessColor;
  engineReady: boolean;
  botThinking: boolean;
  engineError: string | null;
  records: LocalMoveRecord[];
  viewedPly: number | null;
  lastMove: LocalMoveRecord | null;
  result: GameResult | null;
  pgn: string;
  analysis: EngineAnalysis | null;
  explanation: MoveExplanation | null;
  analyzing: boolean;
  suggestedMove: string | null;
}

function choosePlayerColor(preference: BotGameConfig["colorPreference"]): ChessColor {
  if (preference !== "random") return preference;
  const value = new Uint8Array(1);
  crypto.getRandomValues(value);
  return value[0]! % 2 === 0 ? "white" : "black";
}

function turnColor(chess: Chess): ChessColor {
  return chess.turn() === "w" ? "white" : "black";
}

function whitePerspective(score: EngineScore | null, fen: string): number | null {
  const cp = scoreToCentipawns(score);
  if (cp === null) return null;
  const turn = new Chess(fen).turn();
  return turn === "w" ? cp : -cp;
}

function analysisForWhite(
  analysis: EngineAnalysis,
  fen: string
): EngineAnalysis {
  if (new Chess(fen).turn() === "w") return analysis;
  return {
    ...analysis,
    lines: analysis.lines.map((line) => ({
      ...line,
      score: { ...line.score, value: -line.score.value }
    }))
  };
}

export function useBotGame(config: BotGameConfig): {
  state: BotGameState;
  makePlayerMove(uci: string): { ok: true } | { ok: false; message: string };
  setViewedPly(ply: number | null): void;
  resign(): void;
  restart(invertColors?: boolean): void;
  requestExplanation(kind?: "engine" | "player"): Promise<void>;
  requestAnalysis(showSuggestion?: boolean): Promise<void>;
  clearExplanation(): void;
} {
  const chessRef = useRef(new Chess());
  const engineRef = useRef<StockfishAdapter | null>(null);
  const botSearchActive = useRef(false);
  const [playerColor, setPlayerColor] = useState<ChessColor>(() =>
    choosePlayerColor(config.colorPreference)
  );
  const [liveFen, setLiveFen] = useState(chessRef.current.fen());
  const [records, setRecords] = useState<LocalMoveRecord[]>([]);
  const [viewedPly, setViewedPlyState] = useState<number | null>(null);
  const [engineReady, setEngineReady] = useState(false);
  const [botThinking, setBotThinking] = useState(false);
  const [engineError, setEngineError] = useState<string | null>(null);
  const [result, setResult] = useState<GameResult | null>(null);
  const [analysis, setAnalysis] = useState<EngineAnalysis | null>(null);
  const [explanation, setExplanation] = useState<MoveExplanation | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [suggestedMove, setSuggestedMove] = useState<string | null>(null);
  const lastEngineContext = useRef<MoveContext | null>(null);
  const lastPlayerContext = useRef<MoveContext | null>(null);

  const appendMove = useCallback(
    (uci: string, actor: "player" | "engine", engineResult?: EngineMoveResult) => {
      const chess = chessRef.current;
      const beforeFen = chess.fen();
      try {
        const move = chess.move({
          from: uci.slice(0, 2),
          to: uci.slice(2, 4),
          ...(uci[4] ? { promotion: uci[4] } : {})
        });
        if (!move) return null;
        const record: LocalMoveRecord = {
          ply: records.length + 1,
          san: move.san,
          uci: moveToUci(move),
          from: move.from,
          to: move.to,
          fenBefore: beforeFen,
          fenAfter: chess.fen(),
          captured: move.isCapture(),
          ...(move.promotion
            ? { promotion: move.promotion as "q" | "r" | "b" | "n" }
            : {})
        };
        const context: MoveContext = {
          beforeFen,
          afterFen: record.fenAfter,
          moveUci: record.uci,
          moveSan: record.san,
          actor,
          ...(engineResult ? { engineResult } : {})
        };
        if (actor === "engine") lastEngineContext.current = context;
        else lastPlayerContext.current = context;
        setRecords((current) => [...current, { ...record, ply: current.length + 1 }]);
        setLiveFen(chess.fen());
        setViewedPlyState(null);
        setAnalysis(null);
        setSuggestedMove(null);
        const gameResult = resultFromChess(chess);
        if (gameResult) setResult(gameResult);
        return record;
      } catch {
        return null;
      }
    },
    [records.length]
  );

  useEffect(() => {
    const engine = new StockfishAdapter();
    engineRef.current = engine;
    let cancelled = false;
    void engine
      .initialize()
      .then(() => engine.setDifficulty(config.difficulty))
      .then(() => {
        if (!cancelled) setEngineReady(true);
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setEngineError(
            error instanceof Error ? error.message : config.explanationLanguage === "it"
              ? "Stockfish non è stato caricato."
              : "Stockfish could not be loaded."
          );
        }
      });
    return () => {
      cancelled = true;
      engine.dispose();
      engineRef.current = null;
    };
  }, [config.difficulty]);

  useEffect(() => {
    const chess = chessRef.current;
    if (
      !engineReady ||
      result ||
      botSearchActive.current ||
      turnColor(chess) === playerColor
    ) {
      return;
    }
    const engine = engineRef.current;
    if (!engine) return;
    botSearchActive.current = true;
    setBotThinking(true);
    const position = chess.fen();
    void engine
      .getBestMove(position, {
        moveTimeMs: config.moveTimeMs
      })
      .then((engineResult) => {
        if (chessRef.current.fen() !== position) return;
        appendMove(engineResult.bestMove, "engine", engineResult);
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setEngineError(error instanceof Error ? error.message : config.explanationLanguage === "it" ? "Errore del motore." : "Engine error.");
      })
      .finally(() => {
        botSearchActive.current = false;
        setBotThinking(false);
      });
  }, [
    appendMove,
    config.moveTimeMs,
    engineReady,
    liveFen,
    playerColor,
    result
  ]);

  const makePlayerMove = useCallback(
    (uci: string): { ok: true } | { ok: false; message: string } => {
      if (result) return {
        ok: false,
        message: config.explanationLanguage === "it"
          ? "La partita è terminata."
          : "The game is over."
      };
      if (!engineReady) return {
        ok: false,
        message: config.explanationLanguage === "it"
          ? "Stockfish si sta caricando."
          : "Stockfish is still loading."
      };
      if (botThinking) return {
        ok: false,
        message: config.explanationLanguage === "it"
          ? "Attendi la mossa di Stockfish."
          : "Wait for Stockfish to move."
      };
      if (viewedPly !== null) {
        return {
          ok: false,
          message: config.explanationLanguage === "it"
            ? "Torna alla posizione corrente prima di muovere."
            : "Return to the live position before moving."
        };
      }
      if (turnColor(chessRef.current) !== playerColor) {
        return {
          ok: false,
          message: config.explanationLanguage === "it"
            ? "Non è il tuo turno."
            : "It is not your turn."
        };
      }
      const moved = appendMove(uci, "player");
      return moved
        ? { ok: true }
        : {
            ok: false,
            message: config.explanationLanguage === "it"
              ? "La mossa non è legale nella posizione corrente."
              : "That move is illegal in the current position."
          };
    },
    [appendMove, botThinking, config.explanationLanguage, engineReady, playerColor, result, viewedPly]
  );

  const setViewedPly = useCallback(
    (ply: number | null) => {
      if (ply === null || ply >= records.length) setViewedPlyState(null);
      else setViewedPlyState(Math.max(0, ply));
    },
    [records.length]
  );

  const resign = useCallback(() => {
    if (result) return;
    const winner = playerColor === "white" ? "black" : "white";
    engineRef.current?.stop();
    setResult({
      outcome: winner === "white" ? "1-0" : "0-1",
      reason: "resignation",
      winner
    });
  }, [playerColor, result]);

  const restart = useCallback(
    (invertColors = false) => {
      engineRef.current?.stop();
      chessRef.current = new Chess();
      botSearchActive.current = false;
      setRecords([]);
      setLiveFen(chessRef.current.fen());
      setViewedPlyState(null);
      setResult(null);
      setAnalysis(null);
      setExplanation(null);
      setSuggestedMove(null);
      setEngineError(null);
      lastEngineContext.current = null;
      lastPlayerContext.current = null;
      if (invertColors) {
        setPlayerColor((current) => (current === "white" ? "black" : "white"));
      }
    },
    []
  );

  const analyzeFen = useCallback(async (fen: string, multiPv: 1 | 2 | 3) => {
    const engine = engineRef.current;
    if (!engine || !engineReady) throw new Error(
      config.explanationLanguage === "it"
        ? "Stockfish non è pronto."
        : "Stockfish is not ready."
    );
    return engine.analyze(fen, { depth: 15, moveTimeMs: 850, multiPv });
  }, [engineReady]);

  const requestAnalysis = useCallback(
    async (showSuggestion = false) => {
      if (botThinking || analyzing) return;
      setAnalyzing(true);
      setEngineError(null);
      try {
        const analyzedFen = chessRef.current.fen();
        const found = await analyzeFen(analyzedFen, 3);
        setAnalysis(analysisForWhite(found, analyzedFen));
        if (showSuggestion) setSuggestedMove(found.lines[0]?.moves[0] ?? null);
      } catch (error) {
        setEngineError(error instanceof Error ? error.message : config.explanationLanguage === "it"
              ? "Analisi non disponibile."
              : "Analysis unavailable.");
      } finally {
        setAnalyzing(false);
      }
    },
    [analyzeFen, analyzing, botThinking]
  );

  const requestExplanation = useCallback(
    async (kind: "engine" | "player" = "engine") => {
      if (botThinking || analyzing) return;
      const context =
        kind === "player" ? lastPlayerContext.current : lastEngineContext.current;
      if (!context) {
        setEngineError(
          kind === "player"
            ? config.explanationLanguage === "it"
              ? "Non c'è ancora una tua mossa da analizzare."
              : "There is no player move to analyze yet."
            : config.explanationLanguage === "it"
              ? "Stockfish non ha ancora giocato una mossa."
              : "Stockfish has not played a move yet."
        );
        return;
      }
      setAnalyzing(true);
      setEngineError(null);
      try {
        const beforeResult =
          context.engineResult ??
          (await engineRef.current!.getBestMove(context.beforeFen, {
            depth: 14,
            moveTimeMs: 700
          }));
        const afterAnalysis = await analyzeFen(context.afterFen, 1);
        const afterLine = afterAnalysis.lines[0];
        const input: MoveExplanationInput = {
          beforeFen: context.beforeFen,
          afterFen: context.afterFen,
          moveUci: context.moveUci,
          moveSan: context.moveSan,
          engineResult: beforeResult,
          evaluationBefore: whitePerspective(beforeResult.score, context.beforeFen),
          evaluationAfter: afterLine
            ? whitePerspective(afterLine.score, context.afterFen)
            : null,
          language: config.explanationLanguage,
          actor: context.actor
        };
        const provider = new LocalExplanationProvider();
        setExplanation(await provider.explainMove(input));
        setAnalysis(analysisForWhite(afterAnalysis, context.afterFen));
      } catch (error) {
        setEngineError(
          error instanceof Error ? error.message : config.explanationLanguage === "it"
              ? "Spiegazione non disponibile."
              : "Explanation unavailable."
        );
      } finally {
        setAnalyzing(false);
      }
    },
    [
      analyzeFen,
      analyzing,
      botThinking,
      config.explanationLanguage
    ]
  );

  const fen = useMemo(
    () =>
      viewedPly === null
        ? liveFen
        : replayFen(records, Math.max(0, Math.min(viewedPly, records.length))),
    [liveFen, records, viewedPly]
  );
  const pgn = useMemo(() => {
    const chess = new Chess();
    for (const record of records) chess.move(record.san);
    if (result) chess.header("Result", result.outcome);
    return chess.pgn({ maxWidth: 80, newline: "\n" });
  }, [records, result]);
  const phase: GamePhase = result
    ? "GAME_OVER"
    : engineError && !engineReady
      ? "ERROR"
      : "PLAYING";

  return {
    state: {
      fen,
      liveFen,
      phase,
      playerColor,
      engineReady,
      botThinking,
      engineError,
      records,
      viewedPly,
      lastMove: records.at(-1) ?? null,
      result,
      pgn,
      analysis,
      explanation,
      analyzing,
      suggestedMove
    },
    makePlayerMove,
    setViewedPly,
    resign,
    restart,
    requestExplanation,
    requestAnalysis,
    clearExplanation: () => setExplanation(null)
  };
}
