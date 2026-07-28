import { describe, expect, it } from "vitest";
import { loadConfig } from "./config.js";

describe("server configuration", () => {
  it("allows both local Vite hostnames by default", () => {
    const config = loadConfig({});
    expect(config.corsOrigins).toContain("http://localhost:5173");
    expect(config.corsOrigins).toContain("http://127.0.0.1:5173");
    expect(config.trustProxy).toBe(false);
  });

  it("only trusts a reverse proxy when explicitly enabled", () => {
    expect(loadConfig({ TRUST_PROXY: "true" }).trustProxy).toBe(true);
    expect(loadConfig({ TRUST_PROXY: "1" }).trustProxy).toBe(false);
  });

  it("uses an explicit production CORS allowlist verbatim", () => {
    const config = loadConfig({
      CORS_ORIGIN: "https://chess.example,https://www.chess.example"
    });
    expect(config.corsOrigins).toEqual([
      "https://chess.example",
      "https://www.chess.example"
    ]);
  });
});
