import { sharedEngine } from "@/motion/core/engine";
import { isDrawable } from "./model";

const MARKS = ["★", "½", "·", "★", "·"];
const MARK_EVERY = 3;
const MARKS_PER_S = 12;

const LETTER_S = 0.5;
const SCATTER_S = 0.7;
const SPREAD_S = 0.35;
const TURNS = 0.55;

const MOST_PIXELS = 2;

const CARD = "[data-voice]";
const TEXT = "[data-review-text]";

interface Letter {
  at: number;
  char: string;
  seed: number;
  x: number;
}

interface Word {
  letters: Letter[];
  x: number;
  y: number;
}

interface Forming {
  accent: string;
  card: HTMLElement;
  ends: number;
  font: string;
  ink: string;
  since: number;
  spacing: string;
  text: HTMLElement;
  words: Word[];
}

const clamp = (value: number) => Math.min(1, Math.max(0, value));

function readWords(
  context: CanvasRenderingContext2D,
  text: HTMLElement,
): Word[] {
  const node = text.firstChild;
  if (!(node instanceof Text)) return [];
  const box = text.getBoundingClientRect();
  const range = document.createRange();
  const words: Word[] = [];
  for (const match of node.data.matchAll(/\S+/g)) {
    range.setStart(node, match.index);
    range.setEnd(node, match.index + match[0].length);
    const place = range.getClientRects()[0];
    if (!place || place.bottom > box.bottom + 1) continue;
    let read = "";
    const letters = Array.from(match[0], (char) => {
      const letter = {
        at: Math.random() * SCATTER_S,
        char,
        seed: Math.floor(Math.random() * 997),
        x: context.measureText(read).width,
      };
      read += char;
      return letter;
    });
    const { fontBoundingBoxAscent } = context.measureText(match[0]);
    words.push({
      letters,
      x: place.left - box.left,
      y: place.top - box.top + fontBoundingBoxAscent,
    });
  }
  return words;
}

export function formCards(
  wall: HTMLElement,
  canvas: HTMLCanvasElement,
): () => void {
  const context = canvas.getContext("2d");
  const cards = [...wall.querySelectorAll<HTMLElement>(CARD)].filter(
    (card) => card.dataset.voice !== "formed",
  );
  const finish = (card: HTMLElement) => {
    card.dataset.voice = "formed";
  };
  if (!context) {
    cards.forEach(finish);
    return () => {};
  }

  let forming: Forming[] = [];
  let leaveClock: (() => void) | null = null;

  const paint = () => {
    const now = performance.now() / 1000;
    const density = Math.min(MOST_PIXELS, devicePixelRatio);
    const width = Math.round(canvas.clientWidth * density);
    const height = Math.round(canvas.clientHeight * density);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const frame = canvas.getBoundingClientRect();
    context.setTransform(density, 0, 0, density, 0, 0);
    context.clearRect(0, 0, frame.width, frame.height);
    context.textBaseline = "alphabetic";

    const formed: HTMLElement[] = [];
    forming = forming.filter((one) => {
      const time = now - one.since;
      if (time >= one.ends || !one.card.isConnected) {
        formed.push(one.card);
        return false;
      }
      const box = one.text.getBoundingClientRect();
      const left = box.left - frame.left;
      const top = box.top - frame.top;
      if (top > frame.height || top + box.height < 0) return true;
      const turn = Math.floor(now * MARKS_PER_S);
      context.font = one.font;
      context.letterSpacing = one.spacing;
      for (const marks of [false, true]) {
        context.fillStyle = marks ? one.accent : one.ink;
        for (const word of one.words) {
          for (const letter of word.letters) {
            const grown = clamp((time - letter.at) / LETTER_S);
            if (grown === 0 || grown < TURNS !== marks) continue;
            if (marks && letter.seed % MARK_EVERY !== 0) continue;
            context.globalAlpha = marks
              ? Math.min(1, grown * 5) * 0.85
              : 0.15 + 0.85 * ((grown - TURNS) / (1 - TURNS));
            context.fillText(
              marks ? MARKS[(letter.seed + turn) % MARKS.length]! : letter.char,
              left + word.x + letter.x,
              top + word.y,
            );
          }
        }
      }
      return true;
    });
    formed.forEach(finish);
    if (forming.length === 0) {
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.clearRect(0, 0, canvas.width, canvas.height);
      leaveClock?.();
      leaveClock = null;
    }
  };

  const measure = (card: HTMLElement): Forming | null => {
    const text = card.querySelector<HTMLElement>(TEXT);
    if (!text || !isDrawable(text.textContent)) return null;
    const look = getComputedStyle(text);
    const font = `${look.fontWeight} ${look.fontSize} ${look.fontFamily}`;
    const spacing =
      look.letterSpacing === "normal" ? "0px" : look.letterSpacing;
    context.font = font;
    context.letterSpacing = spacing;
    const words = readWords(context, text);
    if (words.length === 0) return null;
    const box = card.getBoundingClientRect();
    const middle = window.innerWidth / 2;
    const away = Math.abs(box.left + box.width / 2 - middle) / middle;
    return {
      accent: getComputedStyle(canvas).color,
      card,
      ends: SCATTER_S + LETTER_S,
      font,
      ink: look.color,
      since: performance.now() / 1000 + away * SPREAD_S,
      spacing,
      text,
      words,
    };
  };

  const begin = (arrived: HTMLElement[]) => {
    const waiting = arrived.filter((card) => card.dataset.voice === "waiting");
    const measured = waiting.map((card) => [card, measure(card)] as const);
    for (const [card, one] of measured) {
      card.dataset.voice = one ? "forming" : "formed";
      if (one) forming.push(one);
    }
    if (forming.length > 0)
      leaveClock ??= sharedEngine().clock.add("render", paint);
  };

  const near = new IntersectionObserver(
    (entries) => {
      const arrived = entries
        .filter(({ isIntersecting }) => isIntersecting)
        .map(({ target }) => target as HTMLElement);
      for (const card of arrived) near.unobserve(card);
      begin(arrived);
    },
    { rootMargin: "0px 0px -12% 0px" },
  );
  void document.fonts.ready.then(() => {
    for (const card of cards) near.observe(card);
  });

  const show = (event: Event) => {
    const card = (event.target as Element).closest<HTMLElement>(CARD);
    if (!card) return;
    forming = forming.filter((one) => one.card !== card);
    finish(card);
  };
  wall.addEventListener("focusin", show);

  return () => {
    near.disconnect();
    leaveClock?.();
    wall.removeEventListener("focusin", show);
    forming.forEach(({ card }) => finish(card));
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, canvas.width, canvas.height);
  };
}
