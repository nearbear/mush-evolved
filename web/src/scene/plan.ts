// Pure helpers for drawing Mush/derived/ship-plan.json (the minimap's deck
// plan). No DOM: shapes come out as SVG path data in plan cells.

import { GRAVITY_SIMULATOR, type Alerts, type CellRun, type RoomId, type ShipPlan } from "@mush2/shared";

/** One broken piece of equipment to highlight on the minimap. */
export interface MinimapBrokenEquipment {
  id: string;
  room: RoomId;
  equipment: string;
}

/**
 * Equipment to highlight as broken on the minimap: every reported equipment breakdown (by a player or by the
 * Anomaly detector), plus the Gravity Simulator when broken (its state is public on `alerts.gravity`).
 */
export function reportedBrokenEquipment(alerts: Pick<Alerts, "reports" | "gravity">): MinimapBrokenEquipment[] {
  const list: MinimapBrokenEquipment[] = alerts.reports.flatMap((r) =>
    r.kind === "equipment" ? [{ id: r.id, room: r.room, equipment: r.equipment }] : [],
  );
  if (alerts.gravity === "broken" && !list.some((e) => e.equipment === GRAVITY_SIMULATOR)) {
    list.push({ id: `LABORATORY:${GRAVITY_SIMULATOR}`, room: "LABORATORY", equipment: GRAVITY_SIMULATOR });
  }
  return list;
}

/**
 * Finds the plan runs for a piece of equipment: exact id first, then `${room}:${type}` (for built-only
 * equipment like sofas whose runtime id has a numeric suffix), falling back to a 3x3 patch in the room's
 * centre if the room has no tile for it (e.g. a sofa built in the Nexus or Hydroponics).
 */
export function equipmentRuns(plan: ShipPlan, entry: MinimapBrokenEquipment): CellRun[] {
  const exact = plan.equipment.find((e) => e.id === entry.id);
  if (exact) return exact.runs;
  const byType = plan.equipment.find((e) => e.id === `${entry.room}:${entry.equipment}`);
  if (byType) return byType.runs;
  const room = plan.rooms.find((r) => r.id === entry.room);
  if (!room || room.runs.length === 0) return [];
  const cells = room.runs.flatMap(([x, y, n]) => Array.from({ length: n }, (_, i) => [x + i, y] as const));
  const cellSet = new Set(cells.map(([x, y]) => `${x},${y}`));
  const [cx, cy] = cells[Math.floor(cells.length / 2)]!;
  const out: CellRun[] = [];
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (!cellSet.has(`${cx + dx},${cy + dy}`)) continue;
      const last = out.at(-1);
      if (last && last[1] === cy + dy && last[0] + last[2] === cx + dx) last[2]++;
      else out.push([cx + dx, cy + dy, 1]);
    }
  }
  return out;
}

/** One SVG path covering every run: a 1-cell-tall rectangle per run. */
export function runsPath(runs: CellRun[]): string {
  return runs.map(([x, y, n]) => `M${x} ${y}h${n}v1h${-n}z`).join("");
}

/** Path for single cells, such as a door's. */
export const cellsPath = (cells: [number, number][]) => runsPath(cells.map(([x, y]) => [x, y, 1]));

/** Path along the outer edge of a room's cells, to stroke as its outline (`runsPath` would stroke every row). */
export function outlinePath(runs: CellRun[]): string {
  const cells = runs.flatMap(([x, y, n]) => Array.from({ length: n }, (_, i) => [x + i, y] as const));
  const inside = new Set(cells.map(([x, y]) => `${x},${y}`));
  return cells
    .map(([x, y]) =>
      [
        inside.has(`${x},${y - 1}`) ? "" : `M${x} ${y}h1`,
        inside.has(`${x},${y + 1}`) ? "" : `M${x} ${y + 1}h1`,
        inside.has(`${x - 1},${y}`) ? "" : `M${x} ${y}v1`,
        inside.has(`${x + 1},${y}`) ? "" : `M${x + 1} ${y}v1`,
      ].join(""),
    )
    .join("");
}

/** Whole columns and rows of the plan to leave out. */
export interface PlanLines {
  columns: readonly number[];
  rows: readonly number[];
}

/**
 * What the minimap leaves out of the plan's largest rooms (Command, the engine room, the bays, the Icarus): they only need space for 16
 * people's squares (owner, 2027-01-01). A line goes through the whole ship, so these miss every door and every room with no space to spare.
 */
export const MINIMAP_CUT: PlanLines = { columns: [4, 5, 6, 81, 84, 92, 93, 94, 95], rows: [2, 43] };

/** `at` moved into `low`..`high`. */
const within = (at: number, low: number, high: number) => Math.max(low, Math.min(high, at));

