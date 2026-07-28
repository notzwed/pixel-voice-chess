import { describe, expect, it, vi } from "vitest";
import { StockfishAdapter, parseInfoLine, resolveStockfishScript } from "./StockfishAdapter";
import type { EngineWorker } from "./types";

class FakeWorker implements EngineWorker {
  readonly commands: string[] = [];
  readonly messageListeners = new Set<(event: MessageEvent<unknown>) => void>();
  readonly errorListeners = new Set<(event: ErrorEvent) => void>();
  terminated = false;

  postMessage(message: string): void {
    this.commands.push(message);
    queueMicrotask(() => {
      if (message === "uci") this.emit("uciok");
      if (message === "isready") this.emit("readyok");
      if (message.startsWith("go ")) {
        this.emit("info depth 8 multipv 1 score cp 34 nodes 1000 pv e2e4 e7e5");
        this.emit("bestmove e2e4 ponder e7e5");
      }
    });
  }

  terminate(): void {
    this.terminated = true;
  }

  addEventListener(
    type: "message" | "error",
    listener: ((event: MessageEvent<unknown>) => void) | ((event: ErrorEvent) => void)
  ): void {
    if (type === "message") {
      this.messageListeners.add(listener as (event: MessageEvent<unknown>) => void);
    } else {
      this.errorListeners.add(listener as (event: ErrorEvent) => void);
    }
  }

  removeEventListener(
    type: "message" | "error",
    listener: ((event: MessageEvent<unknown>) => void) | ((event: ErrorEvent) => void)
  ): void {
    if (type === "message") {
      this.messageListeners.delete(listener as (event: MessageEvent<unknown>) => void);
    } else {
      this.errorListeners.delete(listener as (event: ErrorEvent) => void);
    }
  }

  emit(data: string): void {
    const event = { data } as MessageEvent<string>;
    for (const listener of this.messageListeners) listener(event);
  }
}

function setup(): { adapter: StockfishAdapter; worker: FakeWorker } {
  const worker = new FakeWorker();
  const adapter = new StockfishAdapter({
    workerFactory: () => worker,
    manifestLoader: async () => ({ script: "/stockfish/test.js" }),
    timeoutMs: 200
  });
  return { adapter, worker };
}

describe("StockfishAdapter", () => {
  it("parses UCI analysis lines", () => {
    expect(
      parseInfoLine("info depth 14 multipv 2 score mate -3 nodes 50 pv h7h8q")
    ).toEqual({
      rank: 2,
      depth: 14,
      score: { type: "mate", value: -3 },
      moves: ["h7h8q"]
    });
  });

  it("resolves a safe worker URL below the configured app base", () => {
    expect(
      resolveStockfishScript("/stockfish/test.js", "/pixel-voice-chess/")
    ).toBe("/pixel-voice-chess/stockfish/test.js");
    expect(() => resolveStockfishScript("/other/worker.js", "/")).toThrow(
      "Unsafe Stockfish worker path"
    );
  });

  it("loads the worker and configures a real difficulty profile", async () => {
    const { adapter, worker } = setup();
    await adapter.initialize();
    await adapter.setDifficulty(4);
    expect(worker.commands).toContain("uci");
    expect(worker.commands).toContain("setoption name Skill Level value 8");
    expect(worker.commands).toContain("setoption name UCI_Elo value 1700");
  });

  it("receives a best move without blocking the event loop", async () => {
    const { adapter } = setup();
    const eventLoop = vi.fn();
    setTimeout(eventLoop, 0);
    const result = await adapter.getBestMove(
      "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
      { depth: 8, moveTimeMs: 20 }
    );
    await new Promise((resolve) => setTimeout(resolve, 1));
    expect(result.bestMove).toBe("e2e4");
    expect(result.score).toEqual({ type: "cp", value: 34 });
    expect(eventLoop).toHaveBeenCalled();
  });

  it("interrupts the previous search before starting a new one", async () => {
    const { adapter, worker } = setup();
    await adapter.initialize();
    const first = adapter.getBestMove(
      "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
      { depth: 20, moveTimeMs: 5_000 }
    );
    await Promise.resolve();
    adapter.stop();
    await expect(first).rejects.toMatchObject({ name: "AbortError" });
    expect(worker.commands).toContain("stop");
  });

  it("terminates the worker on dispose", async () => {
    const { adapter, worker } = setup();
    await adapter.initialize();
    adapter.dispose();
    expect(worker.terminated).toBe(true);
  });
});
