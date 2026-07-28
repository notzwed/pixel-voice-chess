import { io, type Socket } from "socket.io-client";
import type {
  Ack,
  ClientToServerEvents,
  CreateRoomPayload,
  JoinRoomPayload,
  RoomActionPayload,
  RoomSession,
  ServerToClientEvents
} from "@pixel-voice-chess/shared";

const serverUrl = import.meta.env.VITE_SERVER_URL?.trim() || window.location.origin;

export const onlineSocket: Socket<ServerToClientEvents, ClientToServerEvents> = io(
  serverUrl,
  {
    autoConnect: false,
    transports: ["websocket", "polling"],
    reconnection: true,
    reconnectionAttempts: 12,
    reconnectionDelay: 500,
    reconnectionDelayMax: 4_000
  }
);

function ensureConnected(): Promise<void> {
  if (onlineSocket.connected) return Promise.resolve();
  onlineSocket.connect();
  return new Promise((resolve, reject) => {
    const timeout = window.setTimeout(() => {
      cleanup();
      reject(new Error("Server offline o non raggiungibile."));
    }, 8_000);
    const connected = (): void => {
      cleanup();
      resolve();
    };
    const failed = (error: Error): void => {
      cleanup();
      reject(error);
    };
    const cleanup = (): void => {
      window.clearTimeout(timeout);
      onlineSocket.off("connect", connected);
      onlineSocket.off("connect_error", failed);
    };
    onlineSocket.once("connect", connected);
    onlineSocket.once("connect_error", failed);
  });
}

function ackPromise<T>(
  emit: (callback: (response: Ack<T>) => void) => void
): Promise<T> {
  return new Promise((resolve, reject) => {
    emit((response) => {
      if (response.ok && "data" in response) resolve(response.data);
      else if (!response.ok) reject(Object.assign(new Error(response.error.message), response.error));
      else reject(new Error("Risposta server priva di dati."));
    });
  });
}

export async function createOnlineRoom(
  payload: CreateRoomPayload
): Promise<RoomSession> {
  await ensureConnected();
  return ackPromise((callback) => onlineSocket.emit("room:create", payload, callback));
}

export async function joinOnlineRoom(payload: JoinRoomPayload): Promise<RoomSession> {
  await ensureConnected();
  return ackPromise((callback) => onlineSocket.emit("room:join", payload, callback));
}

export async function syncOnlineRoom(
  payload: RoomActionPayload
): Promise<RoomSession["snapshot"]> {
  await ensureConnected();
  const data = await ackPromise<{ snapshot: RoomSession["snapshot"] }>((callback) =>
    onlineSocket.emit("room:sync", payload, callback)
  );
  return data.snapshot;
}

const tokenKey = (roomId: string): string =>
  `pixel-voice-chess:room-token:${roomId.toUpperCase()}`;

export function saveRoomToken(roomId: string, token: string): void {
  window.localStorage.setItem(tokenKey(roomId), token);
}

export function loadRoomToken(roomId: string): string | null {
  return window.localStorage.getItem(tokenKey(roomId));
}
