import {
  type CSSProperties,
  type JSX,
  type ReactNode,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from "react";
import { Button, Image } from "@omerdlw/ui-sdk";
import { cn, DETAIL, MOVIE_HERO, LABEL } from "@/design/tokens";
import { HOME } from "./classes";
import { useAuth, useOpenSignIn } from "@/features/auth/provider";
import { AvatarStack } from "@/features/follows/social-proof";
import { m, Presence, useReducedMotion } from "@/motion";
import { EASE_LIGHT, exit, SPRINGS, STAGGER } from "@/motion/choreography/pace";
import { tmdbImageUrl } from "@guffin/shared/lib/tmdb";
import { formatCompact, formatRuntime } from "@guffin/shared/lib/format";
import { accountHref, titleHref } from "@guffin/shared/lib/site";
import {
  type Feature,
  type HomeMode,
} from "@guffin/shared/features/home/model";
import { REEL_BLEED, REEL_MASK } from "./classes";
import { HomeDock } from "./chrome";
import { titleKey, toAvatarPeople } from "./parts";
import {
  HomePart,
  HomeSection,
  HomeText,
  REEL_DRIFT,
  REEL_HOLD,
  REEL_OPENING,
  useHomeLight,
} from "./theme";
import { BackdropProjection } from "@/design/primitives/backdrop";
import { Icon } from "@/design/primitives/icon";
import { tipProps } from "@/design/primitives/tip";

const SCRIM_FADE = "mask-b-from-80%";

const SCRIMS = [
  "hidden bg-linear-to-r from-ui-background/90 via-ui-background/55 via-30% to-transparent to-65% sm:block",
  "bg-linear-to-t from-ui-background via-ui-background/80 via-45% to-transparent to-80% sm:via-ui-background/60 sm:via-25% sm:to-60%",
];

const original = (path: string) => tmdbImageUrl("backdrop", path, "original")!;

const REEL_CUT = 2;

const openLabel = (film: Feature) =>
  film.media === "series" ? "Open series" : "Open film";

function useInView() {
  const root = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(true);

  useEffect(() => {
    const element = root.current;
    if (!element) return;
    const observer = new IntersectionObserver(
      ([entry]) => setInView(Boolean(entry?.isIntersecting)),
      { threshold: 0.25 },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return { inView, root };
}

const logoSources = (path: string) => ({
  full: tmdbImageUrl("logo", path, "original")!,
  w500: tmdbImageUrl("logo", path, "w500")!,
});

function useWarmMarks(features: Feature[]) {
  useEffect(() => {
    for (const film of features) {
      if (!film.logo) continue;
      const { full, w500 } = logoSources(film.logo.path);
      const mark = new window.Image();
      mark.decoding = "async";
      mark.srcset = `${w500} 1x, ${full} 2x`;
      mark.src = w500;
    }
  }, [features]);
}

const RISE = 12;

const LEAVE = 6;

type LineName = "copy" | "eyebrow" | "logo" | "meta";

function Line({
  children,
  className,
  cut,
  index,
  name,
}: {
  children: ReactNode;
  className?: string;
  cut: boolean;
  index: number;
  name: LineName;
}): JSX.Element {
  const reduced = useReducedMotion();
  const delay = STAGGER * (index + 3);
  /* A spring looks settled a sixth before it ends. */
  const rise = {
    bounce: SPRINGS.smooth.bounce,
    delay,
    duration: SPRINGS.smooth.duration * 1.2,
  };
  return (
    <m.div
      animate={{
        opacity: 1,
        y: 0,
        timing: {
          ...rise,
          properties: {
            opacity: {
              delay,
              duration: SPRINGS.smooth.duration,
              ease: EASE_LIGHT,
            },
            y: rise,
          },
        },
      }}
      className={className}
      data-scene-part={cut ? undefined : name}
      enter={{ opacity: 0, y: reduced ? 0 : RISE }}
      exit={{
        opacity: 0,
        y: reduced ? 0 : -LEAVE,
        timing: exit("snappy"),
      }}
      style={{ "--i": index } as CSSProperties}
    >
      {children}
    </m.div>
  );
}

function Title({ film }: { film: Feature }): JSX.Element {
  if (!film.logo) return <h2 className={HOME.reelTitle}>{film.title}</h2>;
  const { full, w500 } = logoSources(film.logo.path);
  return (
    <h2
      className={HOME.reelLogo}
      style={{ "--logo-aspect": film.logo.aspect } as CSSProperties}
    >
      <img
        alt={film.title}
        height={Math.round(500 / film.logo.aspect)}
        loading="eager"
        src={w500}
        srcSet={`${w500} 1x, ${full} 2x`}
        width={500}
        className={cn(
          "size-full object-contain object-bottom-left",
          film.logo.mono && DETAIL.logoLit,
        )}
      />
    </h2>
  );
}

function Eyebrow({ film }: { film: Feature }): JSX.Element {
  const social = film.social;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <span className={`${LABEL} text-ui-primary`}>
        {film.trending ? `Trending · No. ${film.trending}` : "Members’ pick"}
      </span>
      {social && social.watchers > 0 ? (
        <span className="inline-flex items-center gap-2 text-ui-sm font-medium text-ui-foreground/80 tabular-nums">
          {social.faces.length > 0 ? (
            <AvatarStack people={toAvatarPeople(social.faces)} size={18} />
          ) : null}
          {formatCompact(social.watchers)} members have seen it
          {social.rating ? (
            <span className="inline-flex items-center gap-1 text-ui-foreground">
              <Icon
                className="text-ui-rating"
                icon="solar:star-bold"
                size={12}
              />
              {social.rating.toFixed(1)}
            </span>
          ) : null}
        </span>
      ) : null}
    </div>
  );
}

function Facts({ film }: { film: Feature }): JSX.Element {
  const facts = [
    film.year,
    film.genres.slice(0, 2).join(" / "),
    film.seasons
      ? `${film.seasons} ${film.seasons === 1 ? "season" : "seasons"}`
      : film.runtime
        ? formatRuntime(film.runtime)
        : null,
  ].filter(Boolean);

  return (
    <ul className={`${HOME.reelFacts}`}>
      {facts.map((fact) => (
        <li className={MOVIE_HERO.fact} key={String(fact)}>
          {fact}
        </li>
      ))}
    </ul>
  );
}

function Actions({
  film,
  username,
}: {
  film: Feature;
  username: string | null;
}): JSX.Element {
  const auth = useAuth();
  const openSignIn = useOpenSignIn();

  return (
    <HomePart
      className={`${HOME.reelGap} flex flex-wrap items-center gap-3`}
      index={4}
      name="actions"
    >
      <Button href={titleHref(film.media, film.id)} intent="primary" size="lg">
        {openLabel(film)}
      </Button>
      {username ? (
        <Button href={accountHref(username)} size="lg">
          Your library
        </Button>
      ) : auth.isAuthenticated ? null : (
        <Button onClick={openSignIn} size="lg">
          Build your library
          <span className="hidden font-normal opacity-70 sm:inline">
            · free
          </span>
        </Button>
      )}
    </HomePart>
  );
}

function Copy({ cut, film }: { cut: boolean; film: Feature }): JSX.Element {
  return (
    <div className="col-start-1 row-start-1 flex min-w-0 flex-col">
      <div className={HOME.reelMark}>
        <Line cut={cut} index={0} name="eyebrow">
          <Eyebrow film={film} />
        </Line>
        <Line
          className={`${HOME.reelTitleGap} w-full`}
          cut={cut}
          index={1}
          name="logo"
        >
          <Title film={film} />
        </Line>
      </div>
      <Line className={HOME.reelGap} cut={cut} index={2} name="meta">
        <Facts film={film} />
      </Line>
      <Line cut={cut} index={3} name="copy">
        <p className={HOME.reelLogline}>{film.logline ?? ""}</p>
      </Line>
    </div>
  );
}

function follow(
  lines: Iterable<Animation>,
  time: CSSNumberish | null,
  playing: boolean,
) {
  for (const line of lines) {
    line.currentTime = time;
    if (playing) line.play();
    else line.pause();
  }
}

type Clocked = (element: HTMLElement | null) => (() => void) | undefined;

function useReelClock({
  duration,
  onDone,
  playing,
  take,
}: {
  duration: number;
  onDone: () => void;
  playing: boolean;
  take: string;
}): Clocked {
  const clock = useRef<Animation | null>(null);
  const lines = useRef(new Set<Animation>());
  const finish = useEffectEvent(onDone);

  useEffect(() => {
    const master = new Animation(
      new KeyframeEffect(null, null, {
        duration: duration * 1000,
        fill: "forwards",
      }),
      document.timeline,
    );
    master.pause();
    master.onfinish = () => finish();
    clock.current = master;
    follow(lines.current, 0, false);
    return () => {
      master.onfinish = null;
      master.cancel();
      if (clock.current === master) clock.current = null;
    };
  }, [duration, take]);

  useEffect(() => {
    const master = clock.current;
    if (!master || master.playState === "finished") return;
    if (playing) master.play();
    else master.pause();
    follow(lines.current, master.currentTime, playing);
  }, [playing, take]);

  return (element: HTMLElement | null) => {
    if (!element) return;
    const line = element.animate(
      [{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }],
      { duration: duration * 1000, easing: "linear", fill: "both" },
    );
    const master = clock.current;
    line.currentTime = master?.currentTime ?? 0;
    if (master?.playState !== "running") line.pause();
    lines.current.add(line);
    return () => {
      lines.current.delete(line);
      line.cancel();
    };
  };
}

const FILL = "absolute inset-0 block origin-left rounded-full bg-ui-foreground";

function PauseButton({
  onToggle,
  stopped,
}: {
  onToggle: () => void;
  stopped: boolean;
}): JSX.Element {
  return (
    <Button
      {...tipProps(stopped ? "Play" : "Pause", { kind: "control" })}
      aria-label={stopped ? "Play the programme" : "Pause the programme"}
      aria-pressed={stopped}
      icon
      onClick={onToggle}
      size="sm"
    >
      <Icon icon={stopped ? "solar:play-bold" : "solar:pause-bold"} size={14} />
    </Button>
  );
}

function Pick({
  active,
  clocked,
  film,
  index,
  onChoose,
}: {
  active: boolean;
  clocked: Clocked;
  film: Feature;
  index: number;
  onChoose: (index: number) => void;
}): JSX.Element {
  const picture = film.posterPath
    ? tmdbImageUrl("poster", film.posterPath, "w185")
    : tmdbImageUrl("backdrop", film.backdropPath, "w300");
  return (
    <HomePart
      as="li"
      className="relative min-w-0 flex-1"
      index={index}
      name="pick"
    >
      <button
        aria-current={active ? "true" : undefined}
        aria-label={`Show ${film.title}`}
        className={HOME.reelPick}
        data-active={active ? "" : undefined}
        onClick={() => onChoose(index)}
        type="button"
      >
        <Image
          alt=""
          sizes="56px"
          src={picture}
          className="absolute inset-0"
          radius="none"
        />
      </button>
      <span className={HOME.reelPickTrack}>
        {active ? (
          <span className={FILL} key={titleKey(film)} ref={clocked} />
        ) : null}
      </span>
    </HomePart>
  );
}

function Programme({
  at,
  clocked,
  features,
  onChoose,
  onHold,
  onToggle,
  stopped,
}: {
  at: number;
  clocked: Clocked;
  features: Feature[];
  onChoose: (index: number) => void;
  onHold: (by: "focus" | "hand", held: boolean) => void;
  onToggle: () => void;
  stopped: boolean;
}): JSX.Element {
  return (
    <nav
      aria-label="Now showing"
      className={`${HOME.reelProgramme}`}
      data-programme=""
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null))
          onHold("focus", false);
      }}
      onFocus={(event) => {
        if (event.target.matches(":focus-visible")) onHold("focus", true);
      }}
      onPointerEnter={() => onHold("hand", true)}
      onPointerLeave={() => onHold("hand", false)}
    >
      <HomePart className="flex shrink-0" name="stripLine">
        <PauseButton onToggle={onToggle} stopped={stopped} />
      </HomePart>
      <ol className={HOME.reelPicks}>
        {features.map((film, index) => (
          <Pick
            active={index === at}
            clocked={clocked}
            film={film}
            index={index}
            key={titleKey(film)}
            onChoose={onChoose}
          />
        ))}
      </ol>
    </nav>
  );
}

