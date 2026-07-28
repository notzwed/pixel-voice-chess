import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  Ack,
  ChessColor,
  Reaction,
  RoomSession,
  RoomSnapshot,
  ProtocolError
} from "@pixel-voice-chess/shared";
import { useSettings } from "../settings/SettingsContext";
import { onlineErrorMessage } from "../online/onlineErrorMessage";
import {
  joinOnlineRoom,
  loadRoomToken,
  onlineSocket,
  saveRoomToken,
  syncOnlineRoom
} from "../online/OnlineSocketService";

type ConnectionState = "connecting" | "connected" | "disconnected" | "error";

function playerNameKey(roomId: string): string {
  return `pixel-voice-chess:room-name:${roomId.toUpperCase()}`;
}

export function useOnlineRoom(
  roomId: string,
  initialSession: RoomSession | null,
  initialName: string | null
): {
  snapshot: RoomSnapshot | null;
  playerColor: ChessColor | null;
  playerToken: string | null;
  connection: ConnectionState;
  error: string | null;
  reaction: { from: ChessColor; reaction: Reaction } | null;
  join(name: string): Promise<void>;
  move(uci: string): Promise<boolean>;
  resign(): Promise<void>;
  offerDraw(): Promise<void>;
  replyDraw(accept: boolean): Promise<void>;
  sendReaction(reaction: Reaction): Promise<void>;
} {
  const { settings } = useSettings();
  const localizedError = useCallback(
    (error: unknown, italianFallback: string, englishFallback: string) =>
      onlineErrorMessage(
        error,
        settings.language,
        settings.language === "en" ? englishFallback : italianFallback
      ),
    [settings.language]
  );
  const defaultPlayerName = settings.language === "en" ? "Player" : "Giocatore";
  const [snapshot, setSnapshot] = useState<RoomSnapshot | null>(
    initialSession?.snapshot ?? null
  );
  const [playerColor, setPlayerColor] = useState<ChessColor | null>(
    initialSession?.playerColor ?? null
  );
  const [playerToken, setPlayerToken] = useState<string | null>(
    initialSession?.playerToken ?? loadRoomToken(roomId)
  );
  const [connection, setConnection] = useState<ConnectionState>(
    onlineSocket.connected ? "connected" : "connecting"
  );
  const [error, setError] = useState<string | null>(null);
  const [reaction, setReaction] = useState<{
    from: ChessColor;
    reaction: Reaction;
  } | null>(null);
  const reconnecting = useRef(false);

  const acceptSession = useCallback(
    (session: RoomSession, name: string) => {
      setSnapshot(session.snapshot);
      setPlayerColor(session.playerColor);
      setPlayerToken(session.playerToken);
      setConnection("connected");
      setError(null);
      saveRoomToken(roomId, session.playerToken);
      window.localStorage.setItem(playerNameKey(roomId), name.slice(0, 24));
    },
    [roomId]
  );

  const join = useCallback(
    async (name: string) => {
      setConnection("connecting");
      setError(null);
      try {
        const session = await joinOnlineRoom({
          roomId,
          playerName: name.trim() || defaultPlayerName,
          ...(playerToken ? { reconnectToken: playerToken } : {})
        });
        acceptSession(session, name.trim() || defaultPlayerName);
      } catch (caught) {
        setConnection("error");
        setError(localizedError(
          caught,
          "Impossibile entrare.",
          "Unable to join the room."
        ));
        throw caught;
      }
    },
    [acceptSession, defaultPlayerName, localizedError, playerToken, roomId]
  );

  useEffect(() => {
    if (initialSession && initialName) {
      acceptSession(initialSession, initialName);
    } else if (playerToken && !snapshot && !reconnecting.current) {
      reconnecting.current = true;
      const savedName =
        window.localStorage.getItem(playerNameKey(roomId)) ?? defaultPlayerName;
      void join(savedName).finally(() => {
        reconnecting.current = false;
      });
    } else if (!onlineSocket.connected) {
      onlineSocket.connect();
    }
  }, []);

  useEffect(() => {
    const stateChanged = (next: RoomSnapshot): void => {
      if (next.roomId !== roomId) return;
      setSnapshot(next);
      setError(null);
    };
    const clockChanged = (clock: RoomSnapshot["clock"]): void => {
      setSnapshot((current) => (current ? { ...current, clock } : current));
    };
    const disconnected = (): void => setConnection("disconnected");
    const connected = (): void => {
      setConnection("connected");
      if (!playerToken || reconnecting.current) return;
      reconnecting.current = true;
      const name = window.localStorage.getItem(playerNameKey(roomId)) ?? defaultPlayerName;
      void joinOnlineRoom({
        roomId,
        playerName: name,
        reconnectToken: playerToken
      })
        .then((session) => acceptSession(session, name))
        .catch((caught: unknown) =>
          setError(localizedError(
            caught,
            "Riconnessione fallita.",
            "Reconnection failed."
          ))
        )
        .finally(() => {
          reconnecting.current = false;
        });
    };
    const receivedReaction = (payload: {
      from: ChessColor;
      reaction: Reaction;
    }): void => {
      setReaction(payload);
      window.setTimeout(() => setReaction(null), 3_500);
    };
    const roomError = (protocolError: ProtocolError): void =>
      setError(localizedError(
        protocolError,
        "Errore nella stanza.",
        "Room error."
      ));

    onlineSocket.on("room:state", stateChanged);
    onlineSocket.on("clock:sync", clockChanged);
    onlineSocket.on("disconnect", disconnected);
    onlineSocket.on("connect", connected);
    onlineSocket.on("reaction:received", receivedReaction);
    onlineSocket.on("room:error", roomError);
    return () => {
      onlineSocket.off("room:state", stateChanged);
      onlineSocket.off("clock:sync", clockChanged);
      onlineSocket.off("disconnect", disconnected);
      onlineSocket.off("connect", connected);
      onlineSocket.off("reaction:received", receivedReaction);
      onlineSocket.off("room:error", roomError);
    };
  }, [acceptSession, defaultPlayerName, join, localizedError, playerToken, roomId]);

  useEffect(() => {
    if (!playerToken || connection !== "connected") return;
    const timer = window.setInterval(() => {
      void syncOnlineRoom({ roomId, playerToken })
        .then(setSnapshot)
        .catch(() => undefined);
    }, 10_000);
    return () => window.clearInterval(timer);
  }, [connection, playerToken, roomId]);

  const actionPayload = useMemo(
    () => (playerToken ? { roomId, playerToken } : null),
    [playerToken, roomId]
  );

  const emitAction = useCallback(
    (
      event: "game:resign" | "draw:offer",
      payload: { roomId: string; playerToken: string }
    ): Promise<void> =>
      new Promise((resolve, reject) => {
        onlineSocket.emit(event, payload, (response: Ack) => {
          if (response.ok) resolve();
          else {
            const message = localizedError(
              response.error,
              "Operazione non riuscita.",
              "Operation failed."
            );
            setError(message);
            reject(new Error(message));
          }
        });
      }),
    [localizedError]
  );

  const move = useCallback(
    async (uci: string): Promise<boolean> => {
      if (!actionPayload) return false;
      return new Promise((resolve) => {
        onlineSocket.emit(
          "game:move",
          { ...actionPayload, uci },
          (response) => {
            if (response.ok) {
              setError(null);
              resolve(true);
            } else {
              setError(localizedError(
                response.error,
                "Mossa rifiutata.",
                "Move rejected."
              ));
              resolve(false);
            }
          }
        );
      });
    },
    [actionPayload, localizedError]
  );

  const resign = useCallback(async () => {
    if (actionPayload) await emitAction("game:resign", actionPayload);
  }, [actionPayload, emitAction]);

  const offerDraw = useCallback(async () => {
    if (actionPayload) await emitAction("draw:offer", actionPayload);
  }, [actionPayload, emitAction]);

  const replyDraw = useCallback(
    async (accept: boolean) => {
      if (!actionPayload) return;
      await new Promise<void>((resolve, reject) => {
        onlineSocket.emit(
          "draw:reply",
          { ...actionPayload, accept },
          (response) => {
            if (response.ok) resolve();
            else {
              const message = localizedError(
                response.error,
                "Risposta alla patta non valida.",
                "Invalid draw response."
              );
              setError(message);
              reject(new Error(message));
            }
          }
        );
      });
    },
    [actionPayload, localizedError]
  );

  const sendReaction = useCallback(
    async (chosen: Reaction) => {
      if (!actionPayload) return;
      await new Promise<void>((resolve, reject) => {
        onlineSocket.emit(
          "reaction:send",
          { ...actionPayload, reaction: chosen },
          (response) => {
            if (response.ok) resolve();
            else reject(new Error(response.error.message));
          }
        );
      });
    },
    [actionPayload]
  );

  return {
    snapshot,
    playerColor,
    playerToken,
    connection,
    error,
    reaction,
    join,
    move,
    resign,
    offerDraw,
    replyDraw,
    sendReaction
  };
}
