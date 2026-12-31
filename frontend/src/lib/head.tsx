import type { JSX } from "react";
import { SITE } from "@guffin/shared/lib/site";

const DESCRIPTION_LIMIT = 200;

export interface HeadProps {
  canonical?: string;
  description?: string;
  robots?: string;
  share?: {
    image: string | null;
    type?: "profile" | "video.movie" | "video.tv_show";
  };
  title?: string;
}

export function shareHead({
  description,
  image,
  title,
  type,
}: {
  description: string;
  image: string | null;
  title: string;
  type?: NonNullable<HeadProps["share"]>["type"];
}): HeadProps {
  return {
    description:
      description.length <= DESCRIPTION_LIMIT
        ? description
        : `${description.slice(0, DESCRIPTION_LIMIT - 1).trimEnd()}…`,
    share: { image, type },
    title,
  };
}

export function Head({
  canonical,
  description = SITE.description,
  robots,
  share,
  title = SITE.name,
}: HeadProps): JSX.Element {
  return (
    <>
      <title>{title}</title>
      <meta content={description} name="description" />
      {robots ? <meta content={robots} name="robots" /> : null}
      {canonical ? (
        <link href={`${SITE.url}${canonical}`} rel="canonical" />
      ) : null}
      {share ? (
        <>
          <meta content={title} property="og:title" />
          <meta content={description} property="og:description" />
          {share.image ? (
            <meta content={share.image} property="og:image" />
          ) : null}
          {share.type ? <meta content={share.type} property="og:type" /> : null}
          <meta
            content={share.image ? "summary_large_image" : "summary"}
            name="twitter:card"
          />
          <meta content={title} name="twitter:title" />
          <meta content={description} name="twitter:description" />
          {share.image ? (
            <meta content={share.image} name="twitter:image" />
          ) : null}
        </>
      ) : null}
    </>
  );
}
