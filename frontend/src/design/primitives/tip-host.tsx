import { useEffect } from "react";
import { extractPaletteFromImage } from "@omerdlw/core/ambient";
import { TIP } from "@/design/primitives/tip";
import { FINE_POINTER } from "@/motion";
import { spring } from "@/motion/choreography/pace";
import { Z_INDEX } from "@/design/tokens/shape";
import { initialsOf } from "@guffin/shared/lib/format";
import { withTimeout } from "@/lib/http";

const TRIGGER = "[data-tip], [data-tip-account], .dock-command[aria-label]";
const OFF = ":disabled, [aria-disabled='true']";

const DELAY = 300;
const SKIP = 150;
const ACCOUNT_DELAY = 140;
const PATIENCE = 300;
const MORPH = 340;
const GRACE = 140;
const PAN = 320;

const PAN_EASE = spring("smooth").ease;
const GAP = 10;
const CONTROL_GAP = 16;
const DOCK_GAP = 6;
const PAD = 8;
const SLATE = /^(.*\S)\s+\((\d{4})\)(?:,\s*(.+))?$/;

const META = "ml-1.5 text-nowrap text-ui-foreground-muted tabular-nums";
const LOOK = {
  account: `${TIP} rounded-ui-md bg-[color-mix(in_oklab,var(--color-ui-background)_72%,transparent)] p-1.5`,
  line: `${TIP} rounded-ui-lg px-3 py-1.5`,
  portrait: `${TIP} rounded-ui-md p-1.5`,
} as const;
const BASE = "pointer-events-none w-max";

interface Face {
  avatarUrl: string | null;
  backgroundUrl: string | null;
  bio: string | null;
  displayName: string;
  followers: number;
  following: number;
  isPrivate: boolean;
  username: string;
}

interface Spec {
  account?: Face;
  light?: { page: string; presence: number; vibrant: string };
  image?: string;
  sub?: string;
  text: string;
}

const faces = new Map<string, Promise<Face | null>>();

function faceOf(username: string): Promise<Face | null> {
  let face = faces.get(username);
  if (!face) {
    face = fetch(`/api/account/card?username=${encodeURIComponent(username)}`, {
      signal: withTimeout(),
    })
      .then((response) =>
        response.ok ? (response.json() as Promise<Face>) : null,
      )
      .catch(() => null);
    faces.set(username, face);
    void face.then((found) => {
      if (!found) faces.delete(username);
    });
  }
  return face;
}

const compactCount = (value: number) =>
  new Intl.NumberFormat("en", { notation: "compact" }).format(value);

function part(tag: string, className: string, text?: string): HTMLElement {
  const element = document.createElement(tag);
  element.className = className;
  if (text) element.textContent = text;
  return element;
}

function slot(tag: string, kind: string, text?: string): HTMLElement {
  const element = part(tag, "", text);
  element.dataset.slot = kind;
  return element;
}

function picture(src: string, kind: string): HTMLElement {
  const element = Object.assign(document.createElement("img"), {
    alt: "",
    src,
  });
  element.dataset.slot = kind;
  return element;
}

function stat(value: number, label: string): HTMLElement {
  const cell = document.createElement("span");
  cell.append(part("span", "", compactCount(value)), part("span", "", label));
  return cell;
}

function accountLine(face: Face): HTMLElement {
  const name = face.displayName || face.username;
  const stats = slot("span", "stats");
  stats.append(
    stat(face.followers, "Followers"),
    stat(face.following, "Following"),
  );
  const span = document.createElement("span");
  span.dataset.layout = "account";
  span.append(
    face.backgroundUrl
      ? picture(face.backgroundUrl, "banner")
      : slot("span", "banner"),
    face.avatarUrl
      ? picture(face.avatarUrl, "avatar")
      : slot("span", "avatar", initialsOf(name).slice(0, 1)),
    slot("span", "name", name),
    slot(
      "span",
      "handle",
      `@${face.username}${face.isPrivate ? " \u00b7 Private" : ""}`,
    ),
  );
  if (face.bio) span.append(slot("span", "bio", face.bio));
  span.append(stats);
  return span;
}

function line({ account, image, sub, text }: Spec): HTMLElement {
  if (account) return accountLine(account);
  const span = document.createElement("span");
  if (image) {
    span.dataset.layout = "portrait";
    span.append(
      Object.assign(document.createElement("img"), { alt: text, src: image }),
    );
    return span;
  }
  if (sub) {
    span.append(text, part("span", META, sub));
    return span;
  }
  const slate = SLATE.exec(text);
  if (!slate) {
    span.textContent = text;
    return span;
  }
  const [, title, year, detail] = slate;
  const meta = detail ? `${year} \u00b7 ${detail}` : year;
  span.append(title!, part("span", META, meta));
  return span;
}

