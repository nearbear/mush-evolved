// The people on the full deck plan (ShipPlanMap), as images laid over the plan instead of inside its SVG, which scales everything in it
// by whatever fits the panel and blurs pixel art. Here each art pixel is a whole number of device pixels, and each icon starts on one.

import { useLayoutEffect, useRef, useState, type RefObject } from "react";
import type { CellRun, RoomId } from "@mush2/shared";
import { useDevicePixelRatio } from "../iso/useDevicePixelRatio.ts";
import { iconSpots, type IconSpots, type Spot } from "./plan.ts";

/** The busts and the Mush icon are 16 by 16. */
const ART_PX = 16;
/** Biggest a person's icon gets, in map cells, where a whole scale is smaller than that. */
const MOST_CELLS = 3.2;

export interface MapIcon {
  src: string;
  label: string;
  unidentified: boolean;
  /** An iTrackie whose owner isn't there: it gets an X badge. */
  invalid: boolean;
}

/** A room with people in it. */
export interface IconRoom {
  id: RoomId;
  runs: CellRun[];
  /** Your room. */
  near: boolean;
  icons: MapIcon[];
}

/** Where the plan is drawn: its corner from the layer's, the layer's from the window's, and a cell's size, in px. */
interface Place {
  left: number;
  top: number;
  layerLeft: number;
  layerTop: number;
  cell: number;
}

const UNMEASURED: Place = { left: 0, top: 0, layerLeft: 0, layerTop: 0, cell: 0 };

/** The plan keeps its proportions in the middle of its SVG, as the SVG's own viewBox does. */
function measurePlace(svg: Element, layer: Element, columns: number, rows: number): Place {
  const box = svg.getBoundingClientRect();
  const around = layer.getBoundingClientRect();
  const cell = Math.min(box.width / columns, box.height / rows);
  return {
    left: box.left + (box.width - columns * cell) / 2 - around.left,
    top: box.top + (box.height - rows * cell) / 2 - around.top,
    layerLeft: around.left,
    layerTop: around.top,
    cell,
  };
}

const samePlace = (a: Place, b: Place) =>
  a.left === b.left && a.top === b.top && a.layerLeft === b.layerLeft && a.layerTop === b.layerTop && a.cell === b.cell;

/** The sizes an icon can have, in cells, largest first: whole multiples of the art in device pixels, down to 1x. */
function wholeSizes(cell: number, dpr: number): number[] {
  if (cell === 0) return [MOST_CELLS]; // not measured yet
  const onePx = ART_PX / dpr / cell;
  const largest = Math.max(1, Math.floor(MOST_CELLS / onePx));
  return Array.from({ length: largest }, (_, i) => (largest - i) * onePx);
}

/** `iconSpots`, each answer computed once per size the map is drawn at: the map re-renders on every view. */
const spotCache = new Map<string, IconSpots>();
/** Dragging a window's edge goes through many sizes; the answers for old ones aren't worth keeping. */
const MOST_CACHED = 500;
function spotsFor(room: IconRoom, sizes: readonly number[]): IconSpots {
  const key = `${room.id}:${room.icons.length}:${sizes.join()}`;
  const known = spotCache.get(key);
  if (known) return known;
  const found = iconSpots(room.runs, room.icons.length, sizes);
  if (spotCache.size >= MOST_CACHED) spotCache.clear();
  spotCache.set(key, found);
  return found;
}

const asDrawn = (x: number, y: number): Spot => ({ x, y });

interface Props {
  rooms: readonly IconRoom[];
  svgRef: RefObject<SVGSVGElement | null>;
  /** The plan's size as drawn, in cells. */
  columns: number;
  rows: number;
  /** Where a spot of the plan is drawn, when it is stood on end. */
  place?: ((x: number, y: number) => Spot) | undefined;
}

export function MapIcons({ rooms, svgRef, columns, rows, place: toDrawn = asDrawn }: Props) {
  const layerRef = useRef<HTMLDivElement>(null);
  const dpr = useDevicePixelRatio();
  const [place, setPlace] = useState(UNMEASURED);
  useLayoutEffect(() => {
    const svg = svgRef.current;
    const layer = layerRef.current;
    if (!svg || !layer) return;
    const measure = () => {
      const next = measurePlace(svg, layer, columns, rows);
      setPlace((old) => (samePlace(old, next) ? old : next));
    };
    measure();
    const resized = new ResizeObserver(measure);
    resized.observe(svg);
    resized.observe(layer);
    return () => resized.disconnect();
  }, [svgRef, columns, rows]);

  /** `at` from the layer's edge, moved onto the window's nearest device pixel. */
  const snap = (at: number, layerEdge: number) => Math.round((layerEdge + at) * dpr) / dpr - layerEdge;
  const sizes = wholeSizes(place.cell, dpr);
  const placed = rooms.flatMap((room) => {
    const { size: cells, spots } = spotsFor(room, sizes);
    const size = cells * place.cell;
    return room.icons.map((icon, i) => {
      const spot = spots[i]!;
      const middle = toDrawn(spot.x, spot.y);
      const left = snap(place.left + middle.x * place.cell - size / 2, place.layerLeft);
      const top = snap(place.top + middle.y * place.cell - size / 2, place.layerTop);
      return { ...icon, key: `${room.id}:${i}`, near: room.near, size, left, top };
    });
  });

  return (
    <div ref={layerRef} className="minimap-icons">
      {placed.map(({ key, src, label, near, unidentified, invalid, size, left, top }) => {
        const marks = [near && "near", unidentified && "unidentified", invalid && "invalid"].filter(Boolean);
        return (
          <img key={key} className={["minimap-person", ...marks].join(" ")} src={src} alt={label} style={{ left, top, width: size, height: size }} />
        );
      })}
      {/* After every icon, so a neighbour never covers a badge. */}
      {placed.map(({ key, invalid, size, left, top }) => invalid && <InvalidBadge key={key} x={left + size} y={top + size} size={size * BADGE} />)}
    </div>
  );
}

/** The badge's width, in icons. */
const BADGE = 0.6;

/** The red circle with a white X centred on the bottom right corner of an invalid marker's icon (owner, 2026-12-22), so it can overlap a wall. */
function InvalidBadge({ x, y, size }: { x: number; y: number; size: number }) {
  return (
    <svg
      className="minimap-invalid-badge"
      viewBox="-0.3 -0.3 0.6 0.6"
      style={{ left: x - size / 2, top: y - size / 2, width: size, height: size }}
      aria-hidden="true"
    >
      <circle r={0.27} />
      <path d="M-0.13 -0.13L0.13 0.13M0.13 -0.13L-0.13 0.13" />
    </svg>
  );
}
