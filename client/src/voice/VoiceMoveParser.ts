import { Chess, type Move, type PieceSymbol, type Square } from "chess.js";
import type {
  ChessPosition,
  VoiceLanguage,
  VoiceMoveCandidate,
  VoiceMoveParseResult,
  VoiceMoveParser
} from "@pixel-voice-chess/shared";

const fileAliases: Record<string, string> = {
  a: "a",
  alpha: "a",
  b: "b",
  bi: "b",
  bee: "b",
  bravo: "b",
  c: "c",
  ci: "c",
  see: "c",
  charlie: "c",
  d: "d",
  di: "d",
  dee: "d",
  delta: "d",
  e: "e",
  echo: "e",
  f: "f",
  effe: "f",
  ef: "f",
  foxtrot: "f",
  g: "g",
  gi: "g",
  gee: "g",
  golf: "g",
  h: "h",
  acca: "h",
  aitch: "h",
  hotel: "h"
};

const rankAliases: Record<string, string> = {
  "1": "1",
  uno: "1",
  one: "1",
  primo: "1",
  first: "1",
  "2": "2",
  due: "2",
  two: "2",
  secondo: "2",
  second: "2",
  "3": "3",
  tre: "3",
  three: "3",
  terzo: "3",
  third: "3",
  "4": "4",
  quattro: "4",
  four: "4",
  quarto: "4",
  fourth: "4",
  "5": "5",
  cinque: "5",
  five: "5",
  "6": "6",
  sei: "6",
  six: "6",
  "7": "7",
  sette: "7",
  seven: "7",
  "8": "8",
  otto: "8",
  eight: "8"
};

const pieceAliases: Record<string, PieceSymbol> = {
  re: "k",
  king: "k",
  regina: "q",
  donna: "q",
  queen: "q",
  torre: "r",
  rook: "r",
  alfiere: "b",
  bishop: "b",
  cavallo: "n",
  knight: "n",
  horse: "n",
  pedone: "p",
  pawn: "p"
};

const promotionAliases: Record<string, "q" | "r" | "b" | "n"> = {
  regina: "q",
  donna: "q",
  queen: "q",
  torre: "r",
  rook: "r",
  alfiere: "b",
  bishop: "b",
  cavallo: "n",
  knight: "n",
  horse: "n"
};

const captureWords = new Set([
  "prende",
  "cattura",
  "mangia",
  "takes",
  "captures",
  "capture",
  "x"
]);
const originWords = new Set(["da", "from"]);
const removableWords = new Set([
  "lettera",
  "numero",
  "number",
  "square",
  "casella",
  "muovi",
  "move",
  "vai",
  "go",
  "in",
  "to",
  "a",
  "il",
  "the"
]);

interface ParsedTerms {
  piece: PieceSymbol | null;
  origin: Square | null;
  originFile: string | null;
  destination: Square | null;
  capture: boolean;
  promotion: "q" | "r" | "b" | "n" | null;
}

