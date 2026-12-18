import cors from "cors";
import express, { Application, NextFunction, Request, Response } from "express";
import morgan from "morgan";
import { pool } from "./db";
import { apiPastesRouter, viewPasteRouter } from "./routes/pastes";

const app: Application = express();

app.set("trust proxy", 1);
app.use(cors());
app.use(morgan("dev"));
app.use(express.json({ limit: "1mb" }));

app.get("/", (_req: Request, res: Response) => {
  res.status(200).json({ status: "ok" });
});

app.get("/api/healthz", async (_req: Request, res: Response) => {
  try {
    await pool.query("SELECT 1");
    res.status(200).json({ ok: true });
  } catch (err) {
    console.error("Health check failed:", err);
    res.status(500).json({ ok: false });
  }
});

app.use("/api/pastes", apiPastesRouter);
app.use("/p", viewPasteRouter);

// Handle malformed JSON bodies
app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
  if (
    err instanceof SyntaxError &&
    "status" in err &&
    (err as { status?: number }).status === 400
  ) {
    res.status(400).json({ error: "Invalid JSON payload" });
    return;
  }
  next(err);
});

// 404 fallback
app.use((_req: Request, res: Response) => {
  res.status(404).json({ error: "Not found" });
});

// Global error handler
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  console.error("Unhandled error:", err);
  res.status(500).json({ error: "Internal server error" });
});

export default app;
