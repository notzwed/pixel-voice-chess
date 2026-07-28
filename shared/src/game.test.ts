import { describe, expect, it } from "vitest";
import {
  createRoomPayloadSchema,
  movePayloadSchema,
  roomIdSchema,
  timeControlSchema
} from "./index.js";

describe("shared runtime schemas", () => {
  it("normalizes and validates room ids", () => {
    expect(roomIdSchema.parse(" abcd2345 ")).toBe("ABCD2345");
    expect(() => roomIdSchema.parse("IIII1111")).toThrow();
  });

  it("rejects excessive custom clocks", () => {
    expect(() =>
      timeControlSchema.parse({ initialMs: 100_000_000, incrementMs: 0, label: "custom" })
    ).toThrow();
  });

  it("accepts a valid room request", () => {
    expect(
      createRoomPayloadSchema.safeParse({
        playerName: "Marco",
        colorPreference: "random",
        timeControl: { initialMs: 300_000, incrementMs: 3_000, label: "5+3" }
      }).success
    ).toBe(true);
  });

  it("only accepts strict UCI move payloads", () => {
    const base = { roomId: "ABCD2345", playerToken: "x".repeat(32) };
    expect(movePayloadSchema.safeParse({ ...base, uci: "e2e4" }).success).toBe(true);
    expect(movePayloadSchema.safeParse({ ...base, uci: "<b>e4</b>" }).success).toBe(false);
  });
});
