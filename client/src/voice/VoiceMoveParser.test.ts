import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";
import {
  ContextualVoiceMoveParser,
  normalizeVoiceText,
  resolveAmbiguityAnswer
} from "./VoiceMoveParser";

const parser = new ContextualVoiceMoveParser();

function parse(command: string, fen = new Chess().fen()) {
  return parser.parse(command, { fen }, "auto");
}

function expectMove(command: string, uci: string, fen?: string): void {
  const result = parse(command, fen);
  expect(result.status).toBe("matched");
  if (result.status === "matched") expect(result.candidate.uci).toBe(uci);
}

describe("bilingual contextual voice parser", () => {
  it.each([
    ["pedone in e4", "e2e4"],
    ["cavallo da g1 a f3", "g1f3"],
    ["knight to f3", "g1f3"],
    ["knight from g1 to f3", "g1f3"],
    ["pawn to e4", "e2e4"],
    ["g1 f3", "g1f3"],
    ["g1f3", "g1f3"],
    ["Nf3", "g1f3"],
    ["e4", "e2e4"]
  ])("%s resolves to %s", (command, uci) => expectMove(command, uci));

  it.each([
    ["effe tre", "f3"],
    ["f three", "f3"],
    ["lettera e numero quattro", "e4"],
    ["foxtrot tre", "f3"],
    ["acca eight", "h8"],
    ["bravo due", "b2"]
  ])("normalizes spoken coordinate %s", (spoken, coordinate) => {
    expect(normalizeVoiceText(spoken)).toBe(coordinate);
  });

  it("understands Italian and English castling", () => {
    const fen = "r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1";
    expectMove("arrocco corto", "e1g1", fen);
    expectMove("castle queenside", "e1c1", fen);
  });

  it("understands captures with a named piece", () => {
    const fen = "4k3/7p/8/8/8/8/7Q/4K3 w - - 0 1";
    expectMove("queen takes h7", "h2h7", fen);
    expectMove("donna prende h7", "h2h7", fen);
  });

  it("understands pawn-file captures", () => {
    const fen = "4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1";
    expectMove("pedone e prende d5", "e4d5", fen);
    expectMove("exd5", "e4d5", fen);
  });

  it("understands promotion choice", () => {
    const fen = "7k/P7/8/8/8/8/8/7K w - - 0 1";
    expectMove("pedone a8 promuovi a donna", "a7a8q", fen);
    expectMove("a7a8n", "a7a8n", fen);
  });

  it("returns all legal candidates instead of guessing", () => {
    const fen = "4k3/8/8/8/8/1N3N2/8/4K3 w - - 0 1";
    const result = parse("cavallo in d2", fen);
    expect(result.status).toBe("ambiguous");
    if (result.status === "ambiguous") {
      expect(result.candidates.map((candidate) => candidate.from).sort()).toEqual([
        "b3",
        "f3"
      ]);
      expect(resolveAmbiguityAnswer("da effe tre", result.candidates)?.from).toBe("f3");
      expect(resolveAmbiguityAnswer("il primo", result.candidates)?.from).toBe("b3");
    }
  });

  it("rejects invalid and illegal commands", () => {
    expect(parse("apri la finestra").status).toBe("invalid");
    expect(parse("cavallo in h8").status).toBe("invalid");
    expect(parse("Nf9")).toMatchObject({ status: "invalid", reason: "illegal_san" });
  });

  it("recognizes analysis voice intents", () => {
    expect(parse("Perché hai fatto questa mossa?")).toMatchObject({
      status: "intent",
      intent: "explain_last"
    });
    expect(parse("What is the best move?")).toMatchObject({
      status: "intent",
      intent: "best_move"
    });
    expect(parse("Ho fatto un errore?")).toMatchObject({
      status: "intent",
      intent: "analyze_mistake"
    });
  });
});
