import { afterEach, describe, expect, it, vi } from "vitest";
import { WebSpeechRecognitionAdapter } from "./WebSpeechRecognitionAdapter";

class FakeRecognition {
  lang = "";
  continuous = false;
  interimResults = false;
  maxAlternatives = 1;
  onresult:
    | ((event: {
        resultIndex: number;
        results: ArrayLike<{
          isFinal: boolean;
          0: { transcript: string; confidence: number };
        }>;
      }) => void)
    | null = null;
  onerror: ((event: { error: string; message?: string }) => void) | null = null;
  onend: (() => void) | null = null;

  start(): void {
    queueMicrotask(() => {
      this.onresult?.({
        resultIndex: 0,
        results: [
          {
            isFinal: true,
            0: { transcript: "cavallo in effe tre", confidence: 0.92 }
          }
        ]
      });
    });
  }

  stop(): void {}
  abort(): void {}
}

afterEach(() => {
  Reflect.deleteProperty(window, "webkitSpeechRecognition");
});

describe("WebSpeechRecognitionAdapter", () => {
  it("è sostituibile con un riconoscitore browser simulato", async () => {
    Object.defineProperty(window, "webkitSpeechRecognition", {
      configurable: true,
      value: FakeRecognition
    });
    const adapter = new WebSpeechRecognitionAdapter();
    const transcript = vi.fn();
    adapter.onTranscript(transcript);
    expect(adapter.isSupported()).toBe(true);
    await adapter.start("it-IT");
    await Promise.resolve();
    expect(transcript).toHaveBeenCalledWith({
      text: "cavallo in effe tre",
      isFinal: true,
      confidence: 0.92
    });
    adapter.stop();
  });

  it("segnala esplicitamente i browser non supportati", async () => {
    const adapter = new WebSpeechRecognitionAdapter();
    const error = vi.fn();
    adapter.onError(error);
    await expect(adapter.start("auto")).rejects.toThrow(/not supported/i);
    expect(error).toHaveBeenCalledWith(
      expect.objectContaining({ code: "not-supported" })
    );
  });
});
