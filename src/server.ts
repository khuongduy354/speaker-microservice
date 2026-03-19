import express from "express";
import { getEventsHandler } from "./controllers/eventsController.js";
import { createLogger, getActiveLogFormat } from "./helper/logger.js";
import { serializeError } from "./helper/errors.js";

const port = Number(process.env.PORT ?? 3000);
const app = express();
const logger = createLogger("server");

const shutdownTimeoutMs = 10_000;
let shutdownInProgress = false;

app.get("/events", getEventsHandler);

app.use((_req, res) => {
  res.status(404).json({ error: "Not found" });
});

const server = app.listen(port, () => {
  logger.info("Server started", {
    port,
    logFormat: getActiveLogFormat(),
    url: `http://localhost:${port}`,
  });
});

function gracefulShutdown(signal: NodeJS.Signals): void {
  if (shutdownInProgress) {
    logger.warn("Shutdown already in progress", { signal });
    return;
  }

  shutdownInProgress = true;
  logger.info("Shutdown signal received", { signal });

  const timeout = setTimeout(() => {
    logger.error("Force exiting process after shutdown timeout", {
      timeoutMs: shutdownTimeoutMs,
    });
    process.exit(1);
  }, shutdownTimeoutMs);

  server.close((error) => {
    clearTimeout(timeout);

    if (error) {
      logger.error("Error while closing server", {
        signal,
        error: serializeError(error),
      });
      process.exit(1);
      return;
    }

    logger.info("Server closed gracefully", { signal });
    process.exit(0);
  });
}

process.on("SIGINT", () => gracefulShutdown("SIGINT"));
process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));

process.on("uncaughtException", (error) => {
  logger.error("Uncaught exception", { error: serializeError(error) });
  gracefulShutdown("SIGTERM");
});

process.on("unhandledRejection", (reason) => {
  logger.error("Unhandled promise rejection", {
    reason: serializeError(reason),
  });
});
