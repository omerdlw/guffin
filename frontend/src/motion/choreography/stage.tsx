import {
  createContext,
  type CSSProperties,
  type ElementType,
  type ReactNode,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  type AmbientConfig,
  type AmbientPalette,
  useAmbientTheme,
} from "@omerdlw/core/ambient";
import { isOverlayOpen } from "@omerdlw/core/hooks";
import { useArrival } from "@omerdlw/core/navigation";
import { type SceneContext, useScene } from "@omerdlw/core/scene";
import { PAGE_NEUTRAL } from "@/design/tokens/colour";
import { useHeldPalette } from "@/lib/held-palette";
import { usePathname } from "@/lib/router";
import {
  type Choreography,
  compile,
  type Moves,
} from "@/motion/choreography/choreo";
import { restIn } from "@/motion/choreography/carry";
import {
  comesWhole,
  landHand,
  listenForHand,
} from "@/motion/choreography/hand-off";
import { isRewinding, overlapOf, REVEAL } from "@/motion/choreography/rewind";
import { HAND, PICTURE } from "@/motion/motion";
import { SECTION_TITLE } from "@/design/tokens/type";

function handsOnly(moves: Moves): Moves {
  const { follow, hover, origin, press, rest, slots } = moves;
  const kept: Moves = { follow, hover, origin, press, rest };
  if (slots)
    kept.slots = Object.fromEntries(
      Object.entries(slots).map(([name, slot]) => [
        name,
        slot && handsOnly(slot),
      ]),
    ) as Moves["slots"];
  return kept;
}

interface StageRoles<P extends string, S extends string> {
  parts: readonly P[];
  sections?: readonly S[];
  scope?: string;
  motion?: Choreography<P>;
  handoff?: "projector";
}

const REVEAL_LIMIT = 12000;
const UNLIT = ":is([data-backdrop], [data-reel]):not([data-ready])";

const leftOf = (animation: Animation) =>
  Number(animation.effect?.getComputedTiming().endTime ?? 0) -
  Number(animation.currentTime ?? 0);

function settle({ root, signal }: SceneContext): Promise<void> {
  delete root.dataset.named;
  delete root.dataset.unlit;
  delete root.dataset.lit;
  delete root.dataset.whole;
  if (comesWhole(location.pathname)) {
    root.dataset.whole = "";
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    let frame = 0;
    let landing = 0;
    let over = false;
    let observer: MutationObserver | null = null;
    const done = () => {
      over = true;
      observer?.disconnect();
      cancelAnimationFrame(frame);
      clearTimeout(limit);
      clearTimeout(landing);
      signal.removeEventListener("abort", done);
      resolve();
    };
    const gated = () =>
      document.documentElement.hasAttribute("data-hand-light") ||
      document.documentElement.hasAttribute("data-veiled") ||
      document.documentElement.hasAttribute("data-poster-held") ||
      (root.dataset.choreo !== "account" &&
        root.dataset.carried === undefined &&
        root.dataset.unlit === undefined &&
        root.querySelector(UNLIT) !== null);
    const reveal = () => {
      if (isRewinding()) {
        frame = requestAnimationFrame(reveal);
        return;
      }
      const running = document.getAnimations().filter((animation) => {
        const name =
          animation instanceof CSSAnimation
            ? animation.animationName
            : animation.id;
        if (!REVEAL.has(name)) return false;
        if (["idle", "finished"].includes(animation.playState)) return false;
        const target = (animation.effect as KeyframeEffect | null)?.target;
        return target ? root.contains(target) : false;
      });
      const overlap = overlapOf(root);
      if (
        root.dataset.named === undefined &&
        (overlap > 0 || running.length === 0)
      ) {
        const wait = Math.max(
          restIn(),
          ...running.map((animation) => leftOf(animation) - overlap),
        );
        if (wait > 0) {
          landing = window.setTimeout(reveal, wait);
          return;
        }
        root.dataset.named = "";
        frame = requestAnimationFrame(reveal);
        return;
      }
      if (running.length === 0) {
        if (!root.querySelector("[data-pending]")) return done();
        frame = requestAnimationFrame(reveal);
        return;
      }
      void Promise.allSettled(running.map((a) => a.finished)).then(() => {
        if (!over) reveal();
      });
    };
    const watch = () => {
      if (!gated()) {
        frame = requestAnimationFrame(reveal);
        return;
      }
      observer = new MutationObserver(() => {
        if (gated()) return;
        observer?.disconnect();
        frame = requestAnimationFrame(reveal);
      });
      observer.observe(root, {
        attributeFilter: ["data-ready"],
        attributes: true,
        childList: true,
        subtree: true,
      });
      observer.observe(document.documentElement, {
        attributeFilter: ["data-hand-light", "data-veiled", "data-poster-held"],
        attributes: true,
      });
    };
    const limit = setTimeout(done, REVEAL_LIMIT);
    signal.addEventListener("abort", done);
    frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(watch);
    });
  });
}

