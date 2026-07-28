import {
  ENGINE_DIFFICULTIES,
  type EngineDifficulty
} from "@pixel-voice-chess/shared";
import type {
  AnalysisOptions,
  ChessEngineAdapter,
  EngineAnalysis,
  EngineMoveResult,
  EngineScore,
  EngineSearchOptions,
  EngineWorker,
  PrincipalVariation
} from "./types";

interface StockfishManifest {
  script: string;
}

interface PendingSearch {
  generation: number;
  lines: Map<number, PrincipalVariation>;
  resolve(result: EngineMoveResult): void;
  reject(error: Error): void;
}

interface AdapterOptions {
  workerFactory?: (url: string) => EngineWorker;
  manifestLoader?: () => Promise<StockfishManifest>;
  timeoutMs?: number;
}

function abortError(): Error {
  return new DOMException("Stockfish search interrupted", "AbortError");
}

export function resolveStockfishScript(
  script: string,
  base = import.meta.env.BASE_URL
): string {
  const normalized = script.replace(/^\/+/, "");
  if (!/^stockfish\/[a-z0-9._-]+\.js$/i.test(normalized)) {
    throw new Error("Unsafe Stockfish worker path");
  }
  const normalizedBase = base.endsWith("/") ? base : `${base}/`;
  return `${normalizedBase}${normalized}`;
}

function parseInfoLine(line: string): PrincipalVariation | null {
  if (!line.startsWith("info ") || !line.includes(" pv ")) return null;
  const depth = Number(line.match(/\bdepth (\d+)/)?.[1] ?? 0);
  const rank = Number(line.match(/\bmultipv (\d+)/)?.[1] ?? 1);
  const scoreMatch = line.match(/\bscore (cp|mate) (-?\d+)/);
  const pvText = line.match(/\bpv (.+)$/)?.[1];
  if (!scoreMatch || !pvText || !Number.isFinite(depth)) return null;
  const score: EngineScore = {
    type: scoreMatch[1] === "mate" ? "mate" : "cp",
    value: Number(scoreMatch[2])
  };
  return {
    rank,
    depth,
    score,
    moves: pvText.trim().split(/\s+/).filter(Boolean)
  };
}

