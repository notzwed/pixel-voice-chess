import type {
  ErrorCode,
  InterfaceLanguage,
  ProtocolError
} from "@pixel-voice-chess/shared";

const messages: Record<InterfaceLanguage, Record<ErrorCode, string>> = {
  it: {
    INVALID_PAYLOAD: "Dati della richiesta non validi.",
    ROOM_NOT_FOUND: "Stanza inesistente o scaduta.",
    ROOM_FULL: "La stanza è piena.",
    ROOM_EXPIRED: "La stanza è scaduta.",
    NOT_A_PLAYER: "Non sei un giocatore di questa stanza.",
    NOT_YOUR_TURN: "Non è il tuo turno.",
    ILLEGAL_MOVE: "La mossa non è legale.",
    GAME_NOT_ACTIVE: "La partita non è attiva.",
    RATE_LIMITED: "Troppe richieste. Riprova tra poco.",
    DRAW_NOT_AVAILABLE: "La richiesta di patta non è disponibile.",
    INTERNAL_ERROR: "Errore interno del server."
  },
  en: {
    INVALID_PAYLOAD: "Invalid request data.",
    ROOM_NOT_FOUND: "Room not found or expired.",
    ROOM_FULL: "The room is full.",
    ROOM_EXPIRED: "The room has expired.",
    NOT_A_PLAYER: "You are not a player in this room.",
    NOT_YOUR_TURN: "It is not your turn.",
    ILLEGAL_MOVE: "That move is illegal.",
    GAME_NOT_ACTIVE: "The game is not active.",
    RATE_LIMITED: "Too many requests. Try again shortly.",
    DRAW_NOT_AVAILABLE: "A draw request is not available.",
    INTERNAL_ERROR: "Internal server error."
  }
};

function protocolCode(error: unknown): ErrorCode | null {
  if (!error || typeof error !== "object" || !("code" in error)) return null;
  const code = (error as Partial<ProtocolError>).code;
  return code && code in messages.it ? code : null;
}

export function onlineErrorMessage(
  error: unknown,
  language: InterfaceLanguage,
  fallback: string
): string {
  const code = protocolCode(error);
  if (code) return messages[language][code];
  if (language === "it" && error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}
