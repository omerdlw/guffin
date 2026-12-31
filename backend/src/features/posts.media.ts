import { and, inArray, isNull, lt, sql } from "drizzle-orm";
import { bodyLimit } from "hono/body-limit";
import { report, UserError } from "@omerdlw/core/utils";
import {
  POST_MEDIA,
  POST_MEDIA_URL,
  type PostPicture,
} from "@guffin/shared/features/posts/model";
import { mediaUrl } from "@guffin/shared/features/settings/media";
import { DAY_MS } from "@guffin/shared/lib/format";
import { admin } from "#lib/db";
import { route } from "#lib/route";
import { postMedia } from "#lib/schema";
import { MEDIA_CACHE, mediaBucket, sniffImage } from "#lib/storage";

const TOO_LARGE = "That image is too large. Try a smaller one";

const NOT_A_PICTURE = "Use a JPEG, PNG or WebP image";

const QUALITY = 86;

const PIXELS_MAX = 50_000_000;

const PRUNED_AT_ONCE = 500;

export const limitUploads = bodyLimit({
  maxSize: POST_MEDIA.maxBytes,
  onError: (context) => context.json({ error: TOO_LARGE }, 413),
});

async function redraw(bytes: Uint8Array) {
  if (!sniffImage(bytes)) throw new UserError(NOT_A_PICTURE, 415);
  const { default: sharp } = await import("sharp");
  try {
    return await sharp(bytes, { limitInputPixels: PIXELS_MAX })
      .rotate()
      .resize({
        fit: "inside",
        height: POST_MEDIA.maxEdge,
        width: POST_MEDIA.maxEdge,
        withoutEnlargement: true,
      })
      .webp({ quality: QUALITY })
      .toBuffer({ resolveWithObject: true });
  } catch {
    throw new UserError(NOT_A_PICTURE, 415);
  }
}

export async function uploadPicture(
  userId: string,
  request: Request,
): Promise<PostPicture> {
  const bytes = new Uint8Array(await request.arrayBuffer());
  if (bytes.byteLength === 0) throw new UserError("Choose an image", 400);
  if (bytes.byteLength > POST_MEDIA.maxBytes)
    throw new UserError(TOO_LARGE, 413);

  const { rows } = await admin().db.execute<{ allowed: boolean }>(
    sql`select private.may_post(${userId}::uuid) as allowed`,
  );
  if (!rows[0]?.allowed)
    throw new UserError("Your account can't post right now", 403);

  const { data, info } = await redraw(bytes);
  const id = crypto.randomUUID();
  const key = `post/${userId}/${id}.webp`;
  const { height, width } = info;
  await admin()
    .db.insert(postMedia)
    .values({ accountId: userId, height, id, key, width });
  await (
    await mediaBucket()
  ).put(key, new Uint8Array(data), {
    httpMetadata: { cacheControl: MEDIA_CACHE, contentType: "image/webp" },
  });
  return { alt: "", height, id, url: mediaUrl(key), width };
}

export async function removePostPictures(
  keys: readonly string[],
): Promise<void> {
  if (keys.length === 0) return;
  try {
    await (await mediaBucket()).delete([...keys]);
  } catch (error) {
    report("Post pictures", error);
  }
}

export async function pruneUnusedPictures(now = new Date()): Promise<number> {
  const { db } = admin();
  const old = db
    .select({ id: postMedia.id })
    .from(postMedia)
    .where(
      and(
        isNull(postMedia.postId),
        lt(postMedia.createdAt, new Date(now.getTime() - DAY_MS).toISOString()),
      ),
    )
    .limit(PRUNED_AT_ONCE)
    .for("update", { skipLocked: true });
  const gone = await db
    .delete(postMedia)
    .where(and(inArray(postMedia.id, old), sql`${postMedia.postId} is null`))
    .returning({ key: postMedia.key });
  await removePostPictures(gone.map(({ key }) => key));
  return gone.length;
}

export const routes = {
  [POST_MEDIA_URL]: {
    POST: route(
      {
        caller: "user",
        fallback: "Couldn't upload your image. Please try again",
        limit: { perMinute: 20, scope: "post-media" },
        name: "Post picture",
      },
      ({ request, user }) => uploadPicture(user.id, request),
    ),
  },
};
