export interface ServerConfig {
  port: number;
  clientUrl: string;
  corsOrigins: string[];
  roomExpirationMs: number;
  reconnectGraceMs: number;
  rateLimitWindowMs: number;
  rateLimitMax: number;
  trustProxy: boolean;
}

function readPositiveInteger(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): ServerConfig {
  const clientUrl = env.CLIENT_URL?.trim() || "http://localhost:5173";
  const configuredOrigins = env.CORS_ORIGIN
    ? env.CORS_ORIGIN.split(",")
    : [clientUrl, "http://localhost:5173", "http://127.0.0.1:5173"];
  const corsOrigins = [...new Set(
    configuredOrigins.map((origin) => origin.trim()).filter(Boolean)
  )];

  return {
    port: readPositiveInteger(env.PORT, 3001),
    clientUrl,
    corsOrigins,
    roomExpirationMs:
      readPositiveInteger(env.ROOM_EXPIRATION_MINUTES, 60) * 60_000,
    reconnectGraceMs:
      readPositiveInteger(env.RECONNECT_GRACE_SECONDS, 90) * 1_000,
    rateLimitWindowMs: readPositiveInteger(env.RATE_LIMIT_WINDOW_MS, 10_000),
    rateLimitMax: readPositiveInteger(env.RATE_LIMIT_MAX, 80),
    trustProxy: env.TRUST_PROXY?.trim().toLowerCase() === "true"
  };
}
