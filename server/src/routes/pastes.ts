import crypto from "crypto";
import { NextFunction, Request, Response, Router } from "express";
import { initDb, pool } from "../db";

interface PasteRow {
  id: string;
  content: string;
  created_at: Date;
  expires_at: Date | null;
  max_views: number | null;
  view_count: number;
}

function generateId(): string {
  return crypto.randomBytes(6).toString("base64url");
}

function getEffectiveNow(req: Request): Date {
  if (process.env.TEST_MODE === "1") {
    const raw = req.headers["x-test-now-ms"];
    if (typeof raw === "string" && raw.trim() !== "") {
      const ms = Number(raw);
      if (Number.isFinite(ms)) {
        return new Date(ms);
      }
    }
  }
  return new Date();
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

async function fetchPasteAtomically(
  id: string,
  now: Date
): Promise<PasteRow | null> {
  await initDb();
  const result = await pool.query<PasteRow>(
    `
    UPDATE pastes
    SET view_count = view_count + 1
    WHERE id = $1
      AND (expires_at IS NULL OR expires_at > $2)
      AND (max_views IS NULL OR view_count < max_views)
    RETURNING id, content, created_at, expires_at, max_views, view_count
    `,
    [id, now]
  );

  return result.rows[0] ?? null;
}

export const apiPastesRouter = Router();

// Create and save a paste, returning its unique shareable URL
apiPastesRouter.post(
  "/",
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { content, ttl_seconds, max_views } = req.body ?? {};

      if (typeof content !== "string" || content.trim().length === 0) {
        res
          .status(400)
          .json({ error: "content is required and must be a non-empty string" });
        return;
      }

      if (ttl_seconds !== undefined && ttl_seconds !== null) {
        if (
          typeof ttl_seconds !== "number" ||
          !Number.isInteger(ttl_seconds) ||
          ttl_seconds < 1
        ) {
          res
            .status(400)
            .json({ error: "ttl_seconds must be an integer >= 1" });
          return;
        }
      }

      if (max_views !== undefined && max_views !== null) {
        if (
          typeof max_views !== "number" ||
          !Number.isInteger(max_views) ||
          max_views < 1
        ) {
          res.status(400).json({ error: "max_views must be an integer >= 1" });
          return;
        }
      }

      await initDb();

      const id = generateId();
      const expiresAt =
        typeof ttl_seconds === "number"
          ? new Date(Date.now() + ttl_seconds * 1000)
          : null;
      const maxViewsVal = typeof max_views === "number" ? max_views : null;

      await pool.query(
        `
        INSERT INTO pastes (id, content, expires_at, max_views)
        VALUES ($1, $2, $3, $4)
        `,
        [id, content, expiresAt, maxViewsVal]
      );

      const url = `${req.protocol}://${req.get("host")}/p/${id}`;
      res.status(201).json({ id, url });
    } catch (err) {
      next(err);
    }
  }
);

// Retrieve a paste (enforcing TTL and atomic max_views)
apiPastesRouter.get(
  "/:id",
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = String(req.params.id ?? "").trim();
      if (!id) {
        res.status(400).json({ error: "Invalid paste ID" });
        return;
      }

      const paste = await fetchPasteAtomically(id, getEffectiveNow(req));
      if (!paste) {
        res.status(404).json({ error: "Paste not found or expired" });
        return;
      }

      res.status(200).json({
        id: paste.id,
        content: paste.content,
        remaining_views:
          paste.max_views !== null
            ? Math.max(0, paste.max_views - paste.view_count)
            : null,
        expires_at: paste.expires_at ? paste.expires_at.toISOString() : null,
      });
    } catch (err) {
      next(err);
    }
  }
);

export const viewPasteRouter = Router();

// Display a paste as safe HTML
viewPasteRouter.get(
  "/:id",
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = String(req.params.id ?? "").trim();
      if (!id) {
        res.status(404).send("<h1>Paste not found</h1>");
        return;
      }

      const paste = await fetchPasteAtomically(id, getEffectiveNow(req));
      if (!paste) {
        res
          .status(404)
          .send(
            "<!doctype html><html><body><h1>404 - Paste not found or expired</h1></body></html>"
          );
        return;
      }

      const safeContent = escapeHtml(paste.content);
      res.status(200).send(`<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>Paste ${escapeHtml(paste.id)}</title></head>
<body>
  <pre>${safeContent}</pre>
</body>
</html>`);
    } catch (err) {
      next(err);
    }
  }
);
