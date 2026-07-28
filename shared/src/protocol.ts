import { z } from "zod";
import {
  colorPreferenceSchema,
  playerNameSchema,
  playerTokenSchema,
  roomIdSchema,
  roomSnapshotSchema,
  timeControlSchema
} from "./game.js";
import type { RoomSnapshot } from "./game.js";

export const createRoomPayloadSchema = z.object({
  playerName: playerNameSchema,
  colorPreference: colorPreferenceSchema,
  timeControl: timeControlSchema
});
export type CreateRoomPayload = z.infer<typeof createRoomPayloadSchema>;

export const joinRoomPayloadSchema = z.object({
  roomId: roomIdSchema,
  playerName: playerNameSchema,
  reconnectToken: playerTokenSchema.optional()
});
export type JoinRoomPayload = z.infer<typeof joinRoomPayloadSchema>;

export const roomActionPayloadSchema = z.object({
  roomId: roomIdSchema,
  playerToken: playerTokenSchema
});
export type RoomActionPayload = z.infer<typeof roomActionPayloadSchema>;

export const movePayloadSchema = roomActionPayloadSchema.extend({
  uci: z.string().trim().toLowerCase().regex(/^[a-h][1-8][a-h][1-8][qrbn]?$/)
});
export type MovePayload = z.infer<typeof movePayloadSchema>;

export const drawReplyPayloadSchema = roomActionPayloadSchema.extend({
  accept: z.boolean()
});
export type DrawReplyPayload = z.infer<typeof drawReplyPayloadSchema>;

export const reactionSchema = z.enum(["nice_move", "good_game", "thanks"]);
export type Reaction = z.infer<typeof reactionSchema>;

export const reactionPayloadSchema = roomActionPayloadSchema.extend({
  reaction: reactionSchema
});
export type ReactionPayload = z.infer<typeof reactionPayloadSchema>;

export type ErrorCode =
  | "INVALID_PAYLOAD"
  | "ROOM_NOT_FOUND"
  | "ROOM_FULL"
  | "ROOM_EXPIRED"
  | "NOT_A_PLAYER"
  | "NOT_YOUR_TURN"
  | "ILLEGAL_MOVE"
  | "GAME_NOT_ACTIVE"
  | "RATE_LIMITED"
  | "DRAW_NOT_AVAILABLE"
  | "INTERNAL_ERROR";

export interface ProtocolError {
  code: ErrorCode;
  message: string;
}

export type Ack<T = undefined> =
  | ({ ok: true } & (T extends undefined ? Record<never, never> : { data: T }))
  | { ok: false; error: ProtocolError };

export interface RoomSession {
  playerToken: string;
  playerColor: "white" | "black";
  snapshot: RoomSnapshot;
}

export interface ClientToServerEvents {
  "room:create": (
    payload: CreateRoomPayload,
    callback: (response: Ack<RoomSession>) => void
  ) => void;
  "room:join": (
    payload: JoinRoomPayload,
    callback: (response: Ack<RoomSession>) => void
  ) => void;
  "room:sync": (
    payload: RoomActionPayload,
    callback: (response: Ack<{ snapshot: RoomSnapshot }>) => void
  ) => void;
  "game:move": (payload: MovePayload, callback: (response: Ack) => void) => void;
  "game:resign": (payload: RoomActionPayload, callback: (response: Ack) => void) => void;
  "draw:offer": (payload: RoomActionPayload, callback: (response: Ack) => void) => void;
  "draw:reply": (payload: DrawReplyPayload, callback: (response: Ack) => void) => void;
  "reaction:send": (payload: ReactionPayload, callback: (response: Ack) => void) => void;
}

export interface ServerToClientEvents {
  "room:state": (snapshot: RoomSnapshot) => void;
  "clock:sync": (clock: RoomSnapshot["clock"]) => void;
  "room:error": (error: ProtocolError) => void;
  "reaction:received": (payload: { from: "white" | "black"; reaction: Reaction }) => void;
}

export interface InterServerEvents {
  ping: () => void;
}

export interface SocketData {
  roomId?: string;
  playerToken?: string;
}

export { roomSnapshotSchema };
