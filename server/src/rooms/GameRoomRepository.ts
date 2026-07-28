import type { GameRoom } from "../game/model.js";

export interface GameRoomRepository {
  create(room: GameRoom): Promise<void>;
  findById(roomId: string): Promise<GameRoom | null>;
  update(room: GameRoom): Promise<void>;
  delete(roomId: string): Promise<void>;
  list(): Promise<GameRoom[]>;
}
