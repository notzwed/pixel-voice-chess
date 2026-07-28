import type {
  ChessColor,
  GameResult,
  MoveRecord,
  TimeControl
} from "@pixel-voice-chess/shared";

export interface RoomPlayer {
  name: string;
  color: ChessColor;
  tokenHash: string;
  socketId: string | null;
  connected: boolean;
  disconnectedAt: number | null;
}

export interface RoomClock {
  whiteMs: number | null;
  blackMs: number | null;
  incrementMs: number;
  activeColor: ChessColor | null;
  activeSince: number | null;
}

export interface GameRoom {
  id: string;
  phase: "waiting" | "playing" | "game_over";
  fen: string;
  pgn: string;
  turn: ChessColor;
  players: {
    white: RoomPlayer | null;
    black: RoomPlayer | null;
  };
  moves: MoveRecord[];
  timeControl: TimeControl;
  clock: RoomClock;
  drawOfferedBy: ChessColor | null;
  result: GameResult | null;
  createdAt: number;
  updatedAt: number;
  emptySince: number | null;
}
