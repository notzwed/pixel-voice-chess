import { Chess, type Move, type Square } from "chess.js";
import type { GameResult } from "@pixel-voice-chess/shared";

export interface LocalMoveRecord {
  ply: number;
  san: string;
  uci: string;
  from: Square;
  to: Square;
  fenBefore: string;
  fenAfter: string;
  captured: boolean;
  promotion?: "q" | "r" | "b" | "n";
}

export function moveToUci(move: Move): string {
  return `${move.from}${move.to}${move.promotion ?? ""}`;
}

export function resultFromChess(chess: Chess): GameResult | null {
  if (chess.isCheckmate()) {
    const winner = chess.turn() === "w" ? "black" : "white";
    return {
      outcome: winner === "white" ? "1-0" : "0-1",
      reason: "checkmate",
      winner
    };
  }
  if (chess.isStalemate()) {
    return { outcome: "1/2-1/2", reason: "stalemate", winner: null };
  }
  if (chess.isThreefoldRepetition()) {
    return { outcome: "1/2-1/2", reason: "threefold_repetition", winner: null };
  }
  if (chess.isInsufficientMaterial()) {
    return { outcome: "1/2-1/2", reason: "insufficient_material", winner: null };
  }
  if (chess.isDrawByFiftyMoves()) {
    return { outcome: "1/2-1/2", reason: "fifty_move_rule", winner: null };
  }
  return null;
}

export function replayFen(
  records: readonly Pick<LocalMoveRecord, "uci">[],
  plies: number
): string {
  const chess = new Chess();
  for (const record of records.slice(0, plies)) {
    chess.move({
      from: record.uci.slice(0, 2),
      to: record.uci.slice(2, 4),
      ...(record.uci[4] ? { promotion: record.uci[4] } : {})
    });
  }
  return chess.fen();
}

export function uciToSan(fen: string, uci: string): string | null {
  try {
    const chess = new Chess(fen);
    return (
      chess.move({
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        ...(uci[4] ? { promotion: uci[4] } : {})
      })?.san ?? null
    );
  } catch {
    return null;
  }
}
