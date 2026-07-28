import { createHash, randomBytes } from "node:crypto";
import { Chess, DEFAULT_POSITION } from "chess.js";
import {
  oppositeColor,
  type ChessColor,
  type ColorPreference,
  type CreateRoomPayload,
  type GameResult,
  type JoinRoomPayload,
  type MovePayload,
  type Reaction,
  type RoomActionPayload,
  type RoomSession,
  type RoomSnapshot
} from "@pixel-voice-chess/shared";
import type { ServerConfig } from "../config.js";
import type { GameRoom, RoomPlayer } from "./model.js";
import type { GameRoomRepository } from "../rooms/GameRoomRepository.js";
import { RoomError } from "./RoomError.js";

const ROOM_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function randomRoomId(): string {
  const bytes = randomBytes(8);
  return [...bytes]
    .map((byte) => ROOM_ALPHABET[byte % ROOM_ALPHABET.length])
    .join("");
}

function randomToken(): string {
  return randomBytes(32).toString("base64url");
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("base64url");
}

function sanitizeName(name: string): string {
  const sanitized = name
    .replace(/<[^>]*>/g, "")
    .replace(/[<>&]/g, "")
    .replace(/[\p{Cc}\p{Cf}]/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 24);
  return sanitized || "Player";
}

function colorFromTurn(turn: "w" | "b"): ChessColor {
  return turn === "w" ? "white" : "black";
}

function chooseColor(preference: ColorPreference): ChessColor {
  if (preference !== "random") return preference;
  return randomBytes(1)[0]! % 2 === 0 ? "white" : "black";
}

