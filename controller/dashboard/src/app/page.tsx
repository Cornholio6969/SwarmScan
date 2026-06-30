"use client";

import { Pause, Play, RotateCw, Square } from "lucide-react";
import { useEffect, useState } from "react";

type Worker = {
  id: string;
  name: string;
  max_rate: number;
  status: string;
  last_seen: string;
};

type Job = {
  id: string;
  name: string;
  status: string;
  created_at: string;
  chunk_count: number;
  chunks_done: number;
  result_count: number;
};

type Result = {
  ip: string;
  port: number;
  protocol: string;
  worker: string;
  created_at: string;
};

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3000";

export default function Dashboard() {
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [selectedJob, setSelectedJob] = useState<string | null>(null);
  const [results, setResults] = useState<Result[]>([]);
  const [loading, setLoading] = useState(true);

  async function refresh() {
    const response = await fetch(`${apiUrl}/api/dashboard/summary`, { cache: "no-store" });
    const data = await response.json();
    setWorkers(data.workers ?? []);
    setJobs(data.jobs ?? []);
    setLoading(false);
  }

  async function control(jobId: string, action: "pause" | "resume" | "cancel") {
    await fetch(`${apiUrl}/api/jobs/${jobId}/${action}`, { method: "POST" });
    await refresh();
  }

  useEffect(() => {
    refresh();
    const interval = setInterval(refresh, 5000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!selectedJob) return;
    fetch(`${apiUrl}/api/jobs/${selectedJob}/results`)
      .then((response) => response.json())
      .then((data) => setResults(data.results ?? []));
  }, [selectedJob, jobs]);

  return (
    <main>
      <header>
        <div>
          <p className="eyebrow">Distributed scanner control</p>
          <h1>SwarmScan</h1>
        </div>
        <button className="iconButton" onClick={refresh} title="Refresh" aria-label="Refresh">
          <RotateCw size={18} />
        </button>
      </header>

      <section className="warning">
        SwarmScan is intended for authorized security research, asset inventory, and internal network measurement. Only scan networks you own or have explicit permission to test.
      </section>

      <section className="grid">
        <div className="panel">
          <h2>Workers</h2>
          <table>
            <thead>
              <tr><th>Name</th><th>Status</th><th>Max rate</th><th>Last seen</th></tr>
            </thead>
            <tbody>
              {workers.map((worker) => (
                <tr key={worker.id}>
                  <td>{worker.name}</td>
                  <td><span className={`status ${worker.status}`}>{worker.status}</span></td>
                  <td>{worker.max_rate.toLocaleString()}</td>
                  <td>{new Date(worker.last_seen).toLocaleString()}</td>
                </tr>
              ))}
              {!workers.length && <tr><td colSpan={4}>{loading ? "Loading..." : "No workers registered"}</td></tr>}
            </tbody>
          </table>
        </div>

        <div className="panel">
          <h2>Jobs</h2>
          <table>
            <thead>
              <tr><th>Name</th><th>Status</th><th>Progress</th><th>Results</th><th></th></tr>
            </thead>
            <tbody>
              {jobs.map((job) => {
                const progress = job.chunk_count ? Math.round((job.chunks_done / job.chunk_count) * 100) : 0;
                return (
                  <tr key={job.id} onClick={() => setSelectedJob(job.id)} className={selectedJob === job.id ? "selected" : ""}>
                    <td>{job.name}</td>
                    <td><span className={`status ${job.status}`}>{job.status}</span></td>
                    <td>{progress}% ({job.chunks_done}/{job.chunk_count})</td>
                    <td>{job.result_count.toLocaleString()}</td>
                    <td className="actions">
                      <button onClick={(event) => { event.stopPropagation(); control(job.id, "pause"); }} title="Pause" aria-label="Pause"><Pause size={16} /></button>
                      <button onClick={(event) => { event.stopPropagation(); control(job.id, "resume"); }} title="Resume" aria-label="Resume"><Play size={16} /></button>
                      <button onClick={(event) => { event.stopPropagation(); control(job.id, "cancel"); }} title="Cancel" aria-label="Cancel"><Square size={16} /></button>
                    </td>
                  </tr>
                );
              })}
              {!jobs.length && <tr><td colSpan={5}>{loading ? "Loading..." : "No scan jobs yet"}</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      <section className="panel results">
        <h2>Results</h2>
        <table>
          <thead>
            <tr><th>IP</th><th>Port</th><th>Protocol</th><th>Worker</th><th>Time</th></tr>
          </thead>
          <tbody>
            {results.map((result, index) => (
              <tr key={`${result.ip}-${result.port}-${index}`}>
                <td>{result.ip}</td>
                <td>{result.port}</td>
                <td>{result.protocol}</td>
                <td>{result.worker}</td>
                <td>{new Date(result.created_at).toLocaleString()}</td>
              </tr>
            ))}
            {!results.length && <tr><td colSpan={5}>Select a job to view recent results</td></tr>}
          </tbody>
        </table>
      </section>
    </main>
  );
}
