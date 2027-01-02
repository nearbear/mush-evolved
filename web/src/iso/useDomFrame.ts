// Per-frame updates for the room view's DOM overlay of badges and bubbles: the camera moves `world` with a transform, and each `data-walker`
// element inside it is shifted by its walker's offset. React placed them at their cell; this only
// adds the pixels in between, so walking costs no re-render. The buttons over the selection are kept inside the panel.

import { useImperativeHandle, useLayoutEffect, useRef, type Ref, type RefObject } from "react";
import type { FrameTarget } from "./scene.ts";

/** The buttons over the selection, in world pixels: the thing they stand over, and their own size. */
interface Buttons {
  node: HTMLElement;
  walker: string | undefined;
  over: { left: number; top: number; width: number; height: number };
  width: number;
  height: number;
}

function findButtons(world: HTMLElement, zoom: number): Buttons | null {
  const node = world.querySelector<HTMLElement>(".overhead-buttons");
  const anchor = node?.parentElement;
  if (!node || !anchor) return null;
  const over = { left: anchor.offsetLeft, top: anchor.offsetTop, width: anchor.offsetWidth, height: anchor.offsetHeight };
  // The buttons are drawn at their own size whatever the zoom (iso.css), so they take up less of a magnified world.
  return { node, walker: anchor.dataset.walker, over, width: node.offsetWidth / zoom, height: node.offsetHeight / zoom };
}

/** How far to shift the buttons so they stay inside `panel`, where the thing they stand over is at (`x`, `y`); none once that is out of sight. */
function keepInside({ over, width, height }: Buttons, x: number, y: number, panel: { width: number; height: number }): { x: number; y: number } {
  const outOfSight = x + over.width < 0 || x > panel.width || y + over.height < 0 || y > panel.height;
  if (outOfSight) return { x: 0, y: 0 };
  const left = x + over.width / 2 - width / 2;
  const top = y - height;
  const within = (at: number, last: number) => Math.round(Math.max(0, Math.min(at, last)) - at);
  return { x: within(left, panel.width - width), y: within(top, panel.height - height) };
}

const translateBy = (by: { x: number; y: number }): string => (by.x || by.y ? `${by.x}px ${by.y}px` : "");

export function useDomFrame(world: RefObject<HTMLElement | null>, ref: Ref<FrameTarget> | undefined, zoom: number) {
  // Found once per commit, not on every frame: the world can hold thousands of sprites.
  const nodes = useRef<HTMLElement[]>([]);
  const buttons = useRef<Buttons | null>(null);
  useLayoutEffect(() => {
    nodes.current = [...(world.current?.querySelectorAll<HTMLElement>("[data-walker]") ?? [])];
    buttons.current = world.current && findButtons(world.current, zoom);
  });
  useImperativeHandle(
    ref,
    () => ({
      setFrame({ camera, offsetOf }) {
        const el = world.current;
        if (!el) return;
        const over = buttons.current;
        if (over && el.parentElement) {
          const panel = { width: el.parentElement.clientWidth, height: el.parentElement.clientHeight };
          const o = over.walker === undefined ? { x: 0, y: 0 } : offsetOf(over.walker);
          const translate = translateBy(keepInside(over, over.over.left + o.x + camera.x, over.over.top + o.y + camera.y, panel));
          if (over.node.style.translate !== translate) over.node.style.translate = translate;
        }
        // Only changed values are written, so standing people cost nothing per frame.
        for (const node of nodes.current) {
          const translate = translateBy(offsetOf(node.dataset.walker!));
          if (node.style.translate !== translate) node.style.translate = translate;
        }
        const transform = `translate(${camera.x}px, ${camera.y}px)`;
        if (el.style.transform !== transform) el.style.transform = transform;
      },
    }),
    [world],
  );
}