export class StockfishAdapter implements ChessEngineAdapter {
  readonly #workerFactory: (url: string) => EngineWorker;
  readonly #manifestLoader: () => Promise<StockfishManifest>;
  readonly #timeoutMs: number;
  readonly #lineWaiters = new Set<{
    predicate(line: string): boolean;
    resolve(line: string): void;
    reject(error: Error): void;
    timer: ReturnType<typeof setTimeout>;
  }>();
  #worker: EngineWorker | null = null;
  #initializing: Promise<void> | null = null;
  #pending: PendingSearch | null = null;
  #generation = 0;
  #difficulty: EngineDifficulty = 3;

  constructor(options: AdapterOptions = {}) {
    this.#workerFactory =
      options.workerFactory ??
      ((url) => new Worker(url, { name: "pixel-voice-stockfish" }));
    this.#manifestLoader =
      options.manifestLoader ??
      (async () => {
        const response = await fetch(
          `${import.meta.env.BASE_URL}stockfish/engine-manifest.json`,
          { cache: "no-store" }
        );
        if (!response.ok) throw new Error("Stockfish manifest not found");
        return (await response.json()) as StockfishManifest;
      });
    this.#timeoutMs = options.timeoutMs ?? 20_000;
  }

  initialize(): Promise<void> {
    if (this.#worker) return Promise.resolve();
    if (this.#initializing) return this.#initializing;
    this.#initializing = this.createWorker().finally(() => {
      this.#initializing = null;
    });
    return this.#initializing;
  }

  async setDifficulty(level: EngineDifficulty): Promise<void> {
    await this.initialize();
    const config = ENGINE_DIFFICULTIES.find((entry) => entry.level === level);
    if (!config) throw new Error(`Unknown Stockfish difficulty: ${level}`);
    this.#difficulty = level;
    this.send(`setoption name Skill Level value ${config.skillLevel}`);
    if (config.eloLimit) {
      this.send("setoption name UCI_LimitStrength value true");
      this.send(`setoption name UCI_Elo value ${config.eloLimit}`);
    } else {
      this.send("setoption name UCI_LimitStrength value false");
    }
    this.send("isready");
    await this.waitForLine((line) => line === "readyok");
  }

  async getBestMove(
    fen: string,
    options: EngineSearchOptions
  ): Promise<EngineMoveResult> {
    await this.initialize();
    const difficulty = ENGINE_DIFFICULTIES.find(
      (entry) => entry.level === this.#difficulty
    )!;
    return this.search(fen, {
      depth: options.depth ?? difficulty.depth,
      moveTimeMs: options.moveTimeMs ?? difficulty.moveTimeMs,
      multiPv: 1
    });
  }

  async analyze(fen: string, options: AnalysisOptions): Promise<EngineAnalysis> {
    await this.initialize();
    const result = await this.search(fen, {
      depth: options.depth ?? 15,
      moveTimeMs: options.moveTimeMs ?? 900,
      multiPv: options.multiPv ?? 1
    });
    const lines = this.#lastCompletedLines;
    return {
      depth: Math.max(result.depth, ...lines.map((line) => line.depth), 0),
      lines
    };
  }

  stop(): void {
    this.#generation += 1;
    this.send("stop");
    if (this.#pending) {
      this.#pending.reject(abortError());
      this.#pending = null;
    }
  }

  dispose(): void {
    this.stop();
    for (const waiter of this.#lineWaiters) {
      clearTimeout(waiter.timer);
      waiter.reject(new Error("Stockfish adapter disposed"));
    }
    this.#lineWaiters.clear();
    this.send("quit");
    this.#worker?.removeEventListener("message", this.handleMessage);
    this.#worker?.removeEventListener("error", this.handleError);
    this.#worker?.terminate();
    this.#worker = null;
  }

  #lastCompletedLines: PrincipalVariation[] = [];

  private async createWorker(): Promise<void> {
    const manifest = await this.#manifestLoader();
    const worker = this.#workerFactory(resolveStockfishScript(manifest.script));
    this.#worker = worker;
    worker.addEventListener("message", this.handleMessage);
    worker.addEventListener("error", this.handleError);
    this.send("uci");
    await this.waitForLine((line) => line === "uciok");
    this.send("setoption name Hash value 16");
    this.send("setoption name MultiPV value 1");
    this.send("isready");
    await this.waitForLine((line) => line === "readyok");
  }

  private search(
    fen: string,
    options: Required<AnalysisOptions>
  ): Promise<EngineMoveResult> {
    this.stop();
    const generation = ++this.#generation;
    this.#lastCompletedLines = [];
    this.send(`setoption name MultiPV value ${options.multiPv}`);
    this.send(`position fen ${fen}`);

    const promise = new Promise<EngineMoveResult>((resolve, reject) => {
      this.#pending = { generation, lines: new Map(), resolve, reject };
    });
    const constraints: string[] = [];
    if (options.depth > 0) constraints.push(`depth ${options.depth}`);
    if (options.moveTimeMs > 0) constraints.push(`movetime ${options.moveTimeMs}`);
    this.send(`go ${constraints.join(" ")}`);
    return promise;
  }

  private readonly handleMessage = (event: MessageEvent<unknown>): void => {
    if (typeof event.data !== "string") return;
    const line = event.data.trim();
    if (!line) return;
    for (const waiter of [...this.#lineWaiters]) {
      if (waiter.predicate(line)) {
        clearTimeout(waiter.timer);
        this.#lineWaiters.delete(waiter);
        waiter.resolve(line);
      }
    }

    const info = parseInfoLine(line);
    if (info && this.#pending) {
      const previous = this.#pending.lines.get(info.rank);
      if (!previous || info.depth >= previous.depth) {
        this.#pending.lines.set(info.rank, info);
      }
      return;
    }

    const bestMove = line.match(/^bestmove ([a-h][1-8][a-h][1-8][qrbn]?|\(none\))(?: ponder ([a-h][1-8][a-h][1-8][qrbn]?))?$/);
    if (!bestMove || !this.#pending) return;
    const pending = this.#pending;
    if (pending.generation !== this.#generation) return;
    this.#pending = null;
    this.#lastCompletedLines = [...pending.lines.values()].sort(
      (left, right) => left.rank - right.rank
    );
    const primary = this.#lastCompletedLines[0] ?? null;
    if (bestMove[1] === "(none)") {
      pending.reject(new Error("Stockfish found no legal move"));
      return;
    }
    pending.resolve({
      bestMove: bestMove[1]!,
      ponder: bestMove[2] ?? null,
      depth: primary?.depth ?? 0,
      score: primary?.score ?? null,
      principalVariation: primary?.moves ?? []
    });
  };

  private readonly handleError = (event: ErrorEvent): void => {
    const error = new Error(event.message || "Stockfish worker failed");
    this.#pending?.reject(error);
    this.#pending = null;
    for (const waiter of this.#lineWaiters) {
      clearTimeout(waiter.timer);
      waiter.reject(error);
    }
    this.#lineWaiters.clear();
  };

  private send(command: string): void {
    this.#worker?.postMessage(command);
  }

  private waitForLine(predicate: (line: string) => boolean): Promise<string> {
    return new Promise((resolve, reject) => {
      const waiter = {
        predicate,
        resolve,
        reject,
        timer: setTimeout(() => {
          this.#lineWaiters.delete(waiter);
          reject(new Error("Stockfish did not respond in time"));
        }, this.#timeoutMs)
      };
      this.#lineWaiters.add(waiter);
    });
  }
}

export { parseInfoLine };
