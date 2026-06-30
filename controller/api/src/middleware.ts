import type { Request, Response, NextFunction } from "express";
import bcrypt from "bcryptjs";
import { query } from "./db/pool.js";

declare global {
  namespace Express {
    interface Request {
      worker?: { id: string; name: string; max_rate: number };
    }
  }
}

export async function requireWorker(req: Request, res: Response, next: NextFunction) {
  const workerId = req.header("x-worker-id");
  const apiKey = req.header("x-api-key");
  if (!workerId || !apiKey) return res.status(401).json({ error: "worker credentials required" });

  const worker = await query<{ id: string; name: string; api_key_hash: string; max_rate: number }>(
    "SELECT id, name, api_key_hash, max_rate FROM workers WHERE id = $1",
    [workerId]
  );
  if (!worker.rowCount) return res.status(401).json({ error: "invalid worker credentials" });

  const row = worker.rows[0];
  if (!(await bcrypt.compare(apiKey, row.api_key_hash))) {
    return res.status(401).json({ error: "invalid worker credentials" });
  }

  req.worker = { id: row.id, name: row.name, max_rate: row.max_rate };
  return next();
}
