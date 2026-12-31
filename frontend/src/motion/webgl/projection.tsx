import {
  type CSSProperties,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from "react";
import { m, useDerived, useReducedMotion } from "@omerdlw/motion/react";
import { type MotionValue, value as motionValue } from "@omerdlw/motion/values";
import { useEngine } from "../core/react";
import { readable } from "./gl";
import { tmdbFit, tmdbUrlSrcSet } from "@guffin/shared/lib/tmdb";
import { BEAM_MS, book, booked, light } from "./beam";
import { expect, hang, type Live, release } from "./loan";
import type { Projector, Wiring } from "./projector";
import { cursorProps } from "@/motion/cursor/props";

interface ProjectionProps {
  className: string;
  cut?: number;
  defocusAt?: (scrollY: number) => number;
  foot?: readonly [number, number];
  halation?: number;
  scrim?: readonly [number, number];
  mask: CSSProperties;
  sizes?: string;
  onCut?: (src: string) => void;
  onReady?: () => void;
  position?: string;
  premiere?: boolean;
  reel?: string | null;
  settled?: boolean;
  src: string;
  upcoming?: string | null;
  wipe?: boolean;
}

const PROJECTION_KEYWORDS: Record<string, number> = {
  bottom: 1,
  center: 0.5,
  left: 0,
  right: 1,
  top: 0,
};

function parsePosition(position: string): [number, number] {
  const [x = "center", y = "center"] = position.trim().split(/\s+/);
  const read = (value: string) =>
    value.endsWith("%")
      ? Number.parseFloat(value) / 100
      : (PROJECTION_KEYWORDS[value] ?? 0.5);
  return [read(x), read(y)];
}

const PATIENCE_MS = 2500;
const BEAM_PATIENCE_MS = 5500;

const NO_FOOT = [1, 0] as const;

const NO_SCRIM = [0.5, 0] as const;

let projection: Promise<typeof import("./projector")> | null = null;
export const loadProjection = () =>
  (projection ??= import("./projector").catch((error: unknown) => {
    projection = null;
    throw error;
  }));

const SHARPEN_AFTER_MS = 500;

const CANVAS_CLASS = "absolute -inset-0.5 size-[calc(100%+(--spacing(1)))]";

export const DRAFT_WIDTH = 1280;

const BACKDROP_DRAFT = ["w780", "w1280"] as const;

const BACKDROP_ORIGINAL = ["original"] as const;

const sourceSet = (set: string | null, read: boolean) =>
  set && read
    ? set
        .split(", ")
        .map((entry) => {
          const [url = "", width = ""] = entry.split(" ");
          return `${readable(url)} ${width}`;
        })
        .join(", ")
    : set;

export function useScrollY(): MotionValue<number> {
  const engine = useEngine();
  const [value] = useState(() => motionValue(0));
  useEffect(() => {
    value.set(engine.scroll.getSnapshot());
    return engine.scroll.subscribe(() =>
      value.set(engine.scroll.getSnapshot()),
    );
  }, [engine, value]);
  return value;
}

export function Projection({
  className,
  cut = 1.1,
  defocusAt,
  foot = NO_FOOT,
  halation = 0.55,
  scrim = NO_SCRIM,
  mask,
  sizes = "100vw",
  onCut,
  onReady,
  position = "center 20%",
  premiere = false,
  reel = null,
  settled = false,
  src,
  upcoming = null,
  wipe = false,
}: ProjectionProps) {
  const reduced = Boolean(useReducedMotion());
  const scrollY = useScrollY();
  const image = useRef<HTMLImageElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const shade = useRef<HTMLDivElement>(null);
  const focusRef = useRef(defocusAt);
  const ready = useEffectEvent(() => onReady?.());
  const cutTo = useEffectEvent((name: string) => onCut?.(name));
  const shown = useRef(settled);
  const projector = useRef<Projector | null>(null);
  const [live, setLive] = useState(false);
  const [plain, setPlain] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [sharpened, setSharpened] = useState<string | null>(null);
  const [late, setLate] = useState(false);
  const softened = useDerived(() => {
    const y = scrollY.get();
    const amount = reduced ? 0 : (focusRef.current?.(y) ?? 0);
    return amount < 0.002
      ? "none"
      : `saturate(${(1 - amount * 0.35).toFixed(3)})`;
  });

  useEffect(() => {
    focusRef.current = defocusAt;
  }, [defocusAt]);

  useEffect(() => {
    const wait = setTimeout(
      () => {
        const picture = image.current;
        if (picture?.complete && picture.naturalWidth) setLoaded(true);
        setLate(true);
      },
      booked() ? BEAM_PATIENCE_MS : PATIENCE_MS,
    );
    return () => clearTimeout(wait);
  }, [src]);

  useEffect(() => {
    if (!live && !(late && loaded)) return;
    shown.current = true;
    ready();
  }, [late, live, loaded]);

  const latest = useEffectEvent((running: Projector) => {
    running.show(reel ?? src);
    if (upcoming) running.preload(upcoming);
  });

  useEffect(() => {
    if (plain || !image.current || !host.current) return;
    const [x, y] = parsePosition(position);
    const target = host.current;
    const source = image.current;
    let masked = "";
    const onShade = (own: boolean) => {
      const screen = target.closest<HTMLElement>('[data-slot="screen"]');
      if (screen) screen.style.overflow = own ? "visible" : "";
      const { style } = shade.current ?? target;
      if (own) {
        if (style.maskImage !== "none") masked = style.maskImage;
        style.maskImage = "none";
      } else if (masked) style.maskImage = masked;
    };
    const wiring: Wiring = {
      defocusAt: focusRef,
      foot,
      onCut: (name) => cutTo(name),
      onFail: () => setPlain(true),
      onLive: setLive,
      onRestore: () => setAttempt((count) => count + 1),
      onShade,
      scrim,
      scrollY,
    };
    let active = true;
    let mine: Live | null = null;
    let later = 0;
    const keep = (next: Live) => {
      mine = next;
      projector.current = next.projector;
      hang(next);
      if (import.meta.env.DEV && foot !== NO_FOOT)
        Object.assign(window, {
          guffinBeam: (ms = BEAM_MS, hold = 0) => {
            const beam = { length: () => ms };
            book(beam);
            next.projector.beam(beam);
            setTimeout(light, hold);
          },
        });
    };
    const cancel = expect(src, ({ again, canvas, projector: running }) => {
      if (!running.alive()) {
        running.stop();
        canvas.remove();
        setLive(false);
        setAttempt((count) => count + 1);
        return;
      }
      target.append(canvas);
      canvas.removeAttribute("style");
      running.rewire(wiring);
      running.pose(null);
      keep({ again, canvas, host: target, projector: running, src });
      latest(running);
      later = window.setTimeout(running.sharpen, SHARPEN_AFTER_MS);
    });
    if (cancel) setLive(true);
    else
      void loadProjection()
        .then(({ project }) => {
          if (!active) return;
          const canvas = document.createElement("canvas");
          canvas.className = CANVAS_CLASS;
          target.append(canvas);
          const like = { cut: reduced ? 0 : cut, halation, premiere, reduced };
          const running = project(canvas, source, {
            ...wiring,
            ...like,
            beam: foot === NO_FOOT ? null : booked(),
            focus: [x, y],
            shown,
            src,
            wipe,
          });
          const again: Live["again"] = (own) => {
            own.canvas.className = CANVAS_CLASS;
            return {
              again,
              canvas: own.canvas,
              host: document.createElement("div"),
              projector: project(own.canvas, own.image, {
                ...like,
                beam: null,
                defocusAt: focusRef,
                focus: [own.focus ?? 0.5, y],
                foot,
                onFail: own.onFail,
                onLive: (is) => is && own.onLive(),
                onRestore: () => {},
                onShade: () => {},
                scrim,
                scrollY,
                shown: { current: true },
                src: own.src,
                stance: own.stance,
              }),
              src: own.src,
            };
          };
          keep({ again, canvas, host: target, projector: running, src });
        })
        .catch(() => {
          if (active) setPlain(true);
        });
    return () => {
      active = false;
      cancel?.();
      clearTimeout(later);
      if (mine && release(mine)) {
        mine.projector.stop();
        mine.canvas.remove();
      }
      projector.current = null;
      setLive(false);
    };
  }, [
    attempt,
    cut,
    foot,
    halation,
    plain,
    scrim,
    position,
    premiere,
    reduced,
    scrollY,
    src,
    wipe,
  ]);

  useEffect(() => {
    if (live) projector.current?.show(reel ?? src);
    else if (plain) cutTo(reel ?? src);
  }, [live, plain, reel, src]);

  useEffect(() => {
    if (live && upcoming) projector.current?.preload(upcoming);
  }, [live, upcoming]);

  const shownSrc = plain ? (reel ?? src) : src;
  const sharp = plain && sharpened === shownSrc;
  const firstSrc = sharp
    ? shownSrc
    : tmdbFit("backdrop", shownSrc, DRAFT_WIDTH);

  return (
    <div
      aria-hidden="true"
      className={className}
      {...cursorProps({ stage: true })}
      data-slot="screen"
    >
      <div className="absolute inset-0" ref={shade} style={mask}>
        <div className="absolute inset-0" data-slot="picture">
          <m.img
            alt=""
            className="absolute inset-0 size-full object-cover"
            crossOrigin={plain ? undefined : "anonymous"}
            decoding="async"
            fetchPriority="high"
            key={plain ? "plain" : "read"}
            onError={() => {
              if (plain) onReady?.();
              else setPlain(true);
            }}
            onLoad={() => {
              if (!plain) return setLoaded(true);
              onReady?.();
              setSharpened(shownSrc);
            }}
            ref={image}
            sizes={sizes}
            src={plain ? firstSrc : readable(firstSrc)}
            srcSet={
              sourceSet(
                tmdbUrlSrcSet(
                  "backdrop",
                  shownSrc,
                  sharp ? BACKDROP_ORIGINAL : BACKDROP_DRAFT,
                ),
                !plain,
              ) ?? undefined
            }
            style={{
              filter: live ? undefined : softened,
              objectPosition: position,
              visibility: live ? "hidden" : undefined,
            }}
          />
          {plain ? null : (
            <div
              className="absolute inset-0"
              ref={host}
              style={{ opacity: live ? 1 : 0 }}
            />
          )}
        </div>
      </div>
    </div>
  );
}
