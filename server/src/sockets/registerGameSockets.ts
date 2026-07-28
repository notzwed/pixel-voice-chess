import type { Server } from "socket.io";
import {
  createRoomPayloadSchema,
  drawReplyPayloadSchema,
  joinRoomPayloadSchema,
  movePayloadSchema,
  reactionPayloadSchema,
  roomActionPayloadSchema,
  type Ack,
  type ClientToServerEvents,
  type InterServerEvents,
  type ProtocolError,
  type ServerToClientEvents,
  type SocketData
} from "@pixel-voice-chess/shared";
import type { RoomService } from "../game/RoomService.js";
import { RoomError } from "../game/RoomError.js";
import type { SocketRateLimiter } from "./socketRateLimiter.js";

type GameIo = Server<
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData
>;

function failure(error: unknown): { ok: false; error: ProtocolError } {
  if (error instanceof RoomError) {
    return { ok: false, error: { code: error.code, message: error.message } };
  }
  return {
    ok: false,
    error: { code: "INTERNAL_ERROR", message: "Errore interno del server." }
  };
}

function parseFailure(): { ok: false; error: ProtocolError } {
  return {
    ok: false,
    error: { code: "INVALID_PAYLOAD", message: "Dati della richiesta non validi." }
  };
}

export function registerGameSockets(
  io: GameIo,
  service: RoomService,
  limiter: SocketRateLimiter
): () => void {
  io.on("connection", (socket) => {
    const allowed = <T>(callback: (response: Ack<T>) => void): boolean => {
      if (limiter.allow(socket.id)) return true;
      const response: Ack = {
        ok: false,
        error: { code: "RATE_LIMITED", message: "Troppe richieste. Riprova tra poco." }
      };
      callback(response);
      return false;
    };

    socket.on("room:create", async (raw, callback) => {
      if (!allowed(callback)) return;
      const parsed = createRoomPayloadSchema.safeParse(raw);
      if (!parsed.success) {
        callback(parseFailure());
        return;
      }
      try {
        const session = await service.createRoom(parsed.data, socket.id);
        socket.data.roomId = session.snapshot.roomId;
        socket.data.playerToken = session.playerToken;
        await socket.join(session.snapshot.roomId);
        callback({ ok: true, data: session });
      } catch (error) {
        callback(failure(error));
      }
    });

    socket.on("room:join", async (raw, callback) => {
      if (!allowed(callback)) return;
      const parsed = joinRoomPayloadSchema.safeParse(raw);
      if (!parsed.success) {
        callback(parseFailure());
        return;
      }
      try {
        const session = await service.joinRoom(parsed.data, socket.id);
        socket.data.roomId = session.snapshot.roomId;
        socket.data.playerToken = session.playerToken;
        await socket.join(session.snapshot.roomId);
        callback({ ok: true, data: session });
        io.to(session.snapshot.roomId).emit("room:state", session.snapshot);
      } catch (error) {
        callback(failure(error));
      }
    });

    socket.on("room:sync", async (raw, callback) => {
      if (!allowed(callback)) return;
      const parsed = roomActionPayloadSchema.safeParse(raw);
      if (!parsed.success) {
        callback(parseFailure());
        return;
      }
      try {
        callback({ ok: true, data: { snapshot: await service.sync(parsed.data) } });
      } catch (error) {
        callback(failure(error));
      }
    });

    socket.on("game:move", async (raw, callback) => {
      if (!allowed(callback)) return;
      const parsed = movePayloadSchema.safeParse(raw);
      if (!parsed.success) {
        callback(parseFailure());
        return;
      }
      try {
        const snapshot = await service.move(parsed.data);
        callback({ ok: true });
        io.to(snapshot.roomId).emit("room:state", snapshot);
      } catch (error) {
        callback(failure(error));
      }
    });

    socket.on("game:resign", async (raw, callback) => {
      if (!allowed(callback)) return;
      const parsed = roomActionPayloadSchema.safeParse(raw);
      if (!parsed.success) {
        callback(parseFailure());
        return;
      }
      try {
        const snapshot = await service.resign(parsed.data);
        callback({ ok: true });
        io.to(snapshot.roomId).emit("room:state", snapshot);
      } catch (error) {
        callback(failure(error));
      }
    });

    socket.on("draw:offer", async (raw, callback) => {
      if (!allowed(callback)) return;
      const parsed = roomActionPayloadSchema.safeParse(raw);
      if (!parsed.success) {
        callback(parseFailure());
        return;
      }
      try {
        const snapshot = await service.offerDraw(parsed.data);
        callback({ ok: true });
        io.to(snapshot.roomId).emit("room:state", snapshot);
      } catch (error) {
        callback(failure(error));
      }
    });

    socket.on("draw:reply", async (raw, callback) => {
      if (!allowed(callback)) return;
      const parsed = drawReplyPayloadSchema.safeParse(raw);
      if (!parsed.success) {
        callback(parseFailure());
        return;
      }
      try {
        const snapshot = await service.replyDraw(parsed.data);
        callback({ ok: true });
        io.to(snapshot.roomId).emit("room:state", snapshot);
      } catch (error) {
        callback(failure(error));
      }
    });

    socket.on("reaction:send", async (raw, callback) => {
      if (!allowed(callback)) return;
      const parsed = reactionPayloadSchema.safeParse(raw);
      if (!parsed.success) {
        callback(parseFailure());
        return;
      }
      try {
        const reaction = await service.validateReaction(parsed.data, parsed.data.reaction);
        callback({ ok: true });
        io.to(parsed.data.roomId).emit("reaction:received", reaction);
      } catch (error) {
        callback(failure(error));
      }
    });

    socket.on("disconnect", async () => {
      limiter.clear(socket.id);
      try {
        const snapshot = await service.disconnect(socket.id);
        if (snapshot) io.to(snapshot.roomId).emit("room:state", snapshot);
      } catch {
        const error: ProtocolError = {
          code: "INTERNAL_ERROR",
          message: "Errore durante la disconnessione."
        };
        if (socket.data.roomId) io.to(socket.data.roomId).emit("room:error", error);
      }
    });
  });

  const clockTimer = setInterval(() => {
    void service.tick().then((snapshots) => {
      for (const snapshot of snapshots) {
        io.to(snapshot.roomId).emit("room:state", snapshot);
      }
    });
  }, 250);
  clockTimer.unref();

  const syncTimer = setInterval(() => {
    void service.tick().then(async () => {
      const sockets = await io.fetchSockets();
      const roomIds = new Set(
        sockets.map((socket) => socket.data.roomId).filter((id): id is string => Boolean(id))
      );
      for (const roomId of roomIds) {
        try {
          const snapshot = await service.getSnapshot(roomId);
          io.to(roomId).emit("clock:sync", snapshot.clock);
        } catch {
          // A room can expire between collecting socket data and reading it.
        }
      }
    });
  }, 2_000);
  syncTimer.unref();

  return () => {
    clearInterval(clockTimer);
    clearInterval(syncTimer);
  };
}
