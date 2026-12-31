const DEFAULT_BASE = "https://api.themoviedb.org/3";
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

export function createTmdb() {
  const token = process.env.TMDB_READ_ACCESS_TOKEN?.trim();
  if (!token) {
    throw new Error(
      "TMDB_READ_ACCESS_TOKEN is missing. Add it to .env, the same token the app uses.",
    );
  }
  const base = (process.env.TMDB_API_BASE_URL?.trim() || DEFAULT_BASE).replace(
    /\/+$/,
    "",
  );
  let calls = 0;

  async function get(path, params = {}, attempt = 1) {
    const url = new URL(`${base}${path}`);
    for (const [key, value] of Object.entries({
      language: "en-US",
      ...params,
    })) {
      if (value !== undefined && value !== null)
        url.searchParams.set(key, String(value));
    }
    calls += 1;
    let response;
    try {
      response = await fetch(url, {
        headers: {
          accept: "application/json",
          authorization: `Bearer ${token}`,
        },
        signal: AbortSignal.timeout(20_000),
      });
    } catch (error) {
      if (attempt < 6) {
        await sleep(700 * attempt);
        return get(path, params, attempt + 1);
      }
      throw new Error(`TMDB unreachable (${path}): ${error.message}`);
    }
    if ((response.status === 429 || response.status >= 500) && attempt < 8) {
      await sleep(1000 * attempt);
      return get(path, params, attempt + 1);
    }
    if (response.status === 404) return null;
    if (response.status === 401) {
      throw new Error(
        "TMDB refused the token (401). Check TMDB_READ_ACCESS_TOKEN.",
      );
    }
    if (!response.ok) throw new Error(`TMDB ${response.status} on ${path}`);
    return response.json();
  }

  return { get, calls: () => calls };
}

export async function pool(items, size, work) {
  const queue = items.map((item, index) => [item, index]);
  const results = new Array(items.length);
  async function worker() {
    while (queue.length > 0) {
      const [item, index] = queue.shift();
      results[index] = await work(item, index);
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(size, items.length) }, worker),
  );
  return results;
}
