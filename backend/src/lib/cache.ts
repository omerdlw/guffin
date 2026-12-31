import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { report } from "@omerdlw/core/utils";

interface Entry {
  at: number;
  body: string;
}

const FOLDER = join(process.cwd(), ".cache");

const MEMORY_BYTES = 50 * 1024 * 1024;

const memory = new Map<string, Entry>();

const pending = new Map<string, Promise<string>>();

let held = 0;

function hold(id: string, entry: Entry): void {
  drop(id);
  memory.set(id, entry);
  held += entry.body.length;
  for (const oldest of memory.keys()) {
    if (held <= MEMORY_BYTES) break;
    drop(oldest);
  }
}

function drop(id: string): void {
  held -= memory.get(id)?.body.length ?? 0;
  memory.delete(id);
}

const fileOf = (id: string) => join(FOLDER, id.slice(0, 2), `${id}.json`);

async function find(id: string): Promise<Entry | null> {
  const known = memory.get(id);
  if (known) return known;
  try {
    const entry = JSON.parse(await readFile(fileOf(id), "utf8")) as Entry;
    hold(id, entry);
    return entry;
  } catch {
    return null;
  }
}

async function keep(id: string, entry: Entry): Promise<void> {
  hold(id, entry);
  const file = fileOf(id);
  const draft = `${file}.${randomUUID()}`;
  try {
    await mkdir(join(FOLDER, id.slice(0, 2)), { recursive: true });
    await writeFile(draft, JSON.stringify(entry));
    await rename(draft, file);
  } catch (error) {
    report("Cache write", error, "warn");
  }
}

function refresh(id: string, load: () => Promise<string>): Promise<string> {
  const running = pending.get(id);
  if (running) return running;
  const run = load()
    .then(async (body) => {
      await keep(id, { at: Date.now(), body });
      return body;
    })
    .finally(() => pending.delete(id));
  pending.set(id, run);
  return run;
}

async function remember(
  key: string,
  seconds: number | null,
  load: () => Promise<string>,
): Promise<string> {
  const id = createHash("sha256").update(key).digest("hex");
  const entry = await find(id);
  if (!entry) return refresh(id, load);
  if (seconds !== null && Date.now() - entry.at >= seconds * 1000) {
    refresh(id, load).catch((error: unknown) => {
      if (!(error instanceof Refused)) report("Cache refresh", error, "warn");
    });
  }
  return entry.body;
}

export function cached<A extends unknown[], T>(
  name: string,
  work: (...args: A) => Promise<T>,
  { seconds = null }: { seconds?: number | null } = {},
): (...args: A) => Promise<T> {
  return async (...args) =>
    JSON.parse(
      await remember(JSON.stringify([name, args]), seconds, async () =>
        JSON.stringify(await work(...args)),
      ),
    ) as T;
}

class Refused extends Error {
  constructor(readonly response: Response) {
    super(`HTTP ${response.status}`);
  }
}

export async function cachedFetch(
  url: URL | string,
  init: RequestInit,
  seconds: number | undefined,
): Promise<Response> {
  if (seconds === undefined) return fetch(url, init);
  const language = new Headers(init.headers).get("accept-language");
  try {
    return new Response(
      await remember(
        JSON.stringify([String(url), language]),
        seconds,
        async () => {
          const response = await fetch(url, init);
          if (!response.ok) throw new Refused(response);
          return response.text();
        },
      ),
    );
  } catch (error) {
    if (error instanceof Refused) return error.response.clone();
    throw error;
  }
}
