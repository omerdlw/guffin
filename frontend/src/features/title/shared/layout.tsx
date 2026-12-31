import { type CSSProperties, type JSX, type ReactNode } from "react";
import {
  cn,
  CHAPTERS_GAP,
  COLUMNS_CLASS,
  CONTAINER_CLASS,
  DETAIL,
  FILM_CONTAINER_CLASS,
  HEADER_CLASS,
  HERO_HEADER_CLASS,
  MOVIE_HERO,
  PAGE_CLASS,
  pageBodyClass,
} from "@/design/tokens";
import { type TitleLogo, tmdbImageUrl } from "@guffin/shared/lib/tmdb";
import type { Fact, FactName } from "@/features/detail/page.model";
import {
  DetailExpose,
  DetailHeader,
  DetailPart,
  DetailWallStage,
} from "@/features/detail/theme";
import { DockClear } from "@/design/dock/control";
import { DockLink } from "@/design/dock/link";
import { tipProps } from "@/design/primitives/tip";

function FactNames({
  index,
  max,
  names,
}: {
  index: number;
  max: number;
  names: readonly FactName[];
}) {
  const visible = names.slice(0, max);
  const hidden = names.slice(max);
  return (
    <>
      {visible.map((name, at) => {
        const text = (
          <DetailExpose index={index} part="value" text={name.text} />
        );
        return (
          <span key={`${name.text}-${at}`}>
            {name.href ? (
              <DetailPart as="span" index={index} name="value">
                <DockLink
                  aria-label={name.text}
                  href={name.href}
                  variant="reveal"
                  {...tipProps(name.text, { image: name.image, side: "top" })}
                >
                  {text}
                </DockLink>
              </DetailPart>
            ) : (
              text
            )}
          </span>
        );
      })}
      {hidden.length > 0 ? (
        <span
          {...tipProps(hidden.map((name) => name.text).join(", "))}
          className="inline-block cursor-help"
        >
          <DetailExpose
            className="text-ui-sm font-bold text-ui-foreground-muted"
            index={index}
            part="value"
            text={`+${hidden.length}`}
          />
        </span>
      ) : null}
    </>
  );
}

function FactText({ children, index }: { children: string; index: number }) {
  return <DetailExpose index={index} part="value" text={children} />;
}

export const namesFact = (
  label: string,
  max: number,
  names: readonly FactName[],
): Fact => ({
  label,
  value: (index) => <FactNames index={index} max={max} names={names} />,
});

export const textFact = (label: string, text: string): Fact => ({
  label,
  value: (index) => <FactText index={index}>{text}</FactText>,
});

export function DetailCredits({
  children,
  facts,
}: {
  children?: ReactNode;
  facts: readonly Fact[];
}): JSX.Element | null {
  if (facts.length === 0 && !children) return null;
  return (
    <dl className={MOVIE_HERO.factGrid}>
      {facts.map((fact, index) => (
        <DetailPart
          className={MOVIE_HERO.factCell}
          index={index}
          key={fact.label}
          name="row"
        >
          <dt className={MOVIE_HERO.creditLabel}>
            <DetailExpose index={index} part="label" text={fact.label} />
          </dt>
          <dd className={MOVIE_HERO.factValue}>{fact.value(index)}</dd>
        </DetailPart>
      ))}
      {children}
    </dl>
  );
}

export function DetailHeroFacts({
  certificate = null,
  facts,
  genres = "",
}: {
  certificate?: string | null;
  facts: readonly string[];
  genres?: string;
}): JSX.Element {
  const lead = certificate ? 1 : 0;
  return (
    <ul className={MOVIE_HERO.facts}>
      {certificate ? (
        <DetailPart as="li" className={MOVIE_HERO.fact} index={0} name="meta">
          <span
            aria-label={`Rated ${certificate}`}
            className={MOVIE_HERO.plate}
          >
            {certificate}
          </span>
        </DetailPart>
      ) : null}
      {facts.map((fact, index) => (
        <DetailPart
          as="li"
          className={MOVIE_HERO.fact}
          index={lead + index}
          key={fact}
          name="meta"
        >
          {fact}
        </DetailPart>
      ))}
      {genres ? (
        <DetailPart
          as="li"
          className={cn(MOVIE_HERO.fact, MOVIE_HERO.genres)}
          index={lead + facts.length}
          name="meta"
        >
          {genres}
        </DetailPart>
      ) : null}
    </ul>
  );
}

