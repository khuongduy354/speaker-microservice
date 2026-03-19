import express from "express";
import { getEventsHandler } from "./controllers/eventsController.js";
import { createLogger, getActiveLogFormat } from "./helper/logger.js";

const port = Number(process.env.PORT ?? 3000);
const app = express();
const logger = createLogger("server");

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
