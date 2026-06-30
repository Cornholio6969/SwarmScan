import { Router } from "express";
import { z } from "zod";
import { pool, query } from "../db/pool.js";
import { splitCidr } from "../services/chunks.js";
import { assertCidr, assertPorts, assertRate } from "../services/validation.js";

export const jobsRouter = Router();

jobsRouter.post("/", async (req, res) => {
  const body = z.object({
    name: z.string().min(1).max(160),
    target_cidrs: z.array(z.string()).min(1),
    ports: z.string().min(1),
    chunk_size: z.number().int().min(16).max(32),
    global_rate: z.number().int().positive()
  }).parse(req.body);

  body.target_cidrs.forEach(assertCidr);
  assertPorts(body.ports);
  assertRate(body.global_rate);
  const chunks = body.target_cidrs.flatMap((cidr) => splitCidr(cidr, body.chunk_size));

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const job = await client.query<{ id: string }>(
      "INSERT INTO scan_jobs (name, target_cidrs, ports, chunk_size, global_rate) VALUES ($1, $2, $3, $4, $5) RETURNING id",
      [body.name, body.target_cidrs, body.ports, body.chunk_size, body.global_rate]
    );
    for (const cidr of chunks) {
      await client.query("INSERT INTO scan_chunks (job_id, cidr) VALUES ($1, $2)", [job.rows[0].id, cidr]);
    }
    await client.query("COMMIT");
    res.status(201).json({ id: job.rows[0].id, chunks: chunks.length });
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
});

jobsRouter.get("/", async (_req, res) => {
  const result = await query(`
    SELECT j.*,
      COUNT(DISTINCT c.id)::int AS chunk_count,
      COUNT(DISTINCT c.id) FILTER (WHERE c.status = 'done')::int AS chunks_done,
      COUNT(DISTINCT r.id)::int AS result_count
    FROM scan_jobs j
    LEFT JOIN scan_chunks c ON c.job_id = j.id
    LEFT JOIN scan_results r ON r.job_id = j.id
    GROUP BY j.id
    ORDER BY j.created_at DESC
  `);
  res.json({ jobs: result.rows });
});

jobsRouter.get("/:id", async (req, res) => {
  const job = await query("SELECT * FROM scan_jobs WHERE id = $1", [req.params.id]);
  if (!job.rowCount) return res.status(404).json({ error: "job not found" });
  const chunks = await query("SELECT status, COUNT(*)::int FROM scan_chunks WHERE job_id = $1 GROUP BY status", [req.params.id]);
  res.json({ job: job.rows[0], chunks: chunks.rows });
});

for (const [route, status] of [["pause", "paused"], ["resume", "running"], ["cancel", "cancelled"]] as const) {
  jobsRouter.post(`/:id/${route}`, async (req, res) => {
    await query("UPDATE scan_jobs SET status = $1 WHERE id = $2", [status, req.params.id]);
    if (status === "cancelled") {
      await query("UPDATE scan_chunks SET status = 'cancelled' WHERE job_id = $1 AND status IN ('queued', 'running')", [req.params.id]);
    }
    res.json({ ok: true });
  });
}

jobsRouter.get("/:id/results", async (req, res) => {
  const result = await query(`
    SELECT r.ip, r.port, r.protocol, r.created_at, w.name AS worker
    FROM scan_results r
    JOIN workers w ON w.id = r.worker_id
    WHERE r.job_id = $1
    ORDER BY r.created_at DESC
    LIMIT 1000
  `, [req.params.id]);
  res.json({ results: result.rows });
});