function Segments({
  at,
  clocked,
  features,
  onChoose,
  onToggle,
  stopped,
}: {
  at: number;
  clocked: Clocked;
  features: Feature[];
  onChoose: (index: number) => void;
  onToggle: () => void;
  stopped: boolean;
}): JSX.Element {
  return (
    <div className={`${HOME.reelSegments} ${HOME.reelGap}`}>
      <ol aria-label="Now showing" className="flex flex-1 gap-1.5">
        {features.map((film, index) => (
          <HomePart
            as="li"
            className="flex flex-1"
            index={index}
            key={titleKey(film)}
            name="pick"
          >
            <button
              aria-current={index === at ? "true" : undefined}
              aria-label={`Show ${film.title}`}
              className={HOME.reelSegment}
              onClick={() => onChoose(index)}
              type="button"
            >
              <span className={HOME.reelSegmentTrack}>
                {index < at ? <span className={FILL} /> : null}
                {index === at ? (
                  <span className={FILL} key={titleKey(film)} ref={clocked} />
                ) : null}
              </span>
            </button>
          </HomePart>
        ))}
      </ol>
      <PauseButton onToggle={onToggle} stopped={stopped} />
    </div>
  );
}

function useDrift(still: boolean) {
  const frame = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = frame.current;
    if (!element || still) return;
    const drift = element.animate(
      [
        { transform: "scale(1) translate3d(0, 0, 0)" },
        { transform: "scale(1.06) translate3d(-1.2%, -0.8%, 0)" },
      ],
      {
        duration: REEL_DRIFT.duration * 1000,
        easing: REEL_DRIFT.ease,
        iterations: Infinity,
        direction: "alternate",
      },
    );
    return () => drift.cancel();
  }, [still]);
  return frame;
}

