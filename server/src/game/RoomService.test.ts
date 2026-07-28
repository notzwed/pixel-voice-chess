import { describe, expect, it } from "vitest";
import type {
  CreateRoomPayload,
  RoomActionPayload,
  RoomSession
} from "@pixel-voice-chess/shared";
import { InMemoryGameRoomRepository } from "../rooms/InMemoryGameRoomRepository.js";
import { RoomError } from "./RoomError.js";
import { RoomService } from "./RoomService.js";

const unlimited: CreateRoomPayload = {
  playerName: "White",
  colorPreference: "white",
  timeControl: { initialMs: null, incrementMs: 0, label: "∞" }
};

interface Harness {
  service: RoomService;
  host: RoomSession;
  guest: RoomSession;
  advance(ms: number): void;
}

async function createHarness(timed = false): Promise<Harness> {
  let now = 1_000;
  const repository = new InMemoryGameRoomRepository();
  const service = new RoomService(
    repository,
    { roomExpirationMs: 60_000, reconnectGraceMs: 10_000 },
    () => now
  );
  const host = await service.createRoom(
    timed
      ? {
          ...unlimited,
          timeControl: { initialMs: 100, incrementMs: 10, label: "test" }
        }
      : unlimited,
    "socket-white"
  );
  const guest = await service.joinRoom(
    {
      roomId: host.snapshot.roomId,
      playerName: "Black",
      reconnectToken: undefined
    },
    "socket-black"
  );
  return { service, host, guest, advance: (ms) => (now += ms) };
}

function action(session: RoomSession): RoomActionPayload {
  return {
    roomId: session.snapshot.roomId,
    playerToken: session.playerToken
  };
}

describe("RoomService authoritative rules", () => {
  it("creates a room and admits exactly one opponent", async () => {
    const game = await createHarness();
    expect(game.guest.snapshot.phase).toBe("playing");
    await expect(
      game.service.joinRoom(
        {
          roomId: game.host.snapshot.roomId,
          playerName: "Third",
          reconnectToken: undefined
        },
        "socket-third"
      )
    ).rejects.toMatchObject({ code: "ROOM_FULL" });
  });

  it("sanitizes player names before broadcasting them", async () => {
    const repository = new InMemoryGameRoomRepository();
    const service = new RoomService(
      repository,
      { roomExpirationMs: 60_000, reconnectGraceMs: 10_000 }
    );
    const created = await service.createRoom(
      { ...unlimited, playerName: "<b>Marco</b>&" },
      "socket-sanitized"
    );
    expect(created.snapshot.players.white?.name).toBe("Marco");
  });

  it("rejects out-of-turn and illegal moves", async () => {
    const game = await createHarness();
    await expect(
      game.service.move({ ...action(game.guest), uci: "e7e5" })
    ).rejects.toMatchObject({ code: "NOT_YOUR_TURN" });
    await expect(
      game.service.move({ ...action(game.host), uci: "e2e5" })
    ).rejects.toMatchObject({ code: "ILLEGAL_MOVE" });
  });

  it("applies legal moves and detects fool's mate", async () => {
    const game = await createHarness();
    await game.service.move({ ...action(game.host), uci: "f2f3" });
    await game.service.move({ ...action(game.guest), uci: "e7e5" });
    await game.service.move({ ...action(game.host), uci: "g2g4" });
    const final = await game.service.move({ ...action(game.guest), uci: "d8h4" });
    expect(final.result).toMatchObject({
      outcome: "0-1",
      reason: "checkmate",
      winner: "black"
    });
  });

  it("marks captures in the authoritative move history", async () => {
    const game = await createHarness();
    await game.service.move({ ...action(game.host), uci: "e2e4" });
    await game.service.move({ ...action(game.guest), uci: "d7d5" });
    const captured = await game.service.move({
      ...action(game.host),
      uci: "e4d5"
    });
    expect(captured.moves.at(-1)).toMatchObject({
      uci: "e4d5",
      captured: true
    });
  });


  it("preserves move history and detects threefold repetition", async () => {
    const game = await createHarness();
    const cycle = [
      [game.host, "g1f3"],
      [game.guest, "g8f6"],
      [game.host, "f3g1"],
      [game.guest, "f6g8"],
      [game.host, "g1f3"],
      [game.guest, "g8f6"],
      [game.host, "f3g1"],
      [game.guest, "f6g8"]
    ] as const;

    let snapshot = game.guest.snapshot;
    for (const [session, uci] of cycle) {
      snapshot = await game.service.move({ ...action(session), uci });
    }

    expect(snapshot.result).toMatchObject({
      outcome: "1/2-1/2",
      reason: "threefold_repetition",
      winner: null
    });
  });

  it("reconnects a player using the private token", async () => {
    const game = await createHarness();
    const disconnected = await game.service.disconnect("socket-white");
    expect(disconnected?.players.white?.connected).toBe(false);
    const rejoined = await game.service.joinRoom(
      {
        roomId: game.host.snapshot.roomId,
        playerName: "White again",
        reconnectToken: game.host.playerToken
      },
      "socket-white-new"
    );
    expect(rejoined.playerColor).toBe("white");
    expect(rejoined.snapshot.players.white?.connected).toBe(true);
  });

  it("handles resignation and draw agreement", async () => {
    const resigned = await createHarness();
    const result = await resigned.service.resign(action(resigned.host));
    expect(result.result).toMatchObject({ reason: "resignation", winner: "black" });

    const drawn = await createHarness();
    await drawn.service.offerDraw(action(drawn.host));
    const draw = await drawn.service.replyDraw({ ...action(drawn.guest), accept: true });
    expect(draw.result).toMatchObject({ reason: "agreement", winner: null });
  });

  it("keeps official clocks and ends on time", async () => {
    const game = await createHarness(true);
    game.advance(120);
    const changes = await game.service.tick();
    expect(changes[0]?.result).toMatchObject({ reason: "timeout", winner: "black" });
  });

  it("adds increment only after a valid move", async () => {
    const game = await createHarness(true);
    game.advance(40);
    const after = await game.service.move({ ...action(game.host), uci: "e2e4" });
    expect(after.clock.whiteMs).toBe(70);
    expect(after.clock.activeColor).toBe("black");
  });

  it("expires stale waiting rooms", async () => {
    let now = 1_000;
    const repository = new InMemoryGameRoomRepository();
    const service = new RoomService(
      repository,
      { roomExpirationMs: 5_000, reconnectGraceMs: 10_000 },
      () => now
    );
    const created = await service.createRoom(unlimited, "waiting-socket");
    await service.disconnect("waiting-socket");
    now += 5_001;
    await service.tick();
    await expect(service.getSnapshot(created.snapshot.roomId)).rejects.toMatchObject({
      code: "ROOM_EXPIRED"
    });
  });

  it("reports missing rooms with a structured error", async () => {
    const game = await createHarness();
    await expect(
      game.service.getSnapshot("ABCDEFGH")
    ).rejects.toBeInstanceOf(RoomError);
  });
});