function useHand(handoff: "projector" | undefined) {
  const path = usePathname();
  const arrival = useArrival();
  const from = arrival?.from.split(/[?#]/)[0] ?? null;
  const back = arrival?.source === "history";
  useEffect(listenForHand, []);
  useLayoutEffect(
    () => landHand(path, handoff, from, back),
    [back, from, handoff, path],
  );
}

const order = (index: number | undefined): CSSProperties | undefined =>
  index === undefined ? undefined : ({ "--i": index } as CSSProperties);

interface PartProps<P extends string> {
  name: P;
  as?: ElementType;
  className?: string;
  index?: number;
  hero?: boolean;
  children?: ReactNode;
}

interface SectionProps<S extends string> {
  cue: S;
  as?: ElementType;
  className?: string;
  hero?: boolean;
  children?: ReactNode;
}

interface TextProps<P extends string> {
  part: P;
  text: string;
  index?: number;
  as?: ElementType;
  className?: string;
}

interface HeaderProps<P extends string> {
  part: P;
  title: string;
  actions?: ReactNode;
  className?: string;
  nameClassName?: string;
  progress?: number;
}

interface CountProps<P extends string> {
  part: P;
  value: number;
  format: (value: number) => string;
  index?: number;
  className?: string;
}

interface ExposeProps<P extends string> {
  part: P;
  text: string;
  index?: number;
  as?: ElementType;
  className?: string;
  truncate?: boolean;
}

interface SwapProps<S extends string> {
  id: string;
  cue: S;
  as?: ElementType;
  className?: string;
  children: ReactNode;
}

interface WallStageProps {
  wall: ReactNode;
  children: ReactNode;
}

type WallPhase = "page" | "wall";

interface WallState {
  phase: WallPhase;
  open: (from?: HTMLElement | null) => void;
  close: () => void;
}

const WALL_RETURN_MARGIN = 24;

const WallContext = createContext<WallState | null>(null);

export const useWall = () => useContext(WallContext);

export function Part({
  name,
  as: Tag = "div",
  className,
  index,
  hero = false,
  children,
}: PartProps<string>) {
  return (
    <Tag
      className={className}
      data-hero={hero ? "" : undefined}
      data-scene-part={name}
      style={order(index)}
    >
      {children}
    </Tag>
  );
}

export function Section({
  cue,
  as: Tag = "section",
  className,
  hero = false,
  children,
}: SectionProps<string>) {
  return (
    <Tag
      className={className}
      data-hero={hero ? "" : undefined}
      data-section={cue}
    >
      {children}
    </Tag>
  );
}

function Text({
  part,
  text,
  index,
  as: Tag = "span",
  className,
}: TextProps<string>) {
  return (
    <Tag className={className} data-scene-part={part} style={order(index)}>
      {text}
    </Tag>
  );
}

function Header({
  part,
  title,
  actions,
  className,
  nameClassName = SECTION_TITLE,
  progress,
}: HeaderProps<string>) {
  const meter =
    progress === undefined ? null : Math.max(0, Math.min(1, progress));

  return (
    <div className={className ?? "relative z-10 mb-4"} data-scene-part={part}>
      <div className="flex min-h-8 w-full flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex min-w-0 shrink-0 items-center">
          <h2 className={nameClassName}>{title}</h2>
        </div>
        {meter === null ? (
          actions ? (
            <div
              aria-hidden="true"
              className="h-px min-w-6 flex-1 origin-left bg-ui-primary/20"
              data-slot="rule"
            />
          ) : null
        ) : (
          <div
            aria-valuemax={100}
            aria-valuemin={0}
            aria-valuenow={Math.round(meter * 100)}
            className="h-1 min-w-6 flex-1 origin-left overflow-hidden rounded-full bg-ui-control-active"
            data-slot="rule"
            role="progressbar"
          >
            <div
              className="h-full rounded-full bg-ui-primary"
              style={{ width: `${(meter * 100).toFixed(2)}%` }}
            />
          </div>
        )}
        {actions ? (
          <div className="ml-auto min-w-0 max-w-full" data-slot="actions">
            {actions}
          </div>
        ) : null}
      </div>
    </div>
  );
}

function Expose({
  part,
  text,
  index,
  as: Tag = "span",
  className,
  truncate = false,
}: ExposeProps<string>) {
  return (
    <Tag
      className={className}
      data-scene-part={part}
      style={{
        ...order(index),
        display: Tag === "span" ? "inline-block" : undefined,
      }}
    >
      {truncate ? <span className="block truncate">{text}</span> : text}
    </Tag>
  );
}

export function Figure({
  text,
  className,
}: {
  text: string;
  className?: string;
}) {
  return <span className={className}>{text}</span>;
}

function Count({ part, value, format, index, className }: CountProps<string>) {
  return (
    <Part as="span" className={className} index={index} name={part}>
      <Figure text={format(value)} />
    </Part>
  );
}

function Swap({
  id,
  cue,
  as: Tag = "div",
  className,
  children,
}: SwapProps<string>) {
  return (
    <div>
      <Tag className={className} data-section={cue} data-swap="" key={id}>
        {children}
      </Tag>
    </div>
  );
}

function WallStage({ wall, children }: WallStageProps) {
  const [phase, setPhase] = useState<WallPhase>("page");
  const anchor = useRef<HTMLElement | null>(null);

  const open = (from: HTMLElement | null = null) => {
    anchor.current = from;
    setPhase("wall");
  };

  const close = () => setPhase("page");

  useLayoutEffect(() => {
    const jump = (top: number): void => {
      void window.scrollTo({ top, behavior: "instant" });
    };
    if (phase === "wall") return jump(0);
    const from = anchor.current;
    if (!from?.isConnected) return;
    jump(
      from.getBoundingClientRect().top + window.scrollY - WALL_RETURN_MARGIN,
    );
  }, [phase]);

  useEffect(() => {
    if (phase !== "wall") return;
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isOverlayOpen()) setPhase("page");
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [phase]);

  const value = { phase, open, close };
  const hung = phase === "wall";

  return (
    <WallContext value={value}>
      <div hidden={hung}>{children}</div>
      {hung ? <div>{wall}</div> : null}
    </WallContext>
  );
}

export function defineStage<
  const P extends string,
  const S extends string = never,
>(roles: StageRoles<P, S>) {
  const { scope, motion: written, handoff } = roles;

  const picture: Choreography<P> = {
    media: HAND,
    parts: Object.fromEntries(
      Object.entries(written?.parts ?? {}).map(([name, moves]) => [
        name,
        moves &&
          ((PICTURE as readonly string[]).includes(name)
            ? moves
            : handsOnly(moves as Moves)),
      ]),
    ) as Choreography<P>["parts"],
  };
  const hands = scope ? compile(scope, picture) : "";

  function ChoreoRoot({
    light,
    lightLinger,
    lightPalette,
    children,
  }: {
    light?: StageLight;
    lightLinger?: number;
    lightPalette?: AmbientPalette | null;
    children: ReactNode;
  }) {
    useStageLight(light, { linger: lightLinger, palette: lightPalette });
    useHand(handoff);
    const { ref: entrance } = useScene({ enter: settle, exit: null });
    if (!scope || !hands) return <>{children}</>;
    return (
      <>
        <style href={`choreo-${scope}`} precedence="choreo">
          {hands}
        </style>
        <div
          className="contents"
          data-choreo={scope}
          data-entrance
          ref={entrance}
        >
          {children}
        </div>
      </>
    );
  }

  function SurfaceRoot({ children }: { children: ReactNode }) {
    if (!scope || !hands) return <>{children}</>;
    return (
      <>
        <style href={`choreo-${scope}`} precedence="choreo">
          {hands}
        </style>
        <div className="contents" data-choreo={scope}>
          {children}
        </div>
      </>
    );
  }

  function Style() {
    if (!scope || !hands) return null;
    return (
      <style href={`choreo-${scope}`} precedence="choreo">
        {hands}
      </style>
    );
  }

  return {
    StageRoot: ChoreoRoot,
    SurfaceRoot,
    Style,
    Part: Part as (props: PartProps<P>) => ReactNode,
    Section: Section as (props: SectionProps<S>) => ReactNode,
    Text: Text as (props: TextProps<P>) => ReactNode,
    Header: Header as (props: HeaderProps<P>) => ReactNode,
    Bloom: Text as (props: {
      part: P;
      text: string;
      as?: ElementType;
      className?: string;
    }) => ReactNode,
    Expose: Expose as (props: ExposeProps<P>) => ReactNode,
    Count: Count as (props: CountProps<P>) => ReactNode,
    Swap: Swap as (props: SwapProps<S>) => ReactNode,
    WallStage: WallStage as (props: WallStageProps) => ReactNode,
    usePart: (name: P) => ({ "data-scene-part": name }),
  };
}

declare module "@omerdlw/core/navigation" {
  interface NavigationPayload {
    palette?: AmbientPalette | null;
  }
}

type StageLight = string | null | undefined;

export const NEUTRAL: AmbientConfig = {
  colors: { "--ambient-page": PAGE_NEUTRAL, "--ambient-presence": "0" },
};

const NONE: AmbientConfig = {};

function useStageLight(
  picture: StageLight,
  {
    linger,
    palette,
  }: { linger?: number; palette?: AmbientPalette | null } = {},
): void {
  const held = useHeldPalette(picture, palette);
  useAmbientTheme(
    picture === undefined
      ? NONE
      : picture === null
        ? NEUTRAL
        : {
            image: picture,
            initialPalette: held,
            linger,
          },
  );
}
