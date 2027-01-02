import { describe, expect, it } from "vitest";
import planJson from "@mush2/assets/derived/ship-plan.json";
import type { CellRun, ShipPlan } from "@mush2/shared";
import { cellsPath, cutPlan, equipmentRuns, iconSpots, MINIMAP_CUT, outlinePath, reportedBrokenEquipment, runsPath, squareSpots } from "../../src/scene/plan.ts";

const plan = planJson as ShipPlan;

describe("runsPath", () => {
  it("draws one rectangle per run", () => {
    expect(runsPath([[2, 3, 4]])).toBe("M2 3h4v1h-4z");
    expect(cellsPath([[1, 1], [2, 1]])).toBe("M1 1h1v1h-1zM2 1h1v1h-1z");
  });
});

describe("outlinePath", () => {
  it("strokes only the outer edges of a room's cells", () => {
    // Two cells, one above the other: the edge between them is not drawn.
    expect(outlinePath([[2, 3, 1], [2, 4, 1]])).toBe("M2 3h1M2 3v1M3 3v1M2 5h1M2 4v1M3 4v1");
  });
});

describe("iconSpots", () => {
  /** True when the icon's square covers only cells of the room. */
  const clear = (runs: CellRun[], p: { x: number; y: number }, size: number) => {
    const cells = new Set(runs.flatMap(([x, y, n]) => Array.from({ length: n }, (_, i) => `${x + i},${y}`)));
    for (let x = Math.floor(p.x - size / 2 + 1e-6); x < Math.ceil(p.x + size / 2 - 1e-6); x++) {
      for (let y = Math.floor(p.y - size / 2 + 1e-6); y < Math.ceil(p.y + size / 2 - 1e-6); y++) {
        if (!cells.has(`${x},${y}`)) return false;
      }
    }
    return true;
  };

  const SIZES = [3.2, 1.6];
  const apart = (a: { x: number; y: number }, b: { x: number; y: number }, size: number) =>
    Math.abs(a.x - b.x) >= size - 1e-6 || Math.abs(a.y - b.y) >= size - 1e-6;

  it("never covers one icon with another, or goes more than half a cell over the walls, in every room of the real plan", () => {
    for (const room of plan.rooms) {
      for (const n of [1, 3, 8, 40]) {
        const { size, spots } = iconSpots(room.runs, n, SIZES);
        const where = `${room.id} with ${n}`;
        expect(spots).toHaveLength(n);
        expect(size).toBeGreaterThanOrEqual(1);
        expect(size).toBeLessThanOrEqual(3.2);
        // One of the given sizes stays inside the walls; a smaller one may reach half a cell over them.
        const inside = SIZES.includes(size) && spots.every((p) => clear(room.runs, p, size));
        if (!inside) for (const p of spots) expect(clear(room.runs, p, size - 1), where).toBe(true);
        if (size === 1) continue; // past what fits, people share spots
        for (const [i, p] of spots.entries()) {
          for (const q of spots.slice(i + 1)) expect(apart(p, q, size), where).toBe(true);
        }
      }
    }
  });

  it("uses the largest size that fits", () => {
    const room: CellRun[] = [[0, 0, 10], [0, 1, 10], [0, 2, 10], [0, 3, 10]];
    expect(iconSpots(room, 1, SIZES).size).toBe(3.2);
    const corridor = iconSpots([[0, 0, 10], [0, 1, 10]], 1, [3.2, 2]);
    expect(corridor.size).toBe(2);
    expect(corridor.spots).toEqual([{ x: 5, y: 1 }]);
  });

  it("handles an empty room and nobody", () => {
    expect(iconSpots([], 2, [3]).spots).toEqual([]);
    expect(iconSpots([[0, 0, 3]], 0, [3]).spots).toEqual([]);
  });
});

describe("squareSpots", () => {
  it("keeps every square a cell clear of the walls and the others, in every room of the real plan", () => {
    for (const room of plan.rooms) {
      const cells = new Set(room.runs.flatMap(([x, y, n]) => Array.from({ length: n }, (_, i) => `${x + i},${y}`)));
      for (const n of [0, 1, 3, 8, 40]) {
        const { size, spots } = squareSpots(room.runs, n);
        expect(spots.length).toBeLessThanOrEqual(n);
        if (n > 0) expect(spots.length, room.id).toBeGreaterThan(0);
        for (const [i, p] of spots.entries()) {
          for (let x = p.x - 1; x <= p.x + size; x++) for (let y = p.y - 1; y <= p.y + size; y++) expect(cells.has(`${x},${y}`), room.id).toBe(true);
          for (const q of spots.slice(i + 1)) expect(Math.abs(p.x - q.x) > size || Math.abs(p.y - q.y) > size, room.id).toBe(true);
        }
      }
    }
  });
});