function DetailMain({
  children,
  className,
  container = CONTAINER_CLASS,
  intermission,
  wall,
}: {
  children: ReactNode;
  className: string;
  container?: string;
  intermission: ReactNode;
  wall: ReactNode;
}): JSX.Element {
  return (
    <main id="main" className={`${className} overflow-x-clip ${PAGE_CLASS}`}>
      <DockClear extra="2rem" />
      {intermission}
      <DetailWallStage wall={wall}>
        <div className={container}>{children}</div>
      </DetailWallStage>
    </main>
  );
}

export function DetailLayout({
  after,
  backdrop,
  className,
  header,
  hero = false,
  intermission,
  main,
  tall = false,
  wall,
}: {
  after?: ReactNode;
  backdrop: ReactNode | null;
  className: string;
  header: ReactNode;
  hero?: boolean;
  intermission: ReactNode;
  main: ReactNode;
  tall?: boolean;
  wall: ReactNode;
}): JSX.Element {
  return (
    <DetailMain className={className} intermission={intermission} wall={wall}>
      {backdrop}

      <div className={cn(pageBodyClass(Boolean(backdrop), tall), CHAPTERS_GAP)}>
        <div className={cn(COLUMNS_CLASS, CHAPTERS_GAP)}>
          <header className={hero ? HERO_HEADER_CLASS : HEADER_CLASS}>
            {header}
          </header>

          {main}
        </div>

        {after}
      </div>
    </DetailMain>
  );
}

const LOGO_WIDTH = 500;

const MONO_SPAN = 0.86;

export function logoMeasure(logo: TitleLogo): CSSProperties {
  const span = Math.sqrt(logo.aspect) * (logo.mono ? MONO_SPAN : 1);
  return {
    "--logo-aspect": logo.aspect.toFixed(3),
    "--logo-span": span.toFixed(3),
  } as CSSProperties;
}

export function LogoImage({
  alt,
  className = DETAIL.logoArea,
  logo,
  priority,
}: {
  alt: string;
  className?: string;
  logo: TitleLogo;
  priority?: "high" | "low";
}): JSX.Element {
  return (
    <img
      alt={alt}
      height={Math.round(LOGO_WIDTH / logo.aspect)}
      src={tmdbImageUrl("logo", logo.path, "w500") ?? undefined}
      srcSet={`${tmdbImageUrl("logo", logo.path, "w500")} 1x, ${tmdbImageUrl("logo", logo.path, "original")} 2x`}
      style={logoMeasure(logo)}
      width={LOGO_WIDTH}
      fetchPriority={priority}
      className={cn(className, logo.mono && DETAIL.logoMono)}
    />
  );
}

export function DetailLogo({
  logo,
  title,
}: {
  logo: TitleLogo;
  title: string;
}): JSX.Element {
  return (
    <DetailPart name="logo">
      <LogoImage alt={title} logo={logo} priority="high" />
    </DetailPart>
  );
}

export function Heading({
  actions,
  progress,
  title,
}: {
  actions?: ReactNode;
  progress?: number;
  title: string;
}) {
  return (
    <DetailHeader
      actions={actions}
      part="header"
      progress={progress}
      title={title}
    />
  );
}

export function DetailReviewsLayout({
  backdrop,
  className,
  header,
  intermission,
  main,
}: {
  backdrop: ReactNode | null;
  className: string;
  header: ReactNode;
  intermission: ReactNode;
  main: ReactNode;
}): JSX.Element {
  return (
    <DetailMain
      className={className}
      container={FILM_CONTAINER_CLASS}
      intermission={intermission}
      wall={null}
    >
      {backdrop}
      <div
        className={`${pageBodyClass(Boolean(backdrop), "short")} mx-auto max-w-3xl items-center`}
      >
        <header
          className="relative flex w-full min-w-0 flex-col items-center text-center"
          data-hero=""
        >
          {header}
        </header>
        <div className="flex w-full min-w-0 flex-col">{main}</div>
      </div>
    </DetailMain>
  );
}
