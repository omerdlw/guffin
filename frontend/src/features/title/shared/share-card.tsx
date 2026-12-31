import type { CSSProperties, JSX } from "react";
import { ImageResponse } from "@vercel/og";
import { RADIUS, SHARE_CARD } from "@/design/tokens";
import { SITE } from "@guffin/shared/lib/site";

const SHARE_IMAGE_SIZE = Object.freeze({ height: 630, width: 1200 });

export const TITLE_LIMIT = 70;

export const TAGLINE_LIMIT = 110;

const POSTER = { height: 450, width: 300 };

const STAR_PATH =
  "M12 2.5l2.94 5.96 6.56.95-4.75 4.63 1.12 6.54L12 17.5l-5.87 3.08 1.12-6.54L2.5 9.41l6.56-.95z";

export interface ShareCard {
  backdrop: string | null;
  facts: string[];
  kind: string;
  line: string | null;
  poster: string | null;
  rating: string | null;
  tagline: string | null;
  title: string;
}

export function clip(
  text: string | null | undefined,
  limit: number,
): string | null {
  const value = text?.trim();
  if (!value) return null;
  return value.length <= limit
    ? value
    : `${value.slice(0, limit - 1).trimEnd()}…`;
}

function TextRow({
  children,
  color,
  size,
  style,
}: {
  children: string;
  color: string;
  size: number;
  style?: CSSProperties;
}): JSX.Element {
  return (
    <div style={{ color, display: "flex", fontSize: size, ...style }}>
      {children}
    </div>
  );
}

function Card({ card }: { card: ShareCard | null }): JSX.Element {
  const title = card?.title ?? SITE.name;
  return (
    <div
      style={{
        background: SHARE_CARD.ground,
        color: SHARE_CARD.ink,
        display: "flex",
        height: "100%",
        position: "relative",
        width: "100%",
      }}
    >
      {card?.backdrop ? (
        <img
          alt=""
          height={SHARE_IMAGE_SIZE.height}
          src={card.backdrop}
          style={{ objectFit: "cover", position: "absolute", inset: 0 }}
          width={SHARE_IMAGE_SIZE.width}
        />
      ) : null}
      <div
        style={{
          backgroundImage: SHARE_CARD.scrim,
          display: "flex",
          inset: 0,
          position: "absolute",
        }}
      />
      <div
        style={{
          alignItems: "center",
          display: "flex",
          gap: 56,
          height: "100%",
          padding: "0 72px",
          position: "relative",
          width: "100%",
        }}
      >
        {card?.poster ? (
          <img
            alt=""
            height={POSTER.height}
            src={card.poster}
            style={{
              border: `1px solid ${SHARE_CARD.line}`,
              borderRadius: RADIUS.md,
              objectFit: "cover",
            }}
            width={POSTER.width}
          />
        ) : null}
        <div
          style={{
            display: "flex",
            flex: 1,
            flexDirection: "column",
            gap: 18,
            minWidth: 0,
          }}
        >
          <div
            style={{
              color: SHARE_CARD.faint,
              display: "flex",
              fontSize: 24,
              letterSpacing: 6,
              textTransform: "uppercase",
            }}
          >
            {card ? `${SITE.name} · ${card.kind}` : SITE.description}
          </div>
          <div
            style={{
              display: "flex",
              fontSize: title.length > 34 ? 60 : 76,
              fontWeight: 700,
              lineHeight: 1.05,
            }}
          >
            {title}
          </div>
          {card && card.facts.length > 0 ? (
            <TextRow color={SHARE_CARD.muted} size={30}>
              {card.facts.join("  ·  ")}
            </TextRow>
          ) : null}
          {card?.line ? (
            <TextRow color={SHARE_CARD.muted} size={28}>
              {card.line}
            </TextRow>
          ) : null}
          {card?.tagline ? (
            <TextRow
              color={SHARE_CARD.faint}
              size={28}
              style={{ fontStyle: "italic" }}
            >
              {card.tagline}
            </TextRow>
          ) : null}
          {card?.rating ? (
            <div
              style={{
                alignItems: "center",
                alignSelf: "flex-start",
                background: SHARE_CARD.plate,
                border: `1px solid ${SHARE_CARD.line}`,
                borderRadius: RADIUS.shell,
                display: "flex",
                fontSize: 28,
                gap: 12,
                marginTop: 8,
                padding: "10px 22px",
              }}
            >
              <svg height="26" viewBox="0 0 24 24" width="26">
                <path d={STAR_PATH} fill={SHARE_CARD.star} />
              </svg>
              <span>{card.rating}</span>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export function render(card: ShareCard | null): ImageResponse {
  return new ImageResponse(<Card card={card} />, {
    ...SHARE_IMAGE_SIZE,
    headers: { "cache-control": "public, max-age=86400, s-maxage=604800" },
  });
}

export async function safely(
  read: () => Promise<ShareCard | null>,
): Promise<ShareCard | null> {
  try {
    return await read();
  } catch {
    return null;
  }
}
