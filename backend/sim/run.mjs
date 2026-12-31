import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { loadCatalog } from "./catalog.mjs";
import { buildFixture } from "./fixture.mjs";
import { EMAIL_DOMAIN } from "./people.mjs";
import { dropPictures, placePictures } from "./pictures.mjs";
import { createSink } from "./sink.mjs";
import { simulate } from "./simulate.mjs";

const argv = process.argv.slice(2);
const flag = (name) => argv.includes(`--${name}`);
const option = (name, fallback) => {
  const index = argv.indexOf(`--${name}`);
  return index >= 0 && argv[index + 1] !== undefined
    ? argv[index + 1]
    : fallback;
};

const startedAt = Date.now();
const log = (...parts) =>
  console.log(`[${((Date.now() - startedAt) / 1000).toFixed(0)}s]`, ...parts);

export function balance(people, world) {
  const rows = [];
  for (const kind of ["movie", "series"]) {
    const titles = kind === "movie" ? world.movies : world.series;
    const watchers = new Array(titles.length).fill(0);
    const likes = new Array(titles.length).fill(0);
    const rated = new Array(titles.length).fill(0);
    for (const person of people) {
      const index = kind === "movie" ? person.films : person.shows;
      for (const [idx, state] of index) {
        watchers[idx] += 1;
        if (state.liked) likes[idx] += 1;
        if (state.rated) rated[idx] += 1;
      }
    }
    const order = [...watchers.keys()].sort(
      (a, b) => watchers[b] - watchers[a],
    );
    const top = (values, n) =>
      order.slice(0, n).reduce((sum, idx) => sum + values[idx], 0) /
      Math.min(n, order.length);
    const touched = watchers.filter((count) => count > 0).length;
    rows.push({
      kind,
      titles: titles.length,
      touched,
      top10: Math.round(top(watchers, 10)),
      top50: Math.round(top(watchers, 50)),
      likesTop50: Math.round(top(likes, 50)),
      ratedTop50: Math.round(top(rated, 50)),
      leaders: order.slice(0, 5).map((idx) => titles[idx].title),
    });
  }
  return rows;
}

export function printBalance(rows) {
  console.log("\nengagement per title (average over the most watched titles):");
  for (const row of rows) {
    console.log(
      `  ${row.kind.padEnd(7)} ${String(row.titles).padStart(5)} titles, ${String(row.touched).padStart(5)} with an audience · top 10 ${String(row.top10).padStart(5)} watchers · top 50 ${String(row.top50).padStart(5)} watchers, ${String(row.likesTop50).padStart(4)} likes, ${String(row.ratedTop50).padStart(4)} ratings`,
    );
    console.log(`          most watched: ${row.leaders.join(" · ")}`);
  }
}

async function main() {
  if (existsSync(".env")) process.loadEnvFile(".env");
  const users = Number(option("users", 2000));
  const seed = Number(option("seed", 20261220));
  const dry = flag("dry");
  if (!(users >= 10 && users <= 50_000))
    throw new Error("--users must be between 10 and 50000");
  const catalog = flag("fixture") ? buildFixture() : loadCatalog();
  log(
    `${flag("fixture") ? "made-up" : "TMDB"} catalog: ${catalog.movies.length} films, ${catalog.series.length} series`,
  );

  let db = null;
  let sql = null;
  let taken = [];
  if (!dry) {
    sql = await import("./db.mjs");
    const { assertBulkSession, existing, isLocal, openPool, usernames, wipe } =
      sql;
    if (!flag("yes")) {
      throw new Error(
        "This writes to the database in DATABASE_URL. Pass --yes to go ahead (and --reset to replace an earlier simulation).",
      );
    }
    if (flag("reset") && !isLocal(process.env.DATABASE_URL)) {
      throw new Error(
        "--reset empties every table, so it only runs against a local database (localhost).",
      );
    }
    db = await openPool(process.env.DATABASE_URL, {
      max: Number(option("concurrency", 3)) + 1,
    });
    await assertBulkSession(db.pool);
    log(`database ${db.host}/${db.database}`);
    const found = await existing(db.pool, EMAIL_DOMAIN);
    if (found.simulated > 0 && !flag("reset")) {
      throw new Error(
        `A simulation is already loaded (${found.simulated} accounts). Run \`npm run sim -- --yes --reset\` to replace it.`,
      );
    }
    if (flag("reset")) {
      log("reset: emptying every table");
      const old = await db.pool.query(
        "select m.key from public.post_media m join public.auth_users u on u.id = m.account_id where u.is_seed",
      );
      await wipe(db.pool);
      await dropPictures(old.rows.map(({ key }) => key));
      found.real = 0;
      found.simulated = 0;
      log("reset: done");
    }
    if (found.real > 0) {
      log(
        `keeping ${found.real} real account(s); the simulation is added next to them`,
      );
      await db.pool.query(
        "truncate public.film_catalog, public.film_stats, public.series_airing, public.home_pulse, public.taste_neighbors, public.taste_built",
      );
      taken = await usernames(db.pool);
    }
  }

  const sink = createSink(db?.pool ?? null, {
    concurrency: Number(option("concurrency", 3)),
  });
  const local = db !== null && sql.isLocal(process.env.DATABASE_URL);
  const pictures =
    local && !flag("fixture") ? Number(option("pictures", 240)) : 0;
  const result = await simulate({
    catalog,
    log,
    pictures,
    seed,
    sink,
    taken,
    users,
  });
  await sink.drain();
  log("rows written");
  const tables = Object.entries(sink.written).sort((a, b) => b[1] - a[1]);
  for (const [table, count] of tables)
    console.log(`  ${table.padEnd(28)} ${count.toLocaleString().padStart(12)}`);
  printBalance(balance(result.people, result.world));
  if (db) {
    if (result.pictures.length > 0) {
      log(`fetching ${result.pictures.length} pictures`);
      const missing = await placePictures(result.pictures);
      await db.pool.query(
        "delete from public.post_media where key = any($1::text[])",
        [missing],
      );
      if (missing.length > 0) log(`${missing.length} could not be fetched`);
    }
    await sql.finish(db.pool, log);
    await db.pool.end();
    log("done. Run `npm run sim:verify` to check it.");
  }
}

if (resolve(process.argv[1] ?? "") === import.meta.filename) {
  main().catch((error) => {
    console.error(error.message ?? error);
    process.exit(1);
  });
}
