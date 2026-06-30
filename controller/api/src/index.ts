import "dotenv/config";
import cors from "cors";
import express from "express";
import { dashboardRouter } from "./routes/dashboard.js";
import { jobsRouter } from "./routes/jobs.js";
import { workersRouter } from "./routes/workers.js";

const app = express();
const port = Number(process.env.PORT ?? 3000);

app.use(cors());
app.use(express.json({ limit: "2mb" }));

app.get("/healthz", (_req, res) => res.json({ ok: true }));
app.use("/api/workers", workersRouter);
app.use("/api/jobs", jobsRouter);
app.use("/api/dashboard", dashboardRouter);

app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  const message = error instanceof Error ? error.message : "unknown error";
  console.error(message);
  res.status(400).json({ error: message });
});

app.listen(port, () => {
  console.log(`SwarmScan API listening on ${port}`);
});
