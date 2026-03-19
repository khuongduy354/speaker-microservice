import express from "express";
import { getEventsHandler } from "./controllers/eventsController.js";

const port = Number(process.env.PORT ?? 3000);
const app = express();

app.get("/events", getEventsHandler);

app.use((_req, res) => {
  res.status(404).json({ error: "Not found" });
});

app.listen(port, () => {
  console.log(`Server listening on http://localhost:${port}`);
});
