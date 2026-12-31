import {
  type CSSProperties,
  type JSX,
  memo,
  type KeyboardEvent,
  type PointerEvent,
  type RefObject,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { titleHref } from "@guffin/shared/lib/site";
import { tmdbImageUrl } from "@guffin/shared/lib/tmdb";
import type {
  PersonAge,
  PersonWork,
} from "@guffin/shared/features/person/model";
import {
  BAND_TITLE,
  BLEED_CLASS,
  cn,
  CONTAINER_CLASS,
  LABEL,
} from "@/design/tokens";
import { DockClear } from "@/design/dock/control";
import { DockLink } from "@/design/dock/link";
import { useSeen } from "@/features/log/movie/state";
import { backdropAttributes } from "@/lib/backdrop-store";
import { sharedEngine } from "@/motion/core/engine";
import { followPage } from "@/motion/core/scroll";
import { playAges, ROWS, topOf, wayThrough } from "@/motion/effects/ages";
import { cursorProps } from "@/motion/cursor/props";
import { careerBars } from "./page.model";
import { PersonSection } from "./theme";

const SHARP_AFTER = 350;

const PICTURES_BEHIND = 2;
const PICTURES_AHEAD = 4;

const KEYS_APART = 700;
const KEYS_FAR = 5;

const roleOf = ({ detail }: PersonWork): string | null =>
  detail?.startsWith("as ") ? detail : null;

const nameOf = ({ figure, work, kind }: PersonAge): string =>
  [
    kind === "age" ? `Aged ${figure}` : String(figure),
    work.year && kind === "age" ? `${work.title} (${work.year})` : work.title,
    roleOf(work),
  ]
    .filter(Boolean)
    .join(", ");

function useRest(at: number): number | null {
  const [rested, setRested] = useState<number | null>(null);
  useEffect(() => {
    const timer = setTimeout(() => setRested(at), SHARP_AFTER);
    return () => clearTimeout(timer);
  }, [at]);
  return rested === at ? at : null;
}

function useStop(section: RefObject<HTMLElement | null>, count: number) {
  return useSyncExternalStore(
    (change) => {
      const { scroll, viewport } = sharedEngine();
      const leave = [scroll.subscribe(change), viewport.subscribe(change)];
      return () => leave.forEach((stop) => stop());
    },
    () =>
      section.current ? Math.round(wayThrough(section.current, count)) : 0,
    () => 0,
  );
}

const Still = memo(function Still({
  index,
  isSharp,
  load,
  work: { backdropPath, posterPath },
}: {
  index: number;
  isSharp: boolean;
  load: boolean;
  work: PersonWork;
}): JSX.Element {
  const light = backdropPath
    ? tmdbImageUrl("backdrop", backdropPath, "w1280")
    : tmdbImageUrl("poster", posterPath, "w780");
  const whole = tmdbImageUrl("backdrop", backdropPath, "original");
  return (
    <div
      className="age-still"
      style={{
        visibility: index === 0 ? "visible" : "hidden",
        zIndex: -index,
      }}
    >
      <div className="age-view">
        <img alt="" decoding="async" src={load && light ? light : undefined} />
        <img
          alt=""
          decoding="async"
          src={load && isSharp && whole ? whole : undefined}
        />
      </div>
    </div>
  );
});

const Words = memo(function Words({
  age: { figure, kind, work },
  isFirst,
  isShown,
}: {
  age: PersonAge;
  isFirst: boolean;
  isShown: boolean;
}): JSX.Element {
  const role = roleOf(work);
  return (
    <div
      className="age-words"
      inert={!isShown}
      style={{ visibility: isFirst ? "visible" : "hidden" }}
    >
      <div className="age-count">
        <p className={cn(LABEL, "text-ui-foreground")}>
          {kind === "age" ? "Aged" : "In"}
        </p>
        <p className="age-figure">{figure}</p>
      </div>
      <p className={cn(BAND_TITLE, "age-title")}>
        <DockLink
          className="rounded-ui-xs"
          href={titleHref(work.media, work.id)}
          {...cursorProps({ fit: "ink" })}
        >
          {work.title}
        </DockLink>
      </p>
      <div className="age-role">
        <p className="line-clamp-1 min-w-0 font-serif text-title font-normal text-ui-foreground/85 italic sm:text-heading">
          {role}
        </p>
        {kind === "age" && work.year ? (
          <p className="shrink-0 font-zuume text-heading leading-none font-bold text-ui-foreground tabular-nums sm:text-figure">
            {work.year}
          </p>
        ) : null}
      </div>
    </div>
  );
});

function Career({
  ages,
  at,
  onGo,
}: {
  ages: readonly PersonAge[];
  at: number;
  onGo: (stop: number) => void;
}): JSX.Element {
  const { known, watched } = useSeen();
  const bars = careerBars(ages);
  const last = ages.length - 1;
  const goal = useRef({ stop: 0, time: -Infinity });

  const lead = (event: PointerEvent<HTMLDivElement>, whole: boolean) => {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    const place = ((event.clientX - left) / width) * ages.length - 0.5;
    const stop = Math.min(last, Math.max(0, place));
    onGo(whole ? Math.round(stop) : stop);
  };

  const press = (event: KeyboardEvent<HTMLDivElement>) => {
    const { stop, time } = goal.current;
    const from = event.timeStamp - time < KEYS_APART ? stop : at;
    const to = {
      ArrowDown: from - 1,
      ArrowLeft: from - 1,
      ArrowRight: from + 1,
      ArrowUp: from + 1,
      End: last,
      Home: 0,
      PageDown: from - KEYS_FAR,
      PageUp: from + KEYS_FAR,
    }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    const next = Math.min(last, Math.max(0, to));
    goal.current = { stop: next, time: event.timeStamp };
    onGo(next);
  };

  return (
    <div
      aria-label="Their work, in years"
      aria-valuemax={ages.length}
      aria-valuemin={1}
      aria-valuenow={at + 1}
      aria-valuetext={nameOf(ages[at]!)}
      className="age-career"
      onKeyDown={press}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        lead(event, true);
      }}
      onPointerMove={(event) => {
        if (event.currentTarget.hasPointerCapture(event.pointerId))
          lead(event, false);
      }}
      onPointerUp={(event) => {
        if (event.currentTarget.hasPointerCapture(event.pointerId))
          lead(event, true);
      }}
      role="slider"
      style={{ "--bars": bars.length } as CSSProperties}
      tabIndex={0}
    >
      {bars.map(({ height, key, mark }, index) => {
        const { work } = ages[index]!;
        const isSeen = known && work.media === "movie" && watched.has(work.id);
        return (
          <span aria-hidden="true" className="age-slot" key={key}>
            <span
              className="age-bar"
              data-seen={isSeen ? "" : undefined}
              style={{ height: `${height * 100}%` }}
            />
            {mark === null ? null : <span className="age-tick">{mark}</span>}
          </span>
        );
      })}
    </div>
  );
}