/** The plan without the `cut` lines. Equipment is moved, not cut, so a highlight never shrinks to a sliver. */
export function cutPlan(plan: ShipPlan, cut: PlanLines): ShipPlan {
  const newX = (x: number) => x - cut.columns.filter((column) => column < x).length;
  const newY = (y: number) => y - cut.rows.filter((row) => row < y).length;
  const cutRuns = (runs: readonly CellRun[]): CellRun[] => {
    const kept = runs.filter(([, y]) => !cut.rows.includes(y));
    const moved = kept.map(([x, y, n]): CellRun => {
      const lost = cut.columns.filter((column) => column >= x && column < x + n).length;
      return [newX(x), newY(y), n - lost];
    });
    return moved.filter(([, , n]) => n > 0);
  };
  const rooms = plan.rooms.map((room) => ({ ...room, runs: cutRuns(room.runs) }));

  const moveEquipment = (equipment: ShipPlan["equipment"][number]) => {
    const room = rooms.find((r) => r.id === equipment.room)!;
    const box = boxOf(equipment.runs);
    const walls = boxOf(room.runs);
    const left = within(newX(box.left), walls.left, walls.right - (box.right - box.left));
    const top = within(newY(box.top), walls.top, walls.bottom - (box.bottom - box.top));
    const moved = equipment.runs.map(([x, y, n]): CellRun => [x - box.left + left, y - box.top + top, n]);
    return { ...equipment, runs: moved.flatMap((run) => inRoom(run, room.runs)) };
  };

  return {
    width: plan.width - cut.columns.length,
    height: plan.height - cut.rows.length,
    rooms,
    doors: plan.doors.map((door) => {
      const kept = door.cells.filter(([x, y]) => !cut.columns.includes(x) && !cut.rows.includes(y));
      return { ...door, cells: kept.map(([x, y]): [number, number] => [newX(x), newY(y)]) };
    }),
    walls: cutRuns(plan.walls),
    equipment: plan.equipment.map(moveEquipment),
  };
}

/** The box around `runs`; `right` and `bottom` are just past it. */
function boxOf(runs: readonly CellRun[]) {
  return {
    left: Math.min(...runs.map(([x]) => x)),
    right: Math.max(...runs.map(([x, , n]) => x + n)),
    top: Math.min(...runs.map(([, y]) => y)),
    bottom: Math.max(...runs.map(([, y]) => y + 1)),
  };
}

/** The parts of a run that are on the room's cells. */
function inRoom([x, y, n]: CellRun, room: readonly CellRun[]): CellRun[] {
  return room
    .filter(([, roomY]) => roomY === y)
    .map(([roomX, , length]): CellRun => {
      const left = Math.max(x, roomX);
      const right = Math.min(x + n, roomX + length);
      return [left, y, right - left];
    })
    .filter(([, , length]) => length > 0);
}

/** A point on the plan, in cells. */
export interface Spot {
  x: number;
  y: number;
}

/** Where a room's icons go: their centres, each icon `size` cells across. */
export interface IconSpots {
  size: number;
  spots: Spot[];
}

/** How finely icons are placed, in cells. */
const SPOT_STEP = 0.25;
/** The most space between icons' centres, in icons, so a few people stay a group instead of going to the corners. */
const WIDEST_GAP = 1.75;
/** How far an icon may reach over the walls where the room is too full otherwise, in cells: two rooms' icons still can't meet. */
const WALL_REACH = 0.5;

/** Every centre where a square of `size` lies entirely on the room's cells. */
function centersThatFit(runs: CellRun[], size: number): Spot[] {
  const cells = new Set(runs.flatMap(([x, y, n]) => Array.from({ length: n }, (_, i) => `${x + i},${y}`)));
  const half = size / 2;
  const eps = 1e-9;
  const fits = (cx: number, cy: number) => {
    for (let x = Math.floor(cx - half + eps); x < cx + half - eps; x++) {
      for (let y = Math.floor(cy - half + eps); y < cy + half - eps; y++) {
        if (!cells.has(`${x},${y}`)) return false;
      }
    }
    return true;
  };
  const left = Math.min(...runs.map(([x]) => x));
  const right = Math.max(...runs.map(([x, , n]) => x + n));
  const top = Math.min(...runs.map(([, y]) => y));
  const bottom = Math.max(...runs.map(([, y]) => y + 1));
  const found: Spot[] = [];
  for (let y = top; y <= bottom; y += SPOT_STEP) {
    for (let x = left; x <= right; x += SPOT_STEP) {
      if (fits(x, y)) found.push({ x, y });
    }
  }
  return found;
}