function Welcome({ mode }: { mode: HomeMode }): JSX.Element {
  return (
    <HomeSection
      as="div"
      className={cn(HOME.reel, "relative flex flex-col justify-end")}
      cue="opening"
      hero
    >
      <HomeText
        as="p"
        className={`${LABEL} text-ui-primary`}
        part="eyebrow"
        text={mode === "series" ? "Series" : "Films"}
      />
      <h2 className="mt-5 text-balance text-ui-foreground">
        <HomeText
          as="span"
          className={`block ${HOME.reelTitle}`}
          part="headline"
          text={
            mode === "series"
              ? "Find your next binge."
              : "Find your next watch."
          }
        />
      </h2>
    </HomeSection>
  );
}

const CUT_PATIENCE_MS = 1600;

const PREMIERE_HOLD_MS = 900;

function usePremiere() {
  const [ready, setReady] = useState(false);
  const [waited, setWaited] = useState(false);
  const [opened, setOpened] = useState(false);
  const begun = ready || waited;

  useEffect(() => {
    const limit = setTimeout(() => setWaited(true), PREMIERE_HOLD_MS);
    return () => clearTimeout(limit);
  }, []);

  useEffect(() => {
    if (!begun) return;
    const wait = setTimeout(() => setOpened(true), REEL_OPENING * 1000);
    return () => clearTimeout(wait);
  }, [begun]);

  return { markReady: () => setReady(true), opened, ready };
}

