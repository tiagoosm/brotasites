import type { PhotoPlace } from "@brotasites/schema/v1.2";
import { type PointerEvent as ReactPointerEvent, useEffect, useRef, useState } from "react";

export interface DropTarget {
  place: PhotoPlace;
  /** The photo under the pointer; none over an empty place. */
  over?: string;
}

/** Less than this is a click, not a drag. */
const THRESHOLD = 6;
/** Near the top or the bottom of the screen the page scrolls, so any place can be reached. */
const EDGE = 96;

/**
 * Drags a photo with the mouse or a finger. The photo itself follows the pointer (a transform set
 * on the element, never through React). Targets are the `data-drop` elements under the pointer.
 */
export function usePhotoDrag(onDrop: (assetId: string, target: DropTarget) => void) {
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<DropTarget | null>(null);
  const drop = useRef(onDrop);
  useEffect(() => {
    drop.current = onDrop;
  });
  const cancel = useRef<(() => void) | null>(null);
  useEffect(() => () => cancel.current?.(), []);
  const endedAt = useRef(0);

  function start(event: ReactPointerEvent<HTMLElement>, assetId: string) {
    if (cancel.current || !event.isPrimary || event.button !== 0) return;
    const element = event.currentTarget.closest<HTMLElement>("[data-photo]");
    if (!element) return;
    const tile = element;
    const pointer = event.pointerId;
    const from = { x: event.clientX, y: event.clientY, scroll: window.scrollY };
    let at = { x: from.x, y: from.y };
    let moving = false;
    let target: DropTarget | null = null;
    let frame = 0;

    function follow() {
      const y = at.y - from.y + window.scrollY - from.scroll;
      tile.style.transform = `translate(${at.x - from.x}px, ${y}px)`;
      const found = document.elementFromPoint(at.x, at.y)?.closest<HTMLElement>("[data-drop]");
      const next: DropTarget | null = found
        ? { place: found.dataset.drop as PhotoPlace, over: found.dataset.photo }
        : null;
      if (next?.place !== target?.place || next?.over !== target?.over) setOver(next);
      target = next;
    }
    function scroll() {
      const step = at.y < EDGE ? -10 : at.y > window.innerHeight - EDGE ? 10 : 0;
      if (step) {
        window.scrollBy(0, step);
        follow();
      }
      frame = requestAnimationFrame(scroll);
    }
    function move(e: PointerEvent) {
      if (e.pointerId !== pointer) return;
      at = { x: e.clientX, y: e.clientY };
      if (!moving) {
        if (Math.hypot(at.x - from.x, at.y - from.y) < THRESHOLD) return;
        moving = true;
        // At once, not on the next render: the photo must not be its own drop target.
        tile.style.pointerEvents = "none";
        document.body.style.userSelect = "none";
        setDragging(assetId);
        frame = requestAnimationFrame(scroll);
      }
      follow();
    }
    function finish(dropped: boolean) {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", abort);
      window.removeEventListener("keydown", key);
      tile.style.transform = "";
      tile.style.pointerEvents = "";
      document.body.style.userSelect = "";
      cancel.current = null;
      if (!moving) return;
      endedAt.current = performance.now();
      setDragging(null);
      setOver(null);
      if (dropped && target && target.over !== assetId) drop.current(assetId, target);
    }
    function up(e: PointerEvent) {
      if (e.pointerId === pointer) finish(true);
    }
    function abort(e: PointerEvent) {
      if (e.pointerId === pointer) finish(false);
    }
    function key(e: KeyboardEvent) {
      if (e.key === "Escape") finish(false);
    }
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", abort);
    window.addEventListener("keydown", key);
    cancel.current = () => finish(false);
  }

  return {
    dragging,
    over,
    start,
    /** The click the browser sends right after a drop is not a press on the photo. */
    justDragged: () => performance.now() - endedAt.current < 100,
  };
}
