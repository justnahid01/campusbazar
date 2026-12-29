import type { NextFunction, Request, RequestHandler, Response } from "express";
import { z } from "zod";

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/** A MongoDB id as it appears in a URL: 24 hex characters. */
export const objectId = z.string().regex(/^[a-f\d]{24}$/i, "Invalid id");

/** Lets us use async route handlers without try/catch everywhere. */
export const wrap = (fn: (req: Request, res: Response) => Promise<unknown>): RequestHandler =>
  (req, res, next: NextFunction) => { fn(req, res).catch(next); };

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof HttpError) { res.status(err.status).json({ error: err.message }); return; }
  const e = err as { name?: string; type?: string; code?: number | string; issues?: { message: string; path: PropertyKey[] }[] };

  if (e?.name === "ZodError") {
    const first = e.issues?.[0];
    res.status(400).json({ error: first ? `${first.path.map(String).join(".") || "input"}: ${first.message}` : "Invalid input" });
    return;
  }
  if (e?.name === "MulterError") {
    const msg = e.code === "LIMIT_FILE_SIZE" ? "Image is too large (max 8 MB)"
      : e.code === "LIMIT_UNEXPECTED_FILE" || e.code === "LIMIT_FILE_COUNT" ? "Too many photos (max 5) or wrong upload field"
      : "Upload problem";
    res.status(400).json({ error: msg });
    return;
  }
  if (e?.type === "entity.parse.failed") { res.status(400).json({ error: "Invalid JSON" }); return; }
  if (e?.type === "entity.too.large") { res.status(413).json({ error: "Request is too large" }); return; }
  // Normal MongoDB mistakes become 4xx, not 500
  if (e?.code === 11000) { res.status(409).json({ error: "That already exists" }); return; }
  if (e?.name === "CastError" || e?.name === "ValidationError") { res.status(400).json({ error: "Invalid value" }); return; }
  console.error(err);
  res.status(500).json({ error: "Something went wrong on our side" });
}

/** Escape text so it can safely go inside a regular expression. */
export const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
