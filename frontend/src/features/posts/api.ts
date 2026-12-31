import {
  POST_MEDIA,
  POST_MEDIA_URL,
  type PostPicture,
  type PostTag,
} from "@guffin/shared/features/posts/model";
import type {
  MovieSearchResponse,
  PersonSearchResponse,
  SeriesSearchResponse,
} from "@guffin/shared/features/search/model";
import { prepareImage } from "@/features/settings/upload";
import { requestJson } from "@/lib/http";

const TAG_KINDS = "movies,series,people";

export const TAG_QUERY_MIN = 2;

export async function uploadPicture(file: File): Promise<PostPicture> {
  const image = await prepareImage(file, { maxEdge: POST_MEDIA.maxEdge });
  return requestJson<PostPicture>(POST_MEDIA_URL, {
    body: image,
    headers: { "content-type": image.type },
    method: "POST",
    notifyOnError: false,
  });
}

type Hits<T extends { hits: unknown[] }> = Partial<Pick<T, "hits">> | undefined;

interface TagAnswer {
  data?: {
    movies?: Hits<MovieSearchResponse>;
    people?: Hits<PersonSearchResponse>;
    series?: Hits<SeriesSearchResponse>;
  };
}

export async function findTags(
  query: string,
  signal: AbortSignal,
): Promise<PostTag[]> {
  const { data } = await requestJson<TagAnswer>(
    `/api/search?${new URLSearchParams({ kinds: TAG_KINDS, q: query })}`,
    { notifyOnError: false, signal },
  );
  const titles = (kind: "movie" | "series") =>
    ((kind === "movie" ? data?.movies : data?.series)?.hits ?? []).map(
      ({ id, posterPath, score, title }) => ({
        score,
        tag: { id, imagePath: posterPath, kind, name: title } as PostTag,
      }),
    );
  const people = (data?.people?.hits ?? []).map(
    ({ id, name, profilePath, score }) => ({
      score,
      tag: { id, imagePath: profilePath, kind: "person", name } as PostTag,
    }),
  );
  return [...titles("movie"), ...titles("series"), ...people]
    .sort((a, b) => b.score - a.score)
    .map(({ tag }) => tag);
}