export function PersonAges({
  ages,
}: {
  ages: readonly PersonAge[];
}): JSX.Element | null {
  const section = useRef<HTMLDivElement>(null);
  const at = useStop(section, ages.length);
  const rested = useRest(at);

  useEffect(() => {
    if (section.current) return playAges(section.current, ages.length);
  }, [ages]);

  const shown = ages[at] ?? ages[0];
  if (!shown) return null;

  const go = (stop: number) => {
    if (section.current) followPage(topOf(section.current, ages.length, stop));
  };

  return (
    <PersonSection className={BLEED_CLASS} cue="ages">
      <h2 className="sr-only">Through the years</h2>
      <div
        className="ages"
        ref={section}
        style={{ "--stops": ages.length } as CSSProperties}
      >
        <div
          {...backdropAttributes(shown.work.backdropPath ?? "")}
          className="ages-stage"
        >
          <div aria-hidden="true" className="ages-picture">
            {ages.map(({ work }, index) => (
              <Still
                index={index}
                isSharp={index === rested}
                key={work.key}
                load={
                  index >= at - PICTURES_BEHIND && index <= at + PICTURES_AHEAD
                }
                work={work}
              />
            ))}
          </div>
          <div aria-hidden="true" className="ages-veil" />
          <div className={cn(CONTAINER_CLASS, "ages-foot")}>
            <div className="ages-pile">
              {ages.map((age, index) => (
                <Words
                  age={age}
                  isFirst={index === 0}
                  isShown={index <= at && index >= at - ROWS}
                  key={age.work.key}
                />
              ))}
            </div>
            <Career ages={ages} at={at} onGo={go} />
            <DockClear extra="1.5rem" />
          </div>
        </div>
      </div>
    </PersonSection>
  );
}
