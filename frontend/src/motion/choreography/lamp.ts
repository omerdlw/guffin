import { Z_INDEX } from "@/design/tokens/shape";
import { readable, readPicture } from "@/motion/webgl/gl";
import type { Hues } from "@/motion/webgl/hues";

interface Lamp {
  dye: (hues: Hues) => void;
  on: (x: number) => void;
  out: () => void;
  remove: () => void;
}

const HEIGHT = "44vh";
const WIDTH = "110vh";
const ON_MS = 700;
const BREATH_MS = 3200;
const OUT_MS = 1800;
const SETTLE = "cubic-bezier(0.3, 0, 0.3, 1)";
const EVEN = "cubic-bezier(0.45, 0, 0.55, 1)";
const LOW = 0.6;
const HIGH = 0.8;
const SPARK = "scale(0.16, 0.12)";
const SMALL = "scale(0.5, 0.4)";
const LARGER = "scale(0.62, 0.52)";
const OPEN = "scale(1.5, 1.1)";

const DYE_MS = 620;

const POINTS = [7, 3] as const;

export async function huesOf(src: string): Promise<Hues | null> {
  try {
    const response = await fetch(readable(src), { mode: "cors" });
    if (!response.ok) return null;
    const poster = await createImageBitmap(await response.blob());
    const { hues } = readPicture(poster);
    poster.close();
    return hues;
  } catch {
    return null;
  }
}

export function lamp(image: HTMLImageElement): Lamp {
  const glow = document.createElement("div");
  const picture = document.createElement("canvas");
  [picture.width, picture.height] = POINTS;
  const paint = picture.getContext("2d");
  paint?.drawImage(image, 0, 0, ...POINTS);
  const wear = (hues: readonly (readonly number[])[], much = 1) => {
    if (!paint) return;
    const across = paint.createLinearGradient(0, 0, POINTS[0], 0);
    hues.forEach((hue, at) => {
      const [r, g, b] = hue.map((part) => Math.round(part * 255));
      across.addColorStop(at / 2, `rgb(${r} ${g} ${b} / ${much})`);
    });
    paint.fillStyle = across;
    paint.fillRect(0, 0, ...POINTS);
  };
  let dyeing = 0;
  let dyed = false;
  void huesOf(image.currentSrc || image.src).then((hues) => {
    if (hues && !dyed) wear(hues);
  });
  glow.setAttribute("aria-hidden", "true");
  Object.assign(glow.style, {
    bottom: "0px",
    height: HEIGHT,
    left: "0px",
    maskImage:
      "radial-gradient(50% 100% at 50% 100%, #000, rgb(0 0 0 / 0.55) 20%, rgb(0 0 0 / 0.2) 48%, rgb(0 0 0 / 0.05) 74%, transparent)",
    opacity: "0",
    pointerEvents: "none",
    position: "fixed",
    transformOrigin: "50% 100%",
    width: WIDTH,
    willChange: "opacity, transform",
    zIndex: String(Z_INDEX.DOCK - 1),
  });
  Object.assign(picture.style, {
    display: "block",
    height: "100%",
    width: "100%",
  });
  glow.append(picture);
  document.body.append(glow);
  let burning: Animation[] = [];

  return {
    dye(hues) {
      dyed = true;
      cancelAnimationFrame(dyeing);
      if (!burning.length) return wear(hues);
      const began = performance.now();
      let done = 0;
      const step = (now: number) => {
        const t = Math.min(1, Math.max(0, (now - began) / DYE_MS));
        const to = t * t * (3 - 2 * t);
        wear(hues, to >= 1 ? 1 : (to - done) / (1 - done));
        done = to;
        if (t < 1 && glow.isConnected) dyeing = requestAnimationFrame(step);
      };
      dyeing = requestAnimationFrame(step);
    },
    on(x) {
      if (burning.length) return;
      glow.style.left = `calc(${x}px - ${WIDTH} / 2)`;
      burning = [
        glow.animate(
          [
            { opacity: 0, transform: SPARK },
            { opacity: LOW, transform: SMALL },
          ],
          { duration: ON_MS, easing: SETTLE },
        ),
        glow.animate(
          [
            { opacity: LOW, transform: SMALL },
            { opacity: HIGH, transform: LARGER },
          ],
          {
            delay: ON_MS,
            direction: "alternate",
            duration: BREATH_MS / 2,
            easing: EVEN,
            iterations: Number.POSITIVE_INFINITY,
          },
        ),
      ];
    },
    out() {
      if (!burning.length) return glow.remove();
      const { opacity, transform } = getComputedStyle(glow);
      for (const running of burning) running.cancel();
      const remove = () => glow.remove();
      void glow
        .animate(
          [
            { opacity, transform },
            { opacity: 0, transform: OPEN },
          ],
          { duration: OUT_MS, easing: EVEN, fill: "both" },
        )
        .finished.then(remove, remove);
    },
    remove: () => glow.remove(),
  };
}
