import { sql } from "drizzle-orm";
import type { Hono } from "hono";
import {
  notifyEpisodes,
  notifyReleases,
  sendWeeklyDigests,
} from "#features/notifications";
import { pruneUnusedPictures } from "#features/posts.media";
import { admin } from "#lib/db";
import { route } from "#lib/route";

export const CRON_JOBS: Record<string, string> = {
  "*/20 * * * *": "/api/cron/home",
  "0 * * * *": "/api/cron/taste",
  "30 3 * * *": "/api/cron/prune",
  "15 * * * *": "/api/cron/alerts",
};

function cronJob(name: string, fallback: string, work: () => Promise<object>) {
  return { POST: route({ caller: "cron", fallback, name }, work) };
}

export const routes = {
  "/api/cron/alerts": cronJob("Scheduled alerts", "Alerts failed", async () => {
    const releases = await notifyReleases();
    const episodes = await notifyEpisodes();
    const digests = await sendWeeklyDigests();
    return { digests, episodes, releases };
  }),
  "/api/cron/home": cronJob("Home refresh", "Home refresh failed", async () => {
    await admin().call("refresh_home_pulse");
    return { refreshed: true };
  }),
  "/api/cron/prune": cronJob("Scheduled prune", "Prune failed", async () => {
    const { call, db } = admin();
    const notifications = await db.execute<{ removed: number }>(
      sql`select private.prune_notifications() as removed`,
    );
    const account = await call("prune_account_data");
    const pictures = await pruneUnusedPictures();
    return {
      account,
      notifications: notifications.rows[0]?.removed ?? 0,
      pictures,
    };
  }),
  "/api/cron/taste": cronJob(
    "Taste refresh",
    "Taste refresh failed",
    async () => {
      const rebuilt = await admin().call("refresh_taste_neighbors", {});
      return { rebuilt: rebuilt ?? 0 };
    },
  ),
};

const MINUTE = 60_000;

function matches(field: string, value: number): boolean {
  return field.split(",").some((part) => {
    const [range, step] = part.split("/");
    if (range === "*") return value % Number(step ?? 1) === 0;
    return Number(range) === value;
  });
}

export function dueJobs(now: Date): string[] {
  const time = [
    now.getUTCMinutes(),
    now.getUTCHours(),
    now.getUTCDate(),
    now.getUTCMonth() + 1,
    now.getUTCDay(),
  ];
  return Object.entries(CRON_JOBS)
    .filter(([schedule]) =>
      schedule.split(" ").every((field, i) => matches(field, time[i]!)),
    )
    .map(([, path]) => path);
}

async function runJob(app: Hono, path: string): Promise<void> {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret)
    return console.warn(`cron: CRON_SECRET missing, skipped ${path}`);
  const response = await app.request(path, {
    headers: { authorization: `Bearer ${secret}` },
    method: "POST",
  });
  if (!response.ok) console.warn(`cron: ${path} answered ${response.status}`);
}

function tick(app: Hono): void {
  for (const path of dueJobs(new Date()))
    runJob(app, path).catch((error: unknown) =>
      console.warn(`cron: ${path} failed`, error),
    );
}

export function startCron(app: Hono): void {
  setTimeout(
    () => {
      tick(app);
      setInterval(tick, MINUTE, app);
    },
    MINUTE - (Date.now() % MINUTE),
  );
}