/** As many of `centers` as can be at least `gap` apart, across or down, in reading order. */
function spacedOut(centers: Spot[], gap: number): Spot[] {
  const kept: Spot[] = [];
  const isFree = ({ x, y }: Spot) => kept.every((k) => Math.abs(k.x - x) >= gap || Math.abs(k.y - y) >= gap);
  for (const center of centers) {
    if (isFree(center)) kept.push(center);
  }
  return kept;
}

/** The middle of the box around `spots`. */
function middleOf(spots: Spot[]): Spot {
  const xs = spots.map((s) => s.x);
  const ys = spots.map((s) => s.y);
  return { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
}

/** `spots` moved together to the middle of `centers`, or as they were where one of them would no longer be on a centre. */
function centred(spots: Spot[], centers: Spot[]): Spot[] {
  const from = middleOf(spots);
  const to = middleOf(centers);
  const toStep = (n: number) => Math.round(n / SPOT_STEP) * SPOT_STEP;
  const moved = spots.map((s) => ({ x: s.x + toStep(to.x - from.x), y: s.y + toStep(to.y - from.y) }));
  const allowed = new Set(centers.map((c) => `${c.x},${c.y}`));
  return moved.every((m) => allowed.has(`${m.x},${m.y}`)) ? moved : spots;
}

/** `count` of `centers`, as far apart as they go up to WIDEST_GAP, or null where icons of `size` would overlap. */
function spotsApart(centers: Spot[], count: number, size: number): Spot[] | null {
  for (const share of [WIDEST_GAP, 1.5, 1.25, 1.1, 1]) {
    const apart = spacedOut(centers, size * share);
    if (apart.length < count) continue;
    const chosen = Array.from({ length: count }, (_, i) => apart[Math.floor(((i + 0.5) * apart.length) / count)]!);
    return centred(chosen, centers);
  }
  return null;
}

/**
 * Where to draw `count` square icons in a room so that none covers another (owner, 2027-01-01): at the first of `sizes` (in cells,
 * largest first) that leaves space for all of them inside the walls, else at the last, reaching a little over the walls, else
 * smaller than any of them. Past what fits at one cell each, people share spots.
 */
export function iconSpots(runs: CellRun[], count: number, sizes: readonly number[]): IconSpots {
  const smallest = sizes.at(-1) ?? 1;
  if (count === 0 || runs.length === 0) return { size: smallest, spots: [] };
  for (const size of sizes) {
    const spots = spotsApart(centersThatFit(runs, size), count, size);
    if (spots) return { size, spots };
  }
  for (let size = smallest; size > 1; size -= 0.2) {
    const spots = spotsApart(centersThatFit(runs, size - 2 * WALL_REACH), count, size);
    if (spots) return { size, spots };
  }
  const centers = centersThatFit(runs, 1);
  const spots = spotsApart(centers, count, 1);
  return { size: 1, spots: spots ?? Array.from({ length: count }, (_, i) => centers[Math.floor(((i + 0.5) * centers.length) / count)]!) };
}

/** Where people's squares go on the minimap: top-left cells, each square `size` cells across. */
export interface SquareSpots {
  size: number;
  spots: { x: number; y: number }[];
}

/** Every square of `size` cells that fits in the room with a clear cell all round it, so none touches a wall or another. */
function clearSquares(runs: CellRun[], size: number): SquareSpots["spots"] {
  const cells = new Set(runs.flatMap(([x, y, n]) => Array.from({ length: n }, (_, i) => `${x + i},${y}`)));
  const isClear = (left: number, top: number) => {
    for (let x = left - 1; x <= left + size; x++) {
      for (let y = top - 1; y <= top + size; y++) {
        if (!cells.has(`${x},${y}`)) return false;
      }
    }
    return true;
  };
  const found: SquareSpots["spots"] = [];
  const isFree = (x: number, y: number) => found.every((s) => Math.abs(s.x - x) > size || Math.abs(s.y - y) > size);
  const rows = [...runs].sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  for (const [left, y, length] of rows) {
    for (let x = left; x < left + length; x++) {
      if (isClear(x, y) && isFree(x, y)) found.push({ x, y });
    }
  }
  return found;
}

/**
 * `count` squares of 2 cells spread through a room, or of 1 cell in a room too full for those. Past what fits even then,
 * only as many as do: they never touch a wall or each other (owner, 2027-01-01).
 */
export function squareSpots(runs: CellRun[], count: number): SquareSpots {
  const large = clearSquares(runs, 2);
  const size = count <= large.length ? 2 : 1;
  const all = size === 2 ? large : clearSquares(runs, 1);
  const shown = Math.min(count, all.length);
  const spots = Array.from({ length: shown }, (_, i) => all[Math.floor(((i + 0.5) * all.length) / shown)]!);
  return { size, spots };
}
