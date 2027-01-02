// The mark on a secret or covert action's button must agree with the log: it says an action would be seen exactly when its
// line would reach someone else, and says nothing the player's own view doesn't.

import { describe, expect, it } from "vitest";
import { exposureOf } from "../src/exposure.ts";
import { logCovert, logSecret } from "../src/log.ts";
import { createGame, viewFor } from "../src/rules.ts";
import type { Action, GameState } from "../src/types.ts";
import { installCameraIn } from "./cameras.ts";
import { makeSeats, testConfig } from "./support.ts";

const CONSUME: Action = { type: "consume", item: "x" };
const DEMORALIZE: Action = { type: "demoralize", target: "p1" };
const TAKE: Action = { type: "take", item: "x" };

/** p0 alone in BRIDGE, or with p1; everyone else is elsewhere. */
function ship({ company = false, camera = false } = {}): GameState {
  const s = createGame(makeSeats(3), testConfig({ mushCount: 1 }), 1, { p0: "mush" });
  for (const p of s.players) {
    p.room = p.id === "p0" || (company && p.id === "p1") ? "BRIDGE" : "MEDLAB";
    p.skills = [];
  }
  if (camera) installCameraIn(s, "BRIDGE");
  return s;
}

const leaks = (s: GameState, log: typeof logSecret) => {
  const copy = structuredClone(s);
  log(copy, "p0", "consumed");
  return copy.log.at(-1)!.leaked === true;
};

describe("exposureOf", () => {
  const rooms = [
    { company: false, camera: false },
    { company: true, camera: false },
    { company: false, camera: true },
    { company: true, camera: true },
  ];
  it.each(rooms)("agrees with the log (company $company, camera $camera)", (room) => {
    const s = ship(room);
    const view = viewFor(s, "p0");
    expect(exposureOf(view, CONSUME) !== null).toBe(leaks(s, logSecret));
    expect(exposureOf(view, DEMORALIZE) !== null).toBe(leaks(s, logCovert));
  });

  it("names the camera before the crew, and ignores a broken camera and the dead", () => {
    expect(exposureOf(viewFor(ship({ company: true, camera: true }), "p0"), CONSUME)).toBe("camera");
    const s = ship({ company: true, camera: true });
    s.equipment.BRIDGE!.at(-1)!.broken = true;
    expect(exposureOf(viewFor(s, "p0"), CONSUME)).toBe("crew");
    s.players.find((p) => p.id === "p1")!.alive = false;
    expect(exposureOf(viewFor(s, "p0"), CONSUME)).toBeNull();
  });

  it("marks an Outcast's secret actions even alone, and never a public action", () => {
    const s = ship();
    s.players.find((p) => p.id === "p0")!.outcastBy = "p1";
    expect(exposureOf(viewFor(s, "p0"), CONSUME)).toBe("outcast");
    expect(exposureOf(viewFor(ship({ company: true, camera: true }), "p0"), TAKE)).toBeNull();
  });
});
