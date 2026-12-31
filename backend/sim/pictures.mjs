import { mkdir, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import sharp from "sharp";
import { pool } from "./tmdb.mjs";

const IMAGE = "https://image.tmdb.org/t/p/w780";

const fileOf = (key) => join(process.cwd(), ".media", ...key.split("/"));

export async function placePictures(pictures) {
  const missing = [];
  await pool(pictures, 8, async ({ height, key, path, width }) => {
    try {
      const response = await fetch(`${IMAGE}${path}`, {
        signal: AbortSignal.timeout(20_000),
      });
      if (!response.ok) throw new Error(`TMDB ${response.status}`);
      const bytes = await sharp(Buffer.from(await response.arrayBuffer()))
        .resize({ fit: "cover", height, width })
        .webp({ quality: 82 })
        .toBuffer();
      await mkdir(dirname(fileOf(key)), { recursive: true });
      await writeFile(fileOf(key), bytes);
    } catch {
      missing.push(key);
    }
  });
  return missing;
}

export async function dropPictures(keys) {
  for (const key of keys) await rm(fileOf(key), { force: true });
}
