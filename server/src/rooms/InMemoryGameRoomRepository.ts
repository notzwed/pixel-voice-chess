import type { GameRoomRepository } from "./GameRoomRepository.js";
import type { GameRoom } from "../game/model.js";

function cloneRoom(room: GameRoom): GameRoom {
  return structuredClone(room);
}

export class InMemoryGameRoomRepository implements GameRoomRepository {
  readonly #rooms = new Map<string, GameRoom>();

  async create(room: GameRoom): Promise<void> {
    if (this.#rooms.has(room.id)) {
      throw new Error(`Room ${room.id} already exists`);
    }
    this.#rooms.set(room.id, cloneRoom(room));
  }

  async findById(roomId: string): Promise<GameRoom | null> {
    const room = this.#rooms.get(roomId);
    return room ? cloneRoom(room) : null;
  }

  async update(room: GameRoom): Promise<void> {
    this.#rooms.set(room.id, cloneRoom(room));
  }

  async delete(roomId: string): Promise<void> {
    this.#rooms.delete(roomId);
  }

  async list(): Promise<GameRoom[]> {
    return [...this.#rooms.values()].map(cloneRoom);
  }
}
