import { z } from "zod";

export const chessColorSchema = z.enum(["white", "black"]);
export type ChessColor = z.infer<typeof chessColorSchema>;

export const colorPreferenceSchema = z.enum(["white", "black", "random"]);
export type ColorPreference = z.infer<typeof colorPreferenceSchema>;

export const roomIdSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-HJ-NP-Z2-9]{8,12}$/);

export const playerTokenSchema = z.string().min(24).max(128);
export const playerNameSchema = z.string().trim().min(1).max(24);

export const timeControlSchema = z.object({
  initialMs: z.number().int().min(0).max(86_400_000).nullable(),
  incrementMs: z.number().int().min(0).max(60_000),
  label: z.string().trim().min(1).max(24)
});
export type TimeControl = z.infer<typeof timeControlSchema>;

export const TIME_CONTROLS: readonly TimeControl[] = [
  { initialMs: null, incrementMs: 0, label: "∞" },
  { initialMs: 180_000, incrementMs: 2_000, label: "3+2" },
  { initialMs: 300_000, incrementMs: 0, label: "5+0" },
  { initialMs: 300_000, incrementMs: 3_000, label: "5+3" },
  { initialMs: 600_000, incrementMs: 0, label: "10+0" },
  { initialMs: 900_000, incrementMs: 10_000, label: "15+10" }
] as const;

export const gamePhaseSchema = z.enum([
  "MENU",
  "CONFIGURING_BOT",
  "CONFIGURING_ONLINE",
  "WAITING_FOR_OPPONENT",
  "PLAYING",
  "PROMOTION_REQUIRED",
  "VOICE_AMBIGUITY",
  "PAUSED",
  "RECONNECTING",
  "GAME_OVER",
  "ERROR"
]);
export type GamePhase = z.infer<typeof gamePhaseSchema>;

export const moveRecordSchema = z.object({
  ply: z.number().int().positive(),
  color: chessColorSchema,
  san: z.string().min(1).max(16),
  uci: z.string().regex(/^[a-h][1-8][a-h][1-8][qrbn]?$/),
  from: z.string().regex(/^[a-h][1-8]$/),
  to: z.string().regex(/^[a-h][1-8]$/),
  captured: z.boolean(),
  fenAfter: z.string().min(8).max(128),
  playedAt: z.number().int().nonnegative()
});
export type MoveRecord = z.infer<typeof moveRecordSchema>;

export const playerSnapshotSchema = z.object({
  name: playerNameSchema,
  color: chessColorSchema,
  connected: z.boolean()
});
export type PlayerSnapshot = z.infer<typeof playerSnapshotSchema>;

export const clockSnapshotSchema = z.object({
  whiteMs: z.number().min(0).nullable(),
  blackMs: z.number().min(0).nullable(),
  incrementMs: z.number().int().min(0),
  activeColor: chessColorSchema.nullable(),
  activeSince: z.number().int().nonnegative().nullable(),
  serverNow: z.number().int().nonnegative()
});
export type ClockSnapshot = z.infer<typeof clockSnapshotSchema>;

export const gameResultReasonSchema = z.enum([
  "checkmate",
  "stalemate",
  "threefold_repetition",
  "fifty_move_rule",
  "insufficient_material",
  "agreement",
  "resignation",
  "timeout",
  "aborted"
]);
export type GameResultReason = z.infer<typeof gameResultReasonSchema>;

export const gameResultSchema = z.object({
  outcome: z.enum(["1-0", "0-1", "1/2-1/2"]),
  reason: gameResultReasonSchema,
  winner: chessColorSchema.nullable()
});
export type GameResult = z.infer<typeof gameResultSchema>;

export const roomSnapshotSchema = z.object({
  roomId: roomIdSchema,
  phase: z.enum(["waiting", "playing", "game_over"]),
  fen: z.string().min(8).max(128),
  pgn: z.string().max(100_000),
  turn: chessColorSchema,
  players: z.object({
    white: playerSnapshotSchema.nullable(),
    black: playerSnapshotSchema.nullable()
  }),
  moves: z.array(moveRecordSchema).max(1_000),
  clock: clockSnapshotSchema,
  drawOfferedBy: chessColorSchema.nullable(),
  result: gameResultSchema.nullable(),
  createdAt: z.number().int().nonnegative(),
  updatedAt: z.number().int().nonnegative()
});
export type RoomSnapshot = z.infer<typeof roomSnapshotSchema>;

export const engineDifficultySchema = z.number().int().min(1).max(8);
export type EngineDifficulty = z.infer<typeof engineDifficultySchema>;

export interface EngineDifficultyConfig {
  level: EngineDifficulty;
  key: string;
  approximateElo: string;
  skillLevel: number;
  depth: number;
  moveTimeMs: number;
  eloLimit?: number;
}

export const ENGINE_DIFFICULTIES: readonly EngineDifficultyConfig[] = [
  { level: 1, key: "beginner", approximateElo: "≈ 1320 (minimo UCI)", skillLevel: 0, depth: 4, moveTimeMs: 100, eloLimit: 1320 },
  { level: 2, key: "easy", approximateElo: "≈ 1400", skillLevel: 2, depth: 6, moveTimeMs: 180, eloLimit: 1400 },
  { level: 3, key: "normal", approximateElo: "≈ 1500", skillLevel: 5, depth: 8, moveTimeMs: 300, eloLimit: 1500 },
  { level: 4, key: "intermediate", approximateElo: "≈ 1700", skillLevel: 8, depth: 10, moveTimeMs: 500, eloLimit: 1700 },
  { level: 5, key: "advanced", approximateElo: "≈ 1900", skillLevel: 12, depth: 12, moveTimeMs: 750, eloLimit: 1900 },
  { level: 6, key: "expert", approximateElo: "≈ 2200", skillLevel: 16, depth: 15, moveTimeMs: 1_000, eloLimit: 2200 },
  { level: 7, key: "master", approximateElo: "≈ 2600", skillLevel: 19, depth: 18, moveTimeMs: 1_400, eloLimit: 2600 },
  { level: 8, key: "maximum", approximateElo: "Massima forza", skillLevel: 20, depth: 22, moveTimeMs: 2_000 }
] as const;

export function oppositeColor(color: ChessColor): ChessColor {
  return color === "white" ? "black" : "white";
}