function getGameResult(chess: Chess): GameResult | null {
  if (chess.isCheckmate()) {
    const winner = colorFromTurn(chess.turn()) === "white" ? "black" : "white";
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
  if (chess.isDraw()) {
    return { outcome: "1/2-1/2", reason: "stalemate", winner: null };
  }
  return null;
}

function rebuildPgn(moves: readonly { san: string }[], result: GameResult | null): string {
  const chess = new Chess();
  for (const move of moves) chess.move(move.san);
  if (result) chess.header("Result", result.outcome);
  return chess.pgn({ maxWidth: 80, newline: "\n" });
}

function restoreChessHistory(room: GameRoom): Chess {
  const chess = new Chess();
  for (const record of room.moves) {
    const promotion = record.uci[4];
    try {
      chess.move({
        from: record.from,
        to: record.to,
        ...(promotion ? { promotion } : {})
      });
    } catch {
      throw new RoomError("INTERNAL_ERROR", "La cronologia della stanza non è valida.");
    }
  }
  if (chess.fen() !== room.fen) {
    throw new RoomError("INTERNAL_ERROR", "La cronologia non corrisponde alla posizione.");
  }
  return chess;
}

function playerForToken(room: GameRoom, token: string): RoomPlayer | null {
  const hash = hashToken(token);
  for (const player of [room.players.white, room.players.black]) {
    if (player?.tokenHash === hash) return player;
  }
  return null;
}

function bothPlayersConnected(room: GameRoom): boolean {
  return room.players.white?.connected === true && room.players.black?.connected === true;
}

function materialCanMate(fen: string, color: ChessColor): boolean {
  const chess = new Chess(fen);
  const pieces = chess
    .board()
    .flat()
    .filter((piece) => piece && (piece.color === (color === "white" ? "w" : "b")))
    .map((piece) => piece!.type)
    .filter((piece) => piece !== "k");

  if (pieces.some((piece) => piece === "p" || piece === "r" || piece === "q")) return true;
  const bishops = pieces.filter((piece) => piece === "b").length;
  const knights = pieces.filter((piece) => piece === "n").length;
  return bishops >= 2 || (bishops >= 1 && knights >= 1) || knights >= 2;
}

export class RoomService {
  readonly #locks = new Map<string, Promise<void>>();
  readonly #expiredRooms = new Map<string, number>();

  constructor(
    private readonly repository: GameRoomRepository,
    private readonly config: Pick<ServerConfig, "roomExpirationMs" | "reconnectGraceMs">,
    private readonly now: () => number = Date.now
  ) {}

  async createRoom(payload: CreateRoomPayload, socketId: string): Promise<RoomSession> {
    let roomId = randomRoomId();
    while (await this.repository.findById(roomId)) roomId = randomRoomId();
    this.#expiredRooms.delete(roomId);

    const token = randomToken();
    const color = chooseColor(payload.colorPreference);
    const createdAt = this.now();
    const player: RoomPlayer = {
      name: sanitizeName(payload.playerName),
      color,
      tokenHash: hashToken(token),
      socketId,
      connected: true,
      disconnectedAt: null
    };
    const initialMs = payload.timeControl.initialMs;
    const room: GameRoom = {
      id: roomId,
      phase: "waiting",
      fen: DEFAULT_POSITION,
      pgn: "",
      turn: "white",
      players: {
        white: color === "white" ? player : null,
        black: color === "black" ? player : null
      },
      moves: [],
      timeControl: payload.timeControl,
      clock: {
        whiteMs: initialMs,
        blackMs: initialMs,
        incrementMs: payload.timeControl.incrementMs,
        activeColor: null,
        activeSince: null
      },
      drawOfferedBy: null,
      result: null,
      createdAt,
      updatedAt: createdAt,
      emptySince: null
    };
    await this.repository.create(room);
    return { playerToken: token, playerColor: color, snapshot: this.snapshot(room) };
  }

  async joinRoom(payload: JoinRoomPayload, socketId: string): Promise<RoomSession> {
    return this.withLock(payload.roomId, async () => {
      const room = await this.requireRoom(payload.roomId);
      const now = this.now();

      if (payload.reconnectToken) {
        const returning = playerForToken(room, payload.reconnectToken);
        if (returning) {
          returning.socketId = socketId;
          returning.connected = true;
          returning.disconnectedAt = null;
          returning.name = sanitizeName(payload.playerName);
          this.resumeIfReady(room, now);
          room.updatedAt = now;
          room.emptySince = null;
          await this.repository.update(room);
          return {
            playerToken: payload.reconnectToken,
            playerColor: returning.color,
            snapshot: this.snapshot(room)
          };
        }
      }

      if (room.phase === "game_over") {
        throw new RoomError("GAME_NOT_ACTIVE", "La partita è già terminata.");
      }

      const openColor: ChessColor | null = room.players.white
        ? room.players.black
          ? null
          : "black"
        : "white";
      if (!openColor) throw new RoomError("ROOM_FULL", "La stanza contiene già due giocatori.");

      const token = randomToken();
      const player: RoomPlayer = {
        name: sanitizeName(payload.playerName),
        color: openColor,
        tokenHash: hashToken(token),
        socketId,
        connected: true,
        disconnectedAt: null
      };
      room.players[openColor] = player;
      room.phase = "playing";
      room.updatedAt = now;
      room.emptySince = null;
      this.resumeIfReady(room, now);
      await this.repository.update(room);
      return { playerToken: token, playerColor: openColor, snapshot: this.snapshot(room) };
    });
  }

  async sync(payload: RoomActionPayload): Promise<RoomSnapshot> {
    const room = await this.requireRoom(payload.roomId);
    if (!playerForToken(room, payload.playerToken)) {
      throw new RoomError("NOT_A_PLAYER", "Token giocatore non valido.");
    }
    return this.snapshot(room);
  }

  async move(payload: MovePayload): Promise<RoomSnapshot> {
    return this.withLock(payload.roomId, async () => {
      const room = await this.requireRoom(payload.roomId);
      const player = this.requireActivePlayer(room, payload.playerToken);
      if (room.turn !== player.color) {
        throw new RoomError("NOT_YOUR_TURN", "Non è il tuo turno.");
      }
      if (!bothPlayersConnected(room)) {
        throw new RoomError("GAME_NOT_ACTIVE", "La partita è in attesa della riconnessione.");
      }

      const candidate = restoreChessHistory(room);
      const from = payload.uci.slice(0, 2);
      const to = payload.uci.slice(2, 4);
      const promotion = payload.uci[4];
      let move;
      try {
        move = candidate.move({ from, to, ...(promotion ? { promotion } : {}) });
      } catch {
        throw new RoomError("ILLEGAL_MOVE", "La mossa non è legale nella posizione corrente.");
      }
      if (!move) throw new RoomError("ILLEGAL_MOVE", "La mossa non è legale.");

      const now = this.now();
      if (this.debitClock(room, now)) {
        await this.repository.update(room);
        return this.snapshot(room);
      }

      const clockKey = player.color === "white" ? "whiteMs" : "blackMs";
      const remaining = room.clock[clockKey];
      if (remaining !== null) room.clock[clockKey] = remaining + room.clock.incrementMs;

      const uci = `${move.from}${move.to}${move.promotion ?? ""}`;
      room.moves.push({
        ply: room.moves.length + 1,
        color: player.color,
        san: move.san,
        uci,
        from: move.from,
        to: move.to,
        captured: move.isCapture(),
        fenAfter: candidate.fen(),
        playedAt: now
      });
      room.fen = candidate.fen();
      room.turn = colorFromTurn(candidate.turn());
      room.drawOfferedBy = null;
      room.updatedAt = now;
      room.result = getGameResult(candidate);
      if (room.result) {
        room.phase = "game_over";
        room.clock.activeColor = null;
        room.clock.activeSince = null;
      } else {
        room.clock.activeColor = room.turn;
        room.clock.activeSince = now;
      }
      room.pgn = rebuildPgn(room.moves, room.result);
      await this.repository.update(room);
      return this.snapshot(room);
    });
  }

  async resign(payload: RoomActionPayload): Promise<RoomSnapshot> {
    return this.finishByPlayerAction(payload, "resignation");
  }

  async offerDraw(payload: RoomActionPayload): Promise<RoomSnapshot> {
    return this.withLock(payload.roomId, async () => {
      const room = await this.requireRoom(payload.roomId);
      const player = this.requireActivePlayer(room, payload.playerToken);
      room.drawOfferedBy = player.color;
      room.updatedAt = this.now();
      await this.repository.update(room);
      return this.snapshot(room);
    });
  }

  async replyDraw(
    payload: RoomActionPayload & { accept: boolean }
  ): Promise<RoomSnapshot> {
    return this.withLock(payload.roomId, async () => {
      const room = await this.requireRoom(payload.roomId);
      const player = this.requireActivePlayer(room, payload.playerToken);
      if (!room.drawOfferedBy || room.drawOfferedBy === player.color) {
        throw new RoomError("DRAW_NOT_AVAILABLE", "Non c'è una proposta di patta avversaria.");
      }
      if (payload.accept) {
        room.result = { outcome: "1/2-1/2", reason: "agreement", winner: null };
        room.phase = "game_over";
        room.clock.activeColor = null;
        room.clock.activeSince = null;
        room.pgn = rebuildPgn(room.moves, room.result);
      }
      room.drawOfferedBy = null;
      room.updatedAt = this.now();
      await this.repository.update(room);
      return this.snapshot(room);
    });
  }

  async validateReaction(
    payload: RoomActionPayload,
    reaction: Reaction
  ): Promise<{ from: ChessColor; reaction: Reaction }> {
    const room = await this.requireRoom(payload.roomId);
    const player = playerForToken(room, payload.playerToken);
    if (!player) throw new RoomError("NOT_A_PLAYER", "Token giocatore non valido.");
    return { from: player.color, reaction };
  }

  async disconnect(socketId: string): Promise<RoomSnapshot | null> {
    const rooms = await this.repository.list();
    const found = rooms.find((room) =>
      [room.players.white, room.players.black].some((player) => player?.socketId === socketId)
    );
    if (!found) return null;

    return this.withLock(found.id, async () => {
      const room = await this.requireRoom(found.id);
      const player = [room.players.white, room.players.black].find(
        (candidate) => candidate?.socketId === socketId
      );
      if (!player) return this.snapshot(room);
      const now = this.now();
      this.debitClock(room, now);
      player.connected = false;
      player.socketId = null;
      player.disconnectedAt = now;
      room.clock.activeColor = null;
      room.clock.activeSince = null;
      room.updatedAt = now;
      if (!room.players.white?.connected && !room.players.black?.connected) {
        room.emptySince = now;
      }
      await this.repository.update(room);
      return this.snapshot(room);
    });
  }

  async tick(): Promise<RoomSnapshot[]> {
    const changed: RoomSnapshot[] = [];
    const sweepNow = this.now();
    for (const [roomId, expiredAt] of this.#expiredRooms) {
      if (sweepNow - expiredAt >= this.config.roomExpirationMs) {
        this.#expiredRooms.delete(roomId);
      }
    }
    const listedRooms = await this.repository.list();

    for (const listedRoom of listedRooms) {
      const snapshot = await this.withLock(listedRoom.id, async () => {
        const room = await this.repository.findById(listedRoom.id);
        if (!room) return null;
        const now = this.now();

        const staleWaitingRoom =
          room.phase === "waiting" &&
          !room.players.white?.connected &&
          !room.players.black?.connected &&
          now - room.createdAt >= this.config.roomExpirationMs;
        const staleFinishedRoom =
          room.phase === "game_over" &&
          now - room.updatedAt >= this.config.roomExpirationMs;
        if (
          staleWaitingRoom ||
          staleFinishedRoom ||
          (room.emptySince !== null &&
            now - room.emptySince >= this.config.roomExpirationMs)
        ) {
          await this.expireRoom(room.id, now);
          return null;
        }

        const disconnectedTooLong = [room.players.white, room.players.black].some(
          (player) =>
            player?.disconnectedAt !== null &&
            player?.disconnectedAt !== undefined &&
            now - player.disconnectedAt >= this.config.reconnectGraceMs
        );
        if (disconnectedTooLong) {
          if (room.phase === "waiting") {
            await this.expireRoom(room.id, now);
            return null;
          }
          if (room.phase === "playing") {
            const connected = [room.players.white, room.players.black].filter(
              (player): player is RoomPlayer => player?.connected === true
            );
            if (connected.length === 1) {
              const winner = connected[0]!.color;
              room.result = {
                outcome: winner === "white" ? "1-0" : "0-1",
                reason: "resignation",
                winner
              };
            } else {
              room.result = {
                outcome: "1/2-1/2",
                reason: "aborted",
                winner: null
              };
            }
            room.phase = "game_over";
            room.clock.activeColor = null;
            room.clock.activeSince = null;
            room.updatedAt = now;
            room.pgn = rebuildPgn(room.moves, room.result);
            await this.repository.update(room);
            return this.snapshot(room);
          }
        }

        if (
          room.phase === "playing" &&
          room.clock.activeSince !== null &&
          room.clock.activeColor !== null &&
          this.debitClock(room, now)
        ) {
          await this.repository.update(room);
          return this.snapshot(room);
        }
        return null;
      });
      if (snapshot) changed.push(snapshot);
    }
    return changed;
  }

  async getSnapshot(roomId: string): Promise<RoomSnapshot> {
    return this.snapshot(await this.requireRoom(roomId));
  }

  private async finishByPlayerAction(
    payload: RoomActionPayload,
    reason: "resignation"
  ): Promise<RoomSnapshot> {
    return this.withLock(payload.roomId, async () => {
      const room = await this.requireRoom(payload.roomId);
      const player = this.requireActivePlayer(room, payload.playerToken);
      const winner = oppositeColor(player.color);
      room.result = {
        outcome: winner === "white" ? "1-0" : "0-1",
        reason,
        winner
      };
      room.phase = "game_over";
      room.clock.activeColor = null;
      room.clock.activeSince = null;
      room.updatedAt = this.now();
      room.pgn = rebuildPgn(room.moves, room.result);
      await this.repository.update(room);
      return this.snapshot(room);
    });
  }

  private requireActivePlayer(room: GameRoom, token: string): RoomPlayer {
    if (room.phase !== "playing" || room.result) {
      throw new RoomError("GAME_NOT_ACTIVE", "La partita non è attiva.");
    }
    const player = playerForToken(room, token);
    if (!player) throw new RoomError("NOT_A_PLAYER", "Token giocatore non valido.");
    return player;
  }

  private debitClock(room: GameRoom, now: number): boolean {
    const { activeSince, activeColor } = room.clock;
    if (activeSince === null || activeColor === null) return false;
    const key = activeColor === "white" ? "whiteMs" : "blackMs";
    const previous = room.clock[key];
    if (previous === null) return false;
    const remaining = Math.max(0, previous - Math.max(0, now - activeSince));
    room.clock[key] = remaining;
    room.clock.activeSince = now;
    if (remaining > 0) return false;

    const winner = oppositeColor(activeColor);
    const canMate = materialCanMate(room.fen, winner);
    room.result = canMate
      ? {
          outcome: winner === "white" ? "1-0" : "0-1",
          reason: "timeout",
          winner
        }
      : { outcome: "1/2-1/2", reason: "insufficient_material", winner: null };
    room.phase = "game_over";
    room.clock.activeColor = null;
    room.clock.activeSince = null;
    room.updatedAt = now;
    room.pgn = rebuildPgn(room.moves, room.result);
    return true;
  }

  private resumeIfReady(room: GameRoom, now: number): void {
    if (room.phase === "playing" && !room.result && bothPlayersConnected(room)) {
      room.clock.activeColor = room.turn;
      room.clock.activeSince = now;
    }
  }

  private async requireRoom(roomId: string): Promise<GameRoom> {
    const room = await this.repository.findById(roomId);
    if (!room && this.#expiredRooms.has(roomId)) {
      throw new RoomError("ROOM_EXPIRED", "La stanza è scaduta.");
    }
    if (!room) throw new RoomError("ROOM_NOT_FOUND", "Stanza inesistente.");
    return room;
  }

  private async expireRoom(roomId: string, now: number): Promise<void> {
    this.#expiredRooms.set(roomId, now);
    await this.repository.delete(roomId);
  }

  private snapshot(room: GameRoom): RoomSnapshot {
    return {
      roomId: room.id,
      phase: room.phase,
      fen: room.fen,
      pgn: room.pgn,
      turn: room.turn,
      players: {
        white: room.players.white
          ? {
              name: room.players.white.name,
              color: "white",
              connected: room.players.white.connected
            }
          : null,
        black: room.players.black
          ? {
              name: room.players.black.name,
              color: "black",
              connected: room.players.black.connected
            }
          : null
      },
      moves: room.moves,
      clock: {
        whiteMs: room.clock.whiteMs,
        blackMs: room.clock.blackMs,
        incrementMs: room.clock.incrementMs,
        activeColor: room.clock.activeColor,
        activeSince: room.clock.activeSince,
        serverNow: this.now()
      },
      drawOfferedBy: room.drawOfferedBy,
      result: room.result,
      createdAt: room.createdAt,
      updatedAt: room.updatedAt
    };
  }

  private async withLock<T>(roomId: string, operation: () => Promise<T>): Promise<T> {
    const previous = this.#locks.get(roomId) ?? Promise.resolve();
    let release = (): void => {};
    const current = new Promise<void>((resolve) => {
      release = resolve;
    });
    const queued = previous.then(() => current);
    this.#locks.set(roomId, queued);
    await previous;
    try {
      return await operation();
    } finally {
      release();
      if (this.#locks.get(roomId) === queued) this.#locks.delete(roomId);
    }
  }
}