function usePageVisible(): boolean {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const sync = () => setVisible(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, []);
  return visible;
}

function useCutPicture(at: number) {
  const [picture, setPicture] = useState({ cut: false, shown: 0 });
  const show = (shown: number) =>
    setPicture((was) => (was.shown === shown ? was : { cut: true, shown }));

  useEffect(() => {
    if (picture.shown === at) return;
    const wait = setTimeout(
      () => setPicture({ cut: true, shown: at }),
      CUT_PATIENCE_MS,
    );
    return () => clearTimeout(wait);
  }, [at, picture.shown]);

  return { ...picture, show };
}

export function HomeReel({
  features,
  greeting = null,
  mode,
  username,
}: {
  features: Feature[];
  greeting?: ReactNode;
  mode: HomeMode;
  username: string | null;
}): JSX.Element {
  const { inView, root } = useInView();
  const reduced = Boolean(useReducedMotion());
  useWarmMarks(features);
  const [at, setAt] = useState(0);
  const [round, setRound] = useState(0);
  const { cut, show, shown } = useCutPicture(at);
  const { markReady, opened, ready } = usePremiere();
  const visible = usePageVisible();
  const [held, setHeld] = useState({ focus: false, hand: false });
  const [paused, setPaused] = useState<boolean | null>(null);
  const chosen = features[at] ?? features[0] ?? null;
  const film = features[shown] ?? chosen;
  const first = features[0] ?? null;
  const following =
    features.length > 1 ? features[(at + 1) % features.length] : null;
  const stopped = paused ?? reduced;
  useHomeLight(film?.backdropPath ?? null);

  const choose = (index: number) => {
    setAt(index);
    setRound((count) => count + 1);
  };

  const clocked = useReelClock({
    duration: REEL_HOLD,
    onDone: () => choose((at + 1) % features.length),
    playing:
      features.length > 1 &&
      opened &&
      inView &&
      visible &&
      shown === at &&
      !held.focus &&
      !held.hand &&
      !stopped,
    take: `${at}:${round}`,
  });
  const drift = useDrift(reduced);

  if (!film || !chosen || !first) {
    return (
      <>
        <HomeDock mode={mode} />
        <Welcome mode={mode} />
      </>
    );
  }

  const cutTo = (src: string) => {
    const index = features.findIndex(
      (feature) => original(feature.backdropPath) === src,
    );
    if (index !== -1) show(index);
  };

  const toggle = () => setPaused(!stopped);
  const many = features.length > 1;

  return (
    <div
      className={cn(HOME.reel, "relative flex flex-col justify-end")}
      data-ready={ready ? "" : undefined}
      data-reel=""
      ref={root}
    >
      <HomeDock mode={mode} />

      <div aria-hidden="true" className={cn(REEL_BLEED, "-bottom-24")}>
        <div
          className="absolute inset-0 origin-[50%_38%] will-change-transform"
          ref={drift}
        >
          <HomePart className="absolute inset-0" name="backdrop">
            <BackdropProjection
              cut={REEL_CUT}
              mask={REEL_MASK}
              onCut={cutTo}
              onReady={markReady}
              premiere
              size="fill"
              src={original(first.backdropPath)}
              still={at === 0 ? null : original(chosen.backdropPath)}
              upcoming={following ? original(following.backdropPath) : null}
              wipe
            />
          </HomePart>
        </div>
      </div>
      {SCRIMS.map((scrim) => (
        <div
          aria-hidden="true"
          className={cn(REEL_BLEED, SCRIM_FADE, "-bottom-24", scrim)}
          key={scrim}
        />
      ))}
      <HomePart
        className={cn(REEL_BLEED, SCRIM_FADE, "-bottom-24 reel-iris")}
        name="iris"
      />

      {greeting ? (
        <div className="relative z-10 mb-auto pb-6" data-hero="">
          {greeting}
        </div>
      ) : null}
      <div
        className={`relative z-10 grid w-full grid-cols-1 items-end gap-x-16 ${HOME.reelGrid}`}
        data-hero=""
      >
        <HomeSection as="div" className="min-w-0" cue="opening">
          <div className={HOME.reelCopy}>
            <div className="grid grid-cols-1 items-end">
              <Presence initial={false}>
                <Copy cut={cut} film={film} key={titleKey(film)} />
              </Presence>
            </div>
            <Actions film={film} username={username} />
          </div>
          {many ? (
            <Segments
              at={at}
              clocked={clocked}
              features={features}
              onChoose={choose}
              onToggle={toggle}
              stopped={stopped}
            />
          ) : null}
        </HomeSection>
        {many ? (
          <Programme
            at={at}
            clocked={clocked}
            features={features}
            onChoose={choose}
            onHold={(by, value) => setHeld((was) => ({ ...was, [by]: value }))}
            onToggle={toggle}
            stopped={stopped}
          />
        ) : null}
      </div>
    </div>
  );
}
