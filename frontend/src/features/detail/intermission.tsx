import { useEffect, useState } from "react";
import { useAmbient } from "@omerdlw/core/ambient";
import { isOverlayOpen } from "@omerdlw/core/hooks";
import { type Look, m, Presence, useReducedMotion } from "@/motion";
import { isPageDimmed } from "./house-lights";
import { ICON_PLATE, shade, Z_INDEX } from "@/design/tokens";
import { LOGO } from "@/design/primitives/icon";
import { readable } from "@/motion/webgl/gl";
import { tmdbFit } from "@guffin/shared/lib/tmdb";

type Bezier = [number, number, number, number];

const SCREEN_WAKE = [
  "pointermove",
  "pointerdown",
  "keydown",
  "wheel",
  "touchstart",
  "scroll",
] as const;

const SCREEN_THROUGH = 1.06;

const SCREEN_DIM: Bezier = [0.3, 0, 0.2, 1];

const SCREEN_DOLLY: Bezier = [0.5, 0, 0.12, 1];

const SCREEN_UNTINTED = "data-untinted";

function passThrough(run: number): Look {
  return {
    opacity: 0,
    scale: SCREEN_THROUGH,
    timing: {
      duration: run,
      properties: {
        opacity: { duration: run, ease: SCREEN_DIM },
        scale: { duration: run, ease: SCREEN_DOLLY },
      },
    },
  };
}

const readingBelow = () => window.scrollY > window.innerHeight * 0.5;

export function Intermission({
  after,
  drift,
  ease,
  enter,
  image,
  label = "Intermission",
  leave,
  paused,
  title,
}: {
  after: number;
  drift: number;
  ease: readonly number[];
  enter: number;
  image: string | null;
  label?: string;
  leave: number;
  paused: boolean;
  title: string;
}) {
  const [resting, setResting] = useState(false);
  const [loaded, setLoaded] = useState<{ image: string; src: string } | null>(
    null,
  );
  const reduced = useReducedMotion();

  useEffect(() => {
    if (!image) return;
    let live = true;
    const span = Math.max(innerWidth, (innerHeight * 16) / 9);
    const src = readable(tmdbFit("backdrop", image, span * devicePixelRatio));
    const picture = new Image();
    picture.crossOrigin = "anonymous";
    picture.decoding = "async";
    picture.onload = () => {
      if (live) setLoaded({ image, src });
    };
    picture.src = src;
    return () => {
      live = false;
      picture.onload = null;
    };
  }, [image]);

  useEffect(() => {
    if (paused) return;
    let timer: ReturnType<typeof setTimeout>;
    let active = performance.now();
    let awake = true;
    const arm = (wait: number) => {
      timer = setTimeout(() => {
        const idle = performance.now() - active;
        if (idle < after * 1000) return arm(after * 1000 - idle);
        if (
          document.hidden ||
          isPageDimmed() ||
          isOverlayOpen() ||
          readingBelow()
        ) {
          return arm(after * 1000);
        }
        awake = false;
        setResting(true);
      }, wait);
    };
    const wake = () => {
      active = performance.now();
      if (awake) return;
      awake = true;
      setResting(false);
      arm(after * 1000);
    };
    arm(after * 1000);
    SCREEN_WAKE.forEach((name) =>
      window.addEventListener(name, wake, { capture: true, passive: true }),
    );
    return () => {
      clearTimeout(timer);
      SCREEN_WAKE.forEach((name) =>
        window.removeEventListener(name, wake, { capture: true }),
      );
    };
  }, [after, paused]);

  const shown = resting && !paused && image !== null && loaded?.image === image;
  const curve = [ease[0], ease[1], ease[2], ease[3]] as [
    number,
    number,
    number,
    number,
  ];
  const off: Look = reduced
    ? { opacity: 0, timing: { duration: leave / 2, ease: SCREEN_DIM } }
    : passThrough(leave);

  return (
    <Presence>
      {shown ? (
        <m.div
          animate={{
            opacity: 1,
            scale: 1,
            timing: { duration: enter, ease: curve },
          }}
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 overflow-hidden bg-ui-background will-change-[opacity,transform]"
          exit={off}
          enter={{ opacity: 0 }}
          style={{ zIndex: Z_INDEX.DOCK + 5 }}
        >
          <div
            className={
              reduced ? "absolute inset-0" : "film-drift absolute inset-0"
            }
            style={{
              animationDuration: `${drift}s`,
              backgroundImage: `url(${loaded?.src})`,
              backgroundPosition: "center 30%",
              backgroundSize: "cover",
            }}
          />
          <div
            className="absolute inset-0"
            style={{
              background: `radial-gradient(ellipse 120% 100% at 50% 45%, transparent 40%, ${shade(0.7)}), linear-gradient(to top, ${shade(0.75)}, transparent 45%)`,
            }}
          />
          <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-6 p-8 sm:p-12">
            <div className="flex min-w-0 flex-col gap-3">
              <span className="text-ui-xs font-semibold tracking-[0.32em] text-ui-foreground-muted uppercase">
                {label}
              </span>
              <span className="font-zuume text-display-lg uppercase text-ui-foreground">
                {title}
              </span>
            </div>
            <span className="hidden shrink-0 text-ui-xs font-semibold tracking-[0.32em] text-ui-foreground-muted uppercase sm:block">
              Move to resume
            </span>
          </div>
        </m.div>
      ) : null}
    </Presence>
  );
}

const ICON_TONE = 70;

const iconFor = (c: string) => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="16" fill="${ICON_PLATE}"/><rect width="64" height="64" rx="16" fill="${c}" fill-opacity="0.18"/><svg x="14" y="14" width="36" height="36" viewBox="${LOGO.viewBox}"><path fill="${c}" d="${LOGO.path}"/></svg></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
};

const icons = () => [
  ...document.querySelectorAll<HTMLLinkElement>("link[rel~='icon']"),
];

function paint(colour: string | null) {
  const href = colour ? iconFor(colour) : null;
  for (const link of icons()) {
    const untinted = link.getAttribute(SCREEN_UNTINTED);
    if (href) {
      if (untinted === null)
        link.setAttribute(
          SCREEN_UNTINTED,
          JSON.stringify([link.href, link.type]),
        );
      link.type = "image/svg+xml";
      link.href = href;
    } else if (untinted !== null) {
      const [original, type] = JSON.parse(untinted) as [string, string];
      link.href = original;
      link.type = type;
      link.removeAttribute(SCREEN_UNTINTED);
    }
  }
}

export function TintedFavicon() {
  const { palette } = useAmbient();
  const colour =
    palette && !palette.neutral ? palette.roles.vibrant.ramp[ICON_TONE] : null;

  useEffect(() => paint(colour), [colour]);
  useEffect(() => () => paint(null), []);

  return null;
}
