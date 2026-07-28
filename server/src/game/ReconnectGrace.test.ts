import { describe, expect, it } from "vitest";
import { InMemoryGameRoomRepository } from "../rooms/InMemoryGameRoomRepository.js";
import { RoomService } from "./RoomService.js";

function createService(): {
  service: RoomService;
  advance(ms: number): void;
} {
  let now = 10_000;
  const service = new RoomService(
    new InMemoryGameRoomRepository(),
    { roomExpirationMs: 60_000, reconnectGraceMs: 10_000 },
    () => now
  );
  return { service, advance: (ms) => (now += ms) };
}

describe("reconnect grace enforcement", () => {
  it("keeps a game alive during the grace window and forfeits afterwards", async () => {
    const harness = createService();
    const host = await harness.service.createRoom(
      {
        playerName: "White",
        colorPreference: "white",
        timeControl: { initialMs: null, incrementMs: 0, label: "∞" }
      },
      "white-socket"
    );
    await harness.service.joinRoom(
      { roomId: host.snapshot.roomId, playerName: "Black" },
      "black-socket"
    );
    await harness.service.disconnect("white-socket");
    harness.advance(9_999);
    expect(await harness.service.tick()).toEqual([]);
    expect((await harness.service.getSnapshot(host.snapshot.roomId)).result).toBeNull();

    harness.advance(2);
    const changes = await harness.service.tick();
    expect(changes[0]?.result).toMatchObject({
      winner: "black",
      reason: "resignation"
    });
  });

  it("aborts without a winner when both players remain disconnected", async () => {
    const harness = createService();
    const host = await harness.service.createRoom(
      {
        playerName: "White",
        colorPreference: "white",
        timeControl: { initialMs: null, incrementMs: 0, label: "∞" }
      },
      "white-socket"
    );
    await harness.service.joinRoom(
      { roomId: host.snapshot.roomId, playerName: "Black" },
      "black-socket"
    );
    await harness.service.disconnect("white-socket");
    await harness.service.disconnect("black-socket");
    harness.advance(10_001);
    const changes = await harness.service.tick();
    expect(changes[0]?.result).toMatchObject({
      outcome: "1/2-1/2",
      reason: "aborted",
      winner: null
    });
  });
});