function stripText(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[’']/g, " ")
    .replace(/[^a-z0-9+\-\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeVoiceText(text: string): string {
  const stripped = stripText(text)
    .replace(/\b(?:lettera|numero|number)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!stripped) return "";
  const rawTokens = stripped.split(" ");
  const tokens: string[] = [];
  for (let index = 0; index < rawTokens.length; index += 1) {
    const token = rawTokens[index]!;
    const direct = token.match(/^([a-h])([1-8])$/);
    if (direct) {
      tokens.push(`${direct[1]}${direct[2]}`);
      continue;
    }
    if (token === "lettera" || token === "numero" || token === "number") continue;
    const file = fileAliases[token];
    const next = rawTokens[index + 1];
    const rank = next ? rankAliases[next] : undefined;
    if (file && rank) {
      tokens.push(`${file}${rank}`);
      index += 1;
      continue;
    }
    tokens.push(rankAliases[token] ?? token);
  }
  return tokens.join(" ");
}

function toCandidate(move: Move): VoiceMoveCandidate {
  return {
    uci: `${move.from}${move.to}${move.promotion ?? ""}`,
    san: move.san,
    from: move.from,
    to: move.to,
    piece: move.piece,
    ...(move.promotion
      ? { promotion: move.promotion as "q" | "r" | "b" | "n" }
      : {})
  };
}

function tryDirectMove(chess: Chess, raw: string, normalized: string): Move | null {
  const compact = normalized.replace(/\s+/g, "");
  if (/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(compact)) {
    try {
      return (
        chess.move({
          from: compact.slice(0, 2),
          to: compact.slice(2, 4),
          ...(compact[4] ? { promotion: compact[4] } : {})
        }) ?? null
      );
    } catch {
      return null;
    }
  }

  const san = raw
    .trim()
    .replace(/[–—]/g, "-")
    .replace(/\s+/g, "")
    .replace(/^0-0-0$/i, "O-O-O")
    .replace(/^0-0$/i, "O-O");
  if (!/^(?:O-O(?:-O)?|[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](?:=[QRBN])?[+#]?)$/i.test(san)) {
    return null;
  }
  try {
    return chess.move(san, { strict: false }) ?? null;
  } catch {
    return null;
  }
}

function specialIntent(normalized: string): VoiceMoveParseResult | null {
  if (
    /\b(perche|spiega|spiegami|why|explain)\b/.test(normalized) &&
    /\b(mossa|move|fatto|play|played)\b/.test(normalized)
  ) {
    return { status: "intent", normalized, intent: "explain_last" };
  }
  if (
    /\b(mossa migliore|best move|migliore mossa)\b/.test(normalized)
  ) {
    return { status: "intent", normalized, intent: "best_move" };
  }
  if (
    /\b(errore|sbagliato|mistake|blunder)\b/.test(normalized)
  ) {
    return { status: "intent", normalized, intent: "analyze_mistake" };
  }
  return null;
}

function castleSide(normalized: string): "king" | "queen" | null {
  if (
    /\b(arrocco corto|castle kingside|kingside castle|castle short|short castle)\b/.test(
      normalized
    )
  ) {
    return "king";
  }
  if (
    /\b(arrocco lungo|castle queenside|queenside castle|castle long|long castle)\b/.test(
      normalized
    )
  ) {
    return "queen";
  }
  return null;
}

function extractTerms(normalized: string): ParsedTerms {
  const tokens = normalized.split(" ").filter(Boolean);
  const coordinates = tokens
    .map((token, index) => ({ token, index }))
    .filter(({ token }) => /^[a-h][1-8]$/.test(token));
  const piece = tokens.map((token) => pieceAliases[token]).find(Boolean) ?? null;
  const captureIndex = tokens.findIndex((token) => captureWords.has(token));
  const originMarkerIndex = tokens.findIndex((token) => originWords.has(token));

  let origin: Square | null = null;
  let destination: Square | null = null;
  if (coordinates.length >= 2) {
    origin = coordinates[0]!.token as Square;
    destination = coordinates.at(-1)!.token as Square;
  } else if (coordinates.length === 1) {
    const coordinate = coordinates[0]!;
    if (originMarkerIndex >= 0 && coordinate.index > originMarkerIndex) origin = coordinate.token as Square;
    else destination = coordinate.token as Square;
  }

  let originFile: string | null = null;
  if (piece === "p" && captureIndex > 0) {
    for (let index = captureIndex - 1; index >= 0; index -= 1) {
      const token = tokens[index]!;
      if (pieceAliases[token]) break;
      const file = fileAliases[token];
      if (file) {
        originFile = file;
        break;
      }
    }
  }

  const promotionMarker = tokens.findIndex((token) =>
    ["promuovi", "promozione", "promote", "promotion"].includes(token)
  );
  let promotion: ParsedTerms["promotion"] = null;
  if (promotionMarker >= 0) {
    for (let index = promotionMarker + 1; index < tokens.length; index += 1) {
      const mapped = promotionAliases[tokens[index]!];
      if (mapped) {
        promotion = mapped;
        break;
      }
    }
  }

  return {
    piece,
    origin,
    originFile,
    destination,
    capture: captureIndex >= 0,
    promotion
  };
}

function languageAllowsPiece(
  normalized: string,
  language: VoiceLanguage
): boolean {
  void language;
  return normalized.length <= 240;
}

export class ContextualVoiceMoveParser implements VoiceMoveParser {
  parse(
    transcript: string,
    position: ChessPosition,
    language: VoiceLanguage
  ): VoiceMoveParseResult {
    const normalized = normalizeVoiceText(transcript);
    if (!normalized) return { status: "invalid", normalized, reason: "empty" };
    if (!languageAllowsPiece(normalized, language)) {
      return { status: "invalid", normalized, reason: "unrecognized" };
    }

    const intent = specialIntent(normalized);
    if (intent) return intent;

    let chess: Chess;
    try {
      chess = new Chess(position.fen);
    } catch {
      return {
        status: "invalid",
        normalized,
        reason: "unrecognized",
        details: "Invalid position"
      };
    }
    if (chess.isGameOver()) {
      return { status: "invalid", normalized, reason: "game_over" };
    }

    const castle = castleSide(normalized);
    if (castle) {
      const moves = chess
        .moves({ verbose: true })
        .filter((move) => move.flags.includes(castle === "king" ? "k" : "q"));
      if (moves.length === 1) {
        return {
          status: "matched",
          normalized,
          candidate: toCandidate(moves[0]!),
          confidence: "exact"
        };
      }
      return { status: "invalid", normalized, reason: "no_legal_match" };
    }

    const directChess = new Chess(position.fen);
    const direct = tryDirectMove(directChess, transcript, normalized);
    if (direct) {
      return {
        status: "matched",
        normalized,
        candidate: toCandidate(direct),
        confidence: "exact"
      };
    }

    const terms = extractTerms(normalized);
    if (
      !terms.piece &&
      !terms.origin &&
      !terms.destination &&
      !terms.promotion
    ) {
      const looksLikeSan = /^[kqrbn]?[a-h]?[1-9x]+/i.test(normalized.replace(/\s/g, ""));
      return {
        status: "invalid",
        normalized,
        reason: looksLikeSan ? "illegal_san" : "unrecognized"
      };
    }

    const legal = chess.moves({ verbose: true }).filter((move) => {
      if (terms.piece && move.piece !== terms.piece) return false;
      if (terms.origin && move.from !== terms.origin) return false;
      if (terms.originFile && !move.from.startsWith(terms.originFile)) return false;
      if (terms.destination && move.to !== terms.destination) return false;
      if (terms.capture && !move.isCapture()) return false;
      if (terms.promotion && move.promotion !== terms.promotion) return false;
      if (terms.promotion === null && move.promotion && !/\b(promuovi|promote|promozione)\b/.test(normalized)) {
        return move.promotion === "q";
      }
      return true;
    });

    if (legal.length === 1) {
      return {
        status: "matched",
        normalized,
        candidate: toCandidate(legal[0]!),
        confidence: "contextual"
      };
    }
    if (legal.length > 1) {
      return {
        status: "ambiguous",
        normalized,
        candidates: legal.map(toCandidate),
        messageKey: "choose_origin"
      };
    }
    return {
      status: "invalid",
      normalized,
      reason: "no_legal_match",
      details: terms.destination
        ? `No legal move reaches ${terms.destination}`
        : "No legal move matches every spoken constraint"
    };
  }
}

export function resolveAmbiguityAnswer(
  answer: string,
  candidates: readonly VoiceMoveCandidate[]
): VoiceMoveCandidate | null {
  const normalized = normalizeVoiceText(answer);
  if (/^(il )?(primo|first|1)$/.test(normalized)) return candidates[0] ?? null;
  if (/^(il )?(secondo|second|2)$/.test(normalized)) return candidates[1] ?? null;
  const origin = normalized.split(" ").find((token) => /^[a-h][1-8]$/.test(token));
  if (!origin) return null;
  const matches = candidates.filter((candidate) => candidate.from === origin);
  return matches.length === 1 ? matches[0]! : null;
}

export function commandContainsOnlyFillers(command: string): boolean {
  const tokens = normalizeVoiceText(command).split(" ").filter(Boolean);
  return tokens.length > 0 && tokens.every((token) => removableWords.has(token));
}