describe("reportedBrokenEquipment", () => {
  it("extracts reported equipment and includes a broken Gravity Simulator", () => {
    const out = reportedBrokenEquipment({
      reports: [
        { kind: "fire", room: "LABORATORY", by: "FIRE_SENSOR" },
        { kind: "equipment", room: "MOTOR_ROOM", equipment: "PILGRED", id: "MOTOR_ROOM:PILGRED", by: "chun" },
        { kind: "door", door: "COMMAND_CENTER+CORRIDOR_A", by: "DOOR_SENSOR" },
      ],
      gravity: "broken",
    });
    expect(out).toEqual([
      { id: "MOTOR_ROOM:PILGRED", room: "MOTOR_ROOM", equipment: "PILGRED" },
      { id: "LABORATORY:GRAVITY_SIMULATOR", room: "LABORATORY", equipment: "GRAVITY_SIMULATOR" },
    ]);
  });

  it("omits the Gravity Simulator when restarting or working", () => {
    expect(reportedBrokenEquipment({ reports: [], gravity: "restarting" })).toEqual([]);
    expect(reportedBrokenEquipment({ reports: [], gravity: null })).toEqual([]);
  });
});

describe("equipmentRuns", () => {
  it("finds exact ids, falls back to room:type for built equipment, and falls back to room centre when unmapped", () => {
    expect(equipmentRuns(plan, { id: "MOTOR_ROOM:PILGRED", room: "MOTOR_ROOM", equipment: "PILGRED" }).length).toBeGreaterThan(0);
    // Built sofas have a numeric suffix at runtime (`REFECTORY:SOFA:12`), matching the room's SOFA slot.
    expect(equipmentRuns(plan, { id: "REFECTORY:SOFA:12", room: "REFECTORY", equipment: "SOFA" })).toEqual(
      equipmentRuns(plan, { id: "REFECTORY:SOFA", room: "REFECTORY", equipment: "SOFA" }),
    );
    // Nexus has no sofa tile in the map, so a built sofa falls back to a patch inside Nexus.
    expect(equipmentRuns(plan, { id: "NEXUS_ROOM:SOFA:99", room: "NEXUS_ROOM", equipment: "SOFA" }).length).toBeGreaterThan(0);
    // Off-plan rooms (e.g. patrol ships) return nothing.
    expect(equipmentRuns(plan, { id: "PATROL_SHIP_A_0:PATROL_COMMAND", room: "PATROL_SHIP_A_0", equipment: "PATROL_COMMAND" })).toEqual([]);
  });
});

describe("the minimap's plan (MINIMAP_CUT)", () => {
  const small = cutPlan(plan, MINIMAP_CUT);
  const cellCount = (runs: CellRun[]) => runs.reduce((sum, [, , n]) => sum + n, 0);

  it("is smaller, and every room keeps space for 16 people, or for as many as it had", () => {
    expect([small.width, small.height]).toEqual([plan.width - 9, plan.height - 2]);
    for (const [i, room] of small.rooms.entries()) {
      const had = squareSpots(plan.rooms[i]!.runs, 16).spots.length;
      expect(squareSpots(room.runs, 16).spots.length, room.id).toBe(had);
    }
  });

  it("keeps every door whole, with its two rooms on either side", () => {
    for (const [i, door] of small.doors.entries()) {
      expect(door.cells).toHaveLength(plan.doors[i]!.cells.length);
      for (const id of door.rooms) {
        const runs = small.rooms.find((r) => r.id === id)!.runs;
        const touches = door.cells.some(([x, y]) =>
          runs.some(([left, row, n]) => (row === y && (left + n === x || left === x + 1)) || (Math.abs(row - y) === 1 && x >= left && x < left + n)),
        );
        expect(touches, `${door.rooms.join()} at ${id}`).toBe(true);
      }
    }
  });

  it("keeps equipment inside its room, and nearly whole", () => {
    for (const [i, equipment] of small.equipment.entries()) {
      const room = small.rooms.find((r) => r.id === equipment.room)!;
      const cells = new Set(room.runs.flatMap(([x, y, n]) => Array.from({ length: n }, (_, k) => `${x + k},${y}`)));
      for (const [x, y, n] of equipment.runs) for (let k = 0; k < n; k++) expect(cells.has(`${x + k},${y}`), equipment.id).toBe(true);
      const before = cellCount(plan.equipment[i]!.runs);
      expect(cellCount(equipment.runs), equipment.id).toBeGreaterThanOrEqual(before * 0.75);
    }
  });
});
