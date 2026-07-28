import { config as loadEnvironment } from "dotenv";
import { createPixelVoiceChessServer } from "./app.js";
import { loadConfig } from "./config.js";

loadEnvironment({ quiet: true });

const config = loadConfig();
const server = createPixelVoiceChessServer(config);

server.httpServer.listen(config.port, () => {
  console.log(`Pixel Voice Chess server listening on http://localhost:${config.port}`);
});

const shutdown = (): void => {
  void server.close().finally(() => process.exit(0));
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
