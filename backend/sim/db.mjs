import pg from "pg";

pg.types.setTypeParser(pg.types.builtins.INT8, Number);

const LOCAL = new Set(["localhost", "127.0.0.1", "::1"]);

export async function openPool(url, { max = 4, bulk = true } = {}) {
  if (!url) throw new Error("DATABASE_URL is missing. Add it to .env.");
  const parsed = new URL(url);
  const local =
    LOCAL.has(parsed.hostname) ||
    parsed.hostname.startsWith("/") ||
    parsed.searchParams.has("host");
  const pool = new pg.Pool({
    allowExitOnIdle: true,
    connectionString: url,
    idleTimeoutMillis: 30_000,
    max,
    options: bulk
      ? "-c session_replication_role=replica -c synchronous_commit=off -c statement_timeout=0"
      : "-c statement_timeout=0",
    ssl: local ? undefined : { rejectUnauthorized: true },
  });
  pool.on("connect", (client) => client.on("error", () => {}));
  pool.on("error", () => {});
  return {
    database: decodeURIComponent(parsed.pathname.slice(1)),
    host: parsed.hostname || "local socket",
    pool,
  };
}

export async function one(pool, text, values) {
  const { rows } = await pool.query(text, values);
  return rows[0] ? Object.values(rows[0])[0] : null;
}

export async function assertBulkSession(pool) {
  const client = await pool.connect();
  try {
    const role = await client.query("show session_replication_role");
    if (role.rows[0].session_replication_role !== "replica")
      throw new Error("not replica");
  } catch {
    throw new Error(
      "This database user can't switch triggers off (session_replication_role). Run the simulation as a superuser, for example the user that created the local database.",
    );
  } finally {
    client.release();
  }
}

export async function existing(pool, domain) {
  const total = Number(
    await one(pool, "select count(*) from public.auth_users"),
  );
  const simulated = Number(
    await one(
      pool,
      "select count(*) from public.auth_users where is_seed and email like $1",
      [`%@${domain}`],
    ),
  );
  return { real: total - simulated, simulated };
}

export async function usernames(pool) {
  const { rows } = await pool.query(
    "select username from public.accounts where username is not null",
  );
  return rows.map((row) => row.username);
}

export function isLocal(url) {
  try {
    const parsed = new URL(url);
    return (
      LOCAL.has(parsed.hostname) ||
      parsed.hostname === "" ||
      parsed.searchParams.has("host")
    );
  } catch {
    return false;
  }
}

export async function wipe(pool) {
  await pool.query(
    "select pg_terminate_backend(pid) from pg_stat_activity where datname = current_database() and pid <> pg_backend_pid()",
  );
  const { rows } = await pool.query(
    "select tablename from pg_tables where schemaname = 'public' order by 1",
  );
  const tables = rows.map((row) => `public."${row.tablename}"`).join(", ");
  await pool.query(`truncate ${tables} restart identity cascade`);
}

export async function finish(pool, log) {
  log("counters");
  await pool.query(`
    update public.reviews r set likes_count = coalesce(l.n, 0)
    from (select r2.id, count(rl.review_id)::int as n from public.reviews r2 left join public.review_likes rl on rl.review_id = r2.id group by r2.id) l
    where l.id = r.id and r.likes_count is distinct from coalesce(l.n, 0)`);
  await pool.query(`
    update public.account_series_reviews r set likes_count = l.n
    from (select author_id, tmdb_id, count(*)::int n from public.account_series_review_likes group by 1, 2) l
    where l.author_id = r.account_id and l.tmdb_id = r.tmdb_id and r.likes_count <> l.n`);
  await pool.query(`
    update public.lists l set
      items_count = (select count(*) from public.list_items i where i.list_id = l.id),
      likes_count = (select count(*) from public.list_likes x where x.list_id = l.id),
      reviews_count = (select count(*) from public.reviews r where r.list_id = l.id)`);
  log("film stats");
  await pool.query("select public.refresh_film_stats()");
  log("account stats");
  await pool.query(
    "select public.refresh_account_stats(a.id) from public.accounts a",
  );
  const accounts = Number(
    await one(pool, "select count(*) from public.accounts"),
  );
  const batch = 400;
  for (let done = 0; done < accounts; done += batch) {
    log(`taste neighbours ${Math.min(accounts, done + batch)}/${accounts}`);
    await pool.query("select public.refresh_taste_neighbors($1)", [batch]);
  }
  log("home pulse");
  await pool.query("select public.refresh_home_pulse()");
  log("analyze");
  await pool.query("analyze");
}
