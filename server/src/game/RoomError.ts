import type { ErrorCode } from "@pixel-voice-chess/shared";

export class RoomError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string
  ) {
    super(message);
    this.name = "RoomError";
  }
}
