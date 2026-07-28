import { createServer, type Server as HttpServer } from "node:http";
import cors from "cors";
import express, { type Express } from "express";
import { rateLimit } from "express-rate-limit";
import { Server } from "socket.io";
import type {
  ClientToServerEvents,
  InterServerEvents,
  ServerToClientEvents,
  SocketData
} from "@pixel-voice-chess/shared";
import { loadConfig, type ServerConfig } from "./config.js";
import { RoomService } from "./game/RoomService.js";
import { InMemoryGameRoomRepository } from "./rooms/InMemoryGameRoomRepository.js";
import { registerGameSockets } from "./sockets/registerGameSockets.js";
import { createSocketRateLimiter } from "./sockets/socketRateLimiter.js";

export interface PixelVoiceChessServer {
  app: Express;
  httpServer: HttpServer;
  io: Server<
    ClientToServerEvents,
    ServerToClientEvents,
    InterServerEvents,
    SocketData
  >;
  roomService: RoomService;
  close(): Promise<void>;
}

export function createPixelVoiceChessServer(
  config: ServerConfig = loadConfig()
): PixelVoiceChessServer {
  const app = express();
  const httpServer = createServer(app);
  const allowed = new Set(config.corsOrigins);
  const corsOptions: cors.CorsOptions = {
    origin(origin, callback) {
      if (!origin || allowed.has(origin)) callback(null, true);
      else callback(new Error("Origin not allowed"));
    },
    methods: ["GET", "POST"],
    credentials: true
  };

  app.disable("x-powered-by");
  if (config.trustProxy) app.set("trust proxy", 1);
  app.use(cors(corsOptions));
  app.use(express.json({ limit: "8kb" }));
  app.use(
    rateLimit({
      windowMs: config.rateLimitWindowMs,
      limit: config.rateLimitMax,
      standardHeaders: "draft-8",
      legacyHeaders: false
    })
  );
  app.get("/health", (_request, response) => {
    response.status(200).json({
      status: "ok",
      service: "pixel-voice-chess-server",
      timestamp: new Date().toISOString()
    });
  });

  const io = new Server<
    ClientToServerEvents,
    ServerToClientEvents,
    InterServerEvents,
    SocketData
  >(httpServer, {
    cors: corsOptions,
    maxHttpBufferSize: 16_384,
    pingInterval: 10_000,
    pingTimeout: 8_000,
    transports: ["websocket", "polling"]
  });

  const repository = new InMemoryGameRoomRepository();
  const roomService = new RoomService(repository, config);
  const disposeSockets = registerGameSockets(
    io,
    roomService,
    createSocketRateLimiter(config.rateLimitWindowMs, config.rateLimitMax)
  );

  return {
    app,
    httpServer,
    io,
    roomService,
    async close() {
      disposeSockets();
      await new Promise<void>((resolve) => io.close(() => resolve()));
      if (httpServer.listening) {
        await new Promise<void>((resolve, reject) => {
          httpServer.close((error) => (error ? reject(error) : resolve()));
        });
      }
    }
  };
}
