// @vitest-environment jsdom
//
// The buttons over a broken thing in the room: what the rules offer on it, as icons.

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { applyAction, type Action, type GameState, type Target, viewFor } from "@mush2/shared";

vi.hoisted(() => {
  window.matchMedia = (query: string) =>
    ({ matches: false, media: query, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false }) as MediaQueryList;
  Element.prototype.getAnimations = () => [];
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

import { loadGameLocale } from "../../src/i18n/index.ts";
await loadGameLocale();
import { SAMPLE_SEAT, sampleState } from "../../src/designKit/sampleView.ts";
import { quickActions } from "../../src/hud/QuickActionButton.tsx";
import { SelectionButtons } from "../../src/hud/SelectionButtons.tsx";
import { optionsOn } from "../../src/hud/targets.ts";

afterEach(cleanup);

/** The sample game, with one of your room's machines and one of its doors broken and not reported. */
function brokenRoom() {
  const state = sampleState({ role: "human" });
  const { room } = state.players.find((p) => p.id === SAMPLE_SEAT)!;
  const machine = { id: "broken-1", type: "SHOWER", broken: true };
  state.equipment[room] = [machine as never];
  const door = viewFor(state, SAMPLE_SEAT).doors[0]!.id;
  state.doors[door] = { ...state.doors[door], broken: true };
  state.reports = [];
  return { state, machine: { kind: "equipment", id: machine.id } as Target, door: { kind: "door", id: door } as Target };
}

function show(state: GameState, target: Target, onInspect?: () => void) {
  const view = viewFor(state, SAMPLE_SEAT);
  const onAction = vi.fn<(action: Action) => void>();
  render(<SelectionButtons view={view} target={target} quick={quickActions(optionsOn(view, target))} onAction={onAction} onInspect={onInspect} />);
  return onAction;
}
const shown = () => screen.queryAllByRole("button").map((b) => b.dataset.action);
const icon = (action: string) => document.querySelector(`[data-action="${action}"] img`)?.getAttribute("src");

describe("SelectionButtons", () => {
  it("offers Repair and Report on broken equipment, with the wrench and the alert bar's alert icon", () => {
    const { state, machine } = brokenRoom();
    show(state, machine);
    expect(shown()).toEqual(["repair", "report_equipment"]);
    expect(icon("repair")).toContain("engineer");
    expect(icon("report_equipment")).toContain("alert.png");
  });

  it("offers them on a broken door, with the alert bar's door icon", () => {
    const { state, door } = brokenRoom();
    const onAction = show(state, door);
    expect(shown()).toEqual(["repair", "report_door"]);
    expect(icon("report_door")).toContain("door.png");
    const report = document.querySelector('[data-action="report_door"]')!;
    fireEvent.click(report);
    fireEvent.click(report);
    expect(onAction).toHaveBeenCalledExactlyOnceWith({ type: "report_door", door: door.id });
  });

  it("leaves Report out once it is reported", () => {
    const { state, machine } = brokenRoom();
    const reported = applyAction(state, SAMPLE_SEAT, { type: "report_equipment", equipment: machine.id });
    if (!reported.ok) throw new Error(reported.error);
    show(reported.state, machine);
    expect(shown()).toEqual(["repair"]);
  });

  it("puts Inspect first on phones", () => {
    const { state, machine } = brokenRoom();
    const onInspect = vi.fn();
    show(state, machine, onInspect);
    expect(shown()).toEqual([undefined, "repair", "report_equipment"]);
    fireEvent.click(screen.getByRole("button", { name: "Inspect" }));
    expect(onInspect).toHaveBeenCalledOnce();
  });
});
