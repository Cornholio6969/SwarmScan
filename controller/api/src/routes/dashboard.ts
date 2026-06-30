import { Router } from "express";
import { query } from "../db/pool.js";

export const dashboardRouter = Router();

dashboardRouter.get("/summary", async (_req, res) => {
  await query("UPDATE workers SET status = 'offline' WHERE last_seen < now() - interval '90 seconds'");
  const workers = await query("SELECT id, name, max_rate, status, last_seen FROM workers ORDER BY name");
  const jobs = await query(`
    SELECT j.id, j.name, j.status, j.created_at,
      COUNT(DISTINCT c.id)::int AS chunk_count,
      COUNT(DISTINCT c.id) FILTER (WHERE c.status = 'done')::int AS chunks_done,
      COUNT(DISTINCT r.id)::int AS result_count
    FROM scan_jobs j
    LEFT JOIN scan_chunks c ON c.job_id = j.id
    LEFT JOIN scan_results r ON r.job_id = j.id
    GROUP BY j.id
    ORDER BY j.created_at DESC
    LIMIT 50
  `);
  res.json({ workers: workers.rows, jobs: jobs.rows });
});