export function TipHost(): null {
  useEffect(() => {
    const fine = matchMedia(FINE_POINTER);
    let tip: HTMLElement | null = null;
    let open = false;
    let timer = 0;
    let morphTimer = 0;
    let leaveTimer = 0;
    let resize: Animation | null = null;
    let closedAt = -Infinity;
    let current: HTMLElement | null = null;
    let at = { x: -1, y: -1 };
    let came = false;

    const element = () => {
      if (tip?.isConnected) return tip;
      tip = document.createElement("div");
      tip.setAttribute("aria-hidden", "true");
      tip.dataset.scenePart = "tip";
      tip.dataset.shown = "false";
      Object.assign(tip.style, {
        left: "0",
        position: "fixed",
        top: "0",
        zIndex: String(Z_INDEX.TOOLTIP),
      });
      document.body.append(tip);
      return tip;
    };

    const fill = (node: HTMLElement, spec: Spec, morph: boolean) => {
      clearTimeout(morphTimer);
      resize?.cancel();
      node.querySelectorAll("[data-leaving]").forEach((gone) => gone.remove());
      const from = { height: node.offsetHeight, width: node.offsetWidth };
      const old = morph ? node.firstElementChild : null;
      const next = line(spec);
      const layout = next.dataset.layout;
      const look = `${LOOK[layout === "account" || layout === "portrait" ? layout : "line"]} ${BASE}`;
      if (node.className !== look) node.className = look;
      node.replaceChildren(next);
      if (layout) node.dataset.layout = layout;
      else delete node.dataset.layout;
      if (spec.light) {
        node.setAttribute("data-ambient", "");
        node.style.setProperty("--ambient-vibrant", spec.light.vibrant);
        node.style.setProperty("--ambient-page", spec.light.page);
        node.style.setProperty("--ambient-presence", `${spec.light.presence}`);
      } else {
        node.removeAttribute("data-ambient");
        node.style.removeProperty("--ambient-vibrant");
        node.style.removeProperty("--ambient-page");
        node.style.removeProperty("--ambient-presence");
      }
      node.style.width = "";
      node.style.height = "";
      const to = { height: node.offsetHeight, width: node.offsetWidth };
      if (!old || (from.width === to.width && from.height === to.height)) {
        return to;
      }
      const style = getComputedStyle(node);
      const pad =
        parseFloat(style.paddingLeft) +
        parseFloat(style.paddingRight) +
        parseFloat(style.borderLeftWidth) +
        parseFloat(style.borderRightWidth);
      next.style.width = `${to.width - pad}px`;
      if (!layout) next.style.whiteSpace = "nowrap";
      next.dataset.entering = "";
      const leaving = old as HTMLElement;
      leaving.style.width = `${from.width - pad}px`;
      if (!leaving.dataset.layout) leaving.style.whiteSpace = "nowrap";
      leaving.dataset.leaving = "";
      node.append(leaving);
      resize = node.animate(
        [
          { height: `${from.height}px`, width: `${from.width}px` },
          { height: `${to.height}px`, width: `${to.width}px` },
        ],
        { duration: PAN, easing: PAN_EASE },
      );
      const done = () => {
        leaving.remove();
        next.style.width = "";
        next.style.whiteSpace = "";
        next.removeAttribute("data-entering");
      };
      morphTimer = window.setTimeout(done, MORPH);
      return to;
    };

    const place = (control: HTMLElement, spec: Spec) => {
      const node = element();
      const dock =
        control.matches(".dock-command") || control.dataset.tipKind === "dock";
      const same = node.dataset.kind === (dock ? "dock" : "card");
      node.dataset.kind = dock ? "dock" : "card";
      const { height, width } = fill(node, spec, open && same);
      const box = control.getBoundingClientRect();
      const gap = dock
        ? DOCK_GAP
        : control.dataset.tipKind === "control"
          ? CONTROL_GAP
          : GAP;
      const root = document.documentElement;
      let side = control.dataset.tipSide ?? "top";
      const vertical = side === "top" || side === "bottom";
      const need = (vertical ? height : width) + gap + PAD;
      const room: Record<string, number> = {
        bottom: root.clientHeight - box.bottom,
        left: box.left,
        right: root.clientWidth - box.right,
        top: box.top,
      };
      const opposite = {
        bottom: "top",
        left: "right",
        right: "left",
        top: "bottom",
      }[side] as string;
      if (room[side] < need && room[opposite] > room[side]) side = opposite;
      const across = (start: number, size: number, own: number, view: number) =>
        Math.min(
          Math.max(start + (size - own) / 2, PAD),
          Math.max(view - own - PAD, PAD),
        );
      let x: number;
      let y: number;
      if (side === "top" || side === "bottom") {
        x = across(box.left, box.width, width, root.clientWidth);
        y = side === "top" ? box.top - height - gap : box.bottom + gap;
      } else {
        y = across(box.top, box.height, height, root.clientHeight);
        x = side === "left" ? box.left - width - gap : box.right + gap;
      }
      node.style.translate = `${Math.round(x)}px ${Math.round(y)}px`;
      node.dataset.side = side;
    };

    const show = (control: HTMLElement, spec: Spec) => {
      current = control;
      place(control, spec);
      const node = tip;
      if (!node || open) return;
      open = true;
      node.dataset.shown = "landing";
      requestAnimationFrame(() => {
        if (open) node.dataset.shown = "true";
      });
    };

    const hide = () => {
      clearTimeout(timer);
      clearTimeout(leaveTimer);
      current = null;
      if (!open) return;
      open = false;
      closedAt = performance.now();
      if (tip) tip.dataset.shown = "false";
    };

    const hidden = (control: HTMLElement) =>
      control.hasAttribute("data-cursor-owned") &&
      document.documentElement.classList.contains("reticle") &&
      !control.closest(".dock-root");

    const specOf = (
      control: HTMLElement,
    ): Promise<Spec | null> | Spec | null => {
      const username = control.dataset.tipAccount;
      if (username) {
        return faceOf(username).then((account) => {
          if (!account) return null;
          const pictures = [account.backgroundUrl, account.avatarUrl].filter(
            (url): url is string => Boolean(url),
          );
          const loaded = Promise.all(
            pictures.map((url) => {
              const image = new Image();
              image.src = url;
              return image.decode().catch(() => undefined);
            }),
          );
          const light = pictures[0]
            ? extractPaletteFromImage(pictures[0])
                .then((palette) =>
                  palette
                    ? {
                        page: palette.page,
                        presence: palette.presence,
                        vibrant: palette.roles.vibrant.color,
                      }
                    : undefined,
                )
                .catch(() => undefined)
            : undefined;
          const patience = new Promise<undefined>((done) =>
            setTimeout(done, PATIENCE),
          );
          return Promise.race([
            Promise.all([loaded, light]).then(([, found]) => found),
            patience,
          ]).then((found) => ({
            account,
            light: found ?? undefined,
            text: account.displayName,
          }));
        });
      }
      const text = control.dataset.tip ?? control.getAttribute("aria-label");
      if (!text) return null;
      const image = control.dataset.tipImage;
      if (image) new Image().src = image;
      return { image, sub: control.dataset.tipSub, text };
    };

    const prepare = (
      control: HTMLElement,
      found: Spec | Promise<Spec | null>,
    ) => {
      clearTimeout(timer);
      current = control;
      return () =>
        void Promise.resolve(found).then((spec) => {
          if (spec && current === control) show(control, spec);
        });
    };

    const onOver = (event: globalThis.PointerEvent) => {
      if (!fine.matches || event.pointerType === "touch") return;
      const control = (event.target as Element | null)?.closest<HTMLElement>(
        TRIGGER,
      );
      if (!control) return;
      came = event.clientX === at.x && event.clientY === at.y;
      if (came) return;
      clearTimeout(leaveTimer);
      if (control === current) return;
      const found = specOf(control);
      if (!found || control.matches(OFF) || hidden(control)) return hide();
      const run = prepare(control, found);
      if (open || performance.now() - closedAt < SKIP) run();
      else {
        timer = window.setTimeout(
          run,
          control.dataset.tipAccount ? ACCOUNT_DELAY : DELAY,
        );
      }
    };

    const onMove = (event: globalThis.PointerEvent) => {
      if (came) onOver(event);
      at = { x: event.clientX, y: event.clientY };
    };

    const onOut = (event: globalThis.PointerEvent) => {
      if (!current) return;
      const to = event.relatedTarget as Element | null;
      if (to && current.contains(to)) return;
      if (to?.closest?.(TRIGGER)) return;
      clearTimeout(leaveTimer);
      if (!open) return hide();
      leaveTimer = window.setTimeout(hide, GRACE);
    };

    const onFocus = (event: globalThis.FocusEvent) => {
      const target = event.target as Element | null;
      const control = target?.closest<HTMLElement>(TRIGGER);
      if (!control || !target?.matches(":focus-visible")) return;
      const found = specOf(control);
      if (!found || control.matches(OFF) || hidden(control)) return;
      prepare(control, found)();
    };

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") hide();
    };

    document.addEventListener("focusin", onFocus);
    document.addEventListener("focusout", hide);
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerover", onOver, true);
    document.addEventListener("pointermove", onMove, true);
    document.addEventListener("pointerout", onOut, true);
    document.addEventListener("pointerdown", hide, true);
    window.addEventListener("scroll", hide, { capture: true, passive: true });
    return () => {
      clearTimeout(timer);
      clearTimeout(morphTimer);
      clearTimeout(leaveTimer);
      tip?.remove();
      document.removeEventListener("focusin", onFocus);
      document.removeEventListener("focusout", hide);
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerover", onOver, true);
      document.removeEventListener("pointermove", onMove, true);
      document.removeEventListener("pointerout", onOut, true);
      document.removeEventListener("pointerdown", hide, true);
      window.removeEventListener("scroll", hide, true);
    };
  }, []);

  return null;
}
