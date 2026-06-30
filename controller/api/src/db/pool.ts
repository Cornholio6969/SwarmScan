import pg from "pg";

export const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL
});

export async function query<T>(text: string, params: unknown[] = []) {
  return pool.query<T>(text, params);
}
