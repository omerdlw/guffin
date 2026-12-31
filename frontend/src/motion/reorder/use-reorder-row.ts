import {
  type PointerEvent as ReactPointerEvent,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { frame } from "@omerdlw/motion";
import { drag, type Drag } from "@omerdlw/motion/drag";
import { useValue } from "@omerdlw/motion/react";
import { spring } from "@/motion/choreography/pace";
import { edgeScroll, slotFor } from "./model";

const SETTLE = { duration: spring("snappy").duration, bounce: 0 };

interface Hold {
  clientY: number;
  scroll: number;
  top: number;
}

/**
 * A row that its handle carries up and down a scrolling list. The list must be
 * the row's offset parent.
 */
export function useReorderRow(
  index: number,
  onMove: (from: number, to: number) => void,
) {
  const [node, setNode] = useState<HTMLLIElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const pulled = useValue(0);
  const y = useValue(0);
  const hold = useRef<Hold | null>(null);
  const gesture = useRef<Drag | null>(null);
  const press = useRef(0);

  const follow = () => {
    const held = hold.current;
    const list = node?.parentElement;
    if (!held || !node || !list) return;
    const travelled = pulled.get() + list.scrollTop - held.scroll;
    y.jump(travelled - (node.offsetTop - held.top));
    const rows = Array.from(list.children, (row) => {
      const { offsetHeight, offsetTop } = row as HTMLElement;
      return { height: offsetHeight, top: offsetTop };
    });
    const to = slotFor(rows, index, y.get());
    if (to !== index) onMove(index, to);
  };
  const onFollow = useEffectEvent(follow);

  /* A new place moves the row in the flow; it stays under the pointer. */
  useLayoutEffect(() => onFollow(), [index]);

  useEffect(() => {
    if (!node) return;
    let stopScroll = () => {};
    const release = () => {
      stopScroll();
      hold.current = null;
      setDragging(false);
      y.animate(0, SETTLE);
    };
    const made = drag(node, {
      y: pulled,
      listen: false,
      onStart: () => {
        const list = node.parentElement;
        if (!list) return;
        hold.current = {
          clientY: press.current,
          scroll: list.scrollTop,
          top: node.offsetTop,
        };
        setDragging(true);
        stopScroll = frame("update", () => {
          const held = hold.current;
          if (!held) return;
          const { bottom, top } = list.getBoundingClientRect();
          const pointer = held.clientY + pulled.get();
          const step = edgeScroll(pointer, top, bottom);
          if (step === 0) return;
          list.scrollTop += step;
          onFollow();
        });
      },
      onMove: () => onFollow(),
      onEnd: release,
      onCancel: release,
    });
    gesture.current = made;
    return () => {
      stopScroll();
      made.stop();
      gesture.current = null;
    };
  }, [node, pulled, y]);

  const start = (event: ReactPointerEvent) => {
    press.current = event.clientY;
    pulled.jump(0);
    gesture.current?.start(event.nativeEvent);
  };

  return { dragging, setNode, start, y };
}
