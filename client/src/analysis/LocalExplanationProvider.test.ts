import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";
import type { EngineMoveResult } from "../engine/types";
import { LocalExplanationProvider } from "./LocalExplanationProvider";

const engineResult: EngineMoveResult = {
  bestMove: "g1f3",
  ponder: null,
  depth: 14,
  score: { type: "cp", value: 18 },
  principalVariation: ["g1f3", "g8f6", "d2d4"]
};

describe("LocalExplanationProvider", () => {
  it("derives development and the engine line from real positions", async () => {
    const chess = new Chess();
    const beforeFen = chess.fen();
    const move = chess.move("Nf3");
    const provider = new LocalExplanationProvider();

    const explanation = await provider.explainMove({
      beforeFen,
      afterFen: chess.fen(),
      moveUci: "g1f3",
      moveSan: move.san,
      engineResult,
      evaluationBefore: 12,
      evaluationAfter: 18,
      language: "it",
      actor: "player"
    });

    expect(explanation.depth).toBe(14);
    expect(explanation.principalVariation).toEqual(engineResult.principalVariation);
    expect(explanation.details.join(" ")).toMatch(/sviluppa un pezzo/i);
    expect(explanation.details.join(" ")).toContain("g1f3 g8f6 d2d4");
  });

  it("describes castling and check in the selected language", async () => {
    const castle = new Chess("4k3/8/8/8/8/8/8/R3K2R w KQ - 0 1");
    const beforeCastle = castle.fen();
    const castleMove = castle.move("O-O");
    const provider = new LocalExplanationProvider();
    const castlingExplanation = await provider.explainMove({
      beforeFen: beforeCastle,
      afterFen: castle.fen(),
      moveUci: "e1g1",
      moveSan: castleMove.san,
      engineResult,
      evaluationBefore: 0,
      evaluationAfter: 150,
      language: "en",
      actor: "engine"
    });
    expect(castlingExplanation.quality).toBe("best");
    expect(castlingExplanation.details.join(" ")).toMatch(/castling shelters the king/i);

    const checking = new Chess("4k3/8/8/8/8/8/8/4R1K1 w - - 0 1");
    const beforeCheck = checking.fen();
    const checkMove = checking.move("Re7+");
    const checkExplanation = await provider.explainMove({
      beforeFen: beforeCheck,
      afterFen: checking.fen(),
      moveUci: "e1e7",
      moveSan: checkMove.san,
      engineResult,
      evaluationBefore: 200,
      evaluationAfter: 350,
      language: "it",
      actor: "engine"
    });
    expect(checkExplanation.details.join(" ")).toMatch(/dà scacco/i);
  });
});
