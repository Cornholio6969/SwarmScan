import bcrypt from "bcryptjs";
import { Router } from "express";
import { z } from "zod";
import { pool, query } from "../db/pool.js";
import { requireWorker } from "../middleware.js";

export const workersRouter = Router();

workersRouter.post("/register", async (req, res) => {
  const body = z.object({
    name: z.string().min(1).max(120),
    api_key: z.string().min(8),
    max_rate: z.number().int().positive()
  }).parse(req.body);
  const hash = await bcrypt.hash(body.api_key, 12);
  const result = await query<{ id: string }>(
    "INSERT INTO workers (name, api_key_hash, max_rate, status, last_seen) VALUES ($1, $2, $3, 'online', now()) RETURNING id",
    [body.name, hash, body.max_rate]
  );
  res.status(201).json({ worker_id: result.rows[0].id });
});

workersRouter.post("/heartbeat", requireWorker, async (req, res) => {
  await query("UPDATE workers SET status = 'online', last_seen = now() WHERE id = $1", [req.worker!.id]);
  res.json({ ok: true });
});

workersRouter.post("/next-chunk", requireWorker, async (req, res) => {
  const result = await query<{
    chunk_id: string; job_id: string; cidr: string; ports: string; global_rate: number;
  }>(`
    WITH picked AS (
      SELECT c.id
      FROM scan_chunks c
      JOIN scan_jobs j ON j.id = c.job_id
      WHERE c.status = 'queued' AND j.status IN ('queued', 'running')
      ORDER BY j.created_at, c.id
      FOR UPDATE SKIP LOCKED
      LIMIT 1
    )
    UPDATE scan_chunks c
    SET status = 'running', worker_id = $1, attempts = attempts + 1, started_at = now()
    FROM picked, scan_jobs j
    WHERE c.id = picked.id AND j.id = c.job_id
    RETURNING c.id AS chunk_id, c.job_id, c.cidr, j.ports, j.global_rate
  `, [req.worker!.id]);

  if (!result.rowCount) return res.json({ chunk: null });
  await query("UPDATE scan_jobs SET status = 'running' WHERE id = $1 AND status = 'queued'", [result.rows[0].job_id]);
  const row = result.rows[0];
  res.json({ chunk: { ...row, rate: Math.min(row.global_rate, req.worker!.max_rate) } });
});

workersRouter.post("/submit-results", requireWorker, async (req, res) => {
  const body = z.object({
    job_id: z.string().uuid(),
    chunk_id: z.string().uuid(),
    results: z.array(z.object({
      ip: z.string().ip(),
      port: z.number().int().min(1).max(65535),
      protocol: z.string().default("tcp")
    }))
  }).parse(req.body);

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    for (const item of body.results) {
      await client.query(
        "INSERT INTO scan_results (job_id, chunk_id, worker_id, ip, port, protocol) VALUES ($1, $2, $3, $4, $5, $6)",
        [body.job_id, body.chunk_id, req.worker!.id, item.ip, item.port, item.protocol]
      );
    }
    await client.query("UPDATE scan_chunks SET status = 'done', finished_at = now() WHERE id = $1 AND worker_id = $2", [body.chunk_id, req.worker!.id]);
    await client.query(`
      UPDATE scan_jobs SET status = 'done'
      WHERE id = $1
      AND NOT EXISTS (SELECT 1 FROM scan_chunks WHERE job_id = $1 AND status IN ('queued', 'running'))
    `, [body.job_id]);
    await client.query("COMMIT");
    res.json({ ok: true });
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
});

workersRouter.post("/chunk-failed", requireWorker, async (req, res) => {
  const body = z.object({ chunk_id: z.string().uuid(), error: z.string().max(1000).optional() }).parse(req.body);
  await query(`
    UPDATE scan_chunks
    SET status = CASE WHEN attempts >= 3 THEN 'failed' ELSE 'queued' END,
        worker_id = NULL,
        finished_at = CASE WHEN attempts >= 3 THEN now() ELSE NULL END
    WHERE id = $1 AND worker_id = $2
  `, [body.chunk_id, req.worker!.id]);
  res.json({ ok: true });
});
