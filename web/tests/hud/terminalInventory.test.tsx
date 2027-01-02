// @vitest-environment jsdom
//
// A terminal or a text window in the room view's panel (TerminalOverlay, RoomWindowOverlay), in the real GameView: the inventory and map
// open over it and come back to it with what was in it kept, closing gives the focus back to the button that opened it, and a text window
// doesn't outlive the room view being taken over (death, a cockpit).

import { act, cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { interfaceId, patrolShip, viewFor, type GameState } from "@mush2/shared";

const layout = vi.hoisted(() => {
  const flags = { mobile: false };
  window.matchMedia = (query: string) =>
    ({
      get matches() {
        return flags.mobile;
      },
      media: query,
      onchange: null,
      addEventListener() {},
      removeEventListener() {},
      addListener() {},
      removeListener() {},
      dispatchEvent: () => false,
    }) as MediaQueryList;
  Element.prototype.getAnimations = () => [];
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  return flags;
});

import { loadGameLocale } from "../../src/i18n/index.ts";
await loadGameLocale();
import { GameView } from "../../src/GameView.tsx";
import { setSinglePress } from "../../src/pressMode.ts";
import { act as play, giveItems, kill, moveTo, moveToEquipment, SAMPLE_SEAT, sampleState } from "../../src/designKit/sampleView.ts";

beforeEach(() => {
  layout.mobile = false;
  setSinglePress(true);
});
afterEach(() => {
  cleanup();
  setSinglePress(false);
});

function show(state: GameState) {
  const el = (s: GameState) => <GameView view={viewFor(s, SAMPLE_SEAT)} send={() => {}} onLeave={() => {}} />;
  const { rerender } = render(el(state));
  return (next: GameState) => act(async () => rerender(el(next)));
}
const inspect = () => document.querySelector<HTMLElement>(".inspect")!;
const inspectButton = (name: string | RegExp) => within(inspect()).getByRole("button", { name });
const panel = () => document.querySelector<HTMLElement>(".room-terminal-popup");
const panelTab = (name: string) => screen.getAllByRole("tab", { name }).find((tab) => tab.closest(".panel-tabs") && !tab.closest("[hidden]"))!;
const closePanel = (popup: HTMLElement) => userEvent.click(within(popup).getByRole("button", { name: "Close" }));

/** Opens the Com center from its Access button, as a player does. */
async function openComms() {
  show(moveToEquipment(sampleState(), "COM_CENTER"));
  const inRoom = [...document.querySelectorAll<HTMLElement>('[data-group="equipment"] button')];
  await userEvent.click(inRoom.find((b) => /Com/i.test(b.textContent!))!);
  await userEvent.click(inspectButton(/^Access/));
}

/** Pressing Access pins its card open, so the first Escape closes the card and the second the terminal. */
const escapeTwice = () => userEvent.keyboard("{Escape}{Escape}");

/** Your drone, with its Rename window open. */
function withDrone(state = sampleState()): GameState {
  const s = giveItems(state, ["support_drone"]);
  const drone = s.items.at(-1)!;
  drone.owner = SAMPLE_SEAT;
  drone.customName = "Sparky";
  return s;
}
async function openRename() {
  await userEvent.click(document.querySelector<HTMLElement>(".inventory-overlay .inventory-toggle")!);
  const carried = document.querySelector<HTMLElement>('[data-zone="inventory"]')!;
  await userEvent.click(within(carried).getByRole("button", { name: /Sparky|drone/i }));
  if (layout.mobile) await userEvent.click(within(document.querySelector<HTMLElement>(".bottom-nav")!).getByRole("button", { name: /Inspect/ }));
  await userEvent.click(inspectButton("Rename"));
}

describe("the inventory and map over a terminal", () => {
  it("open from their tabs and come back to the terminal, which keeps its place", async () => {
    await openComms();
    await userEvent.click(within(panel()!).getByRole("tab", { name: /Minigames/ }));
    for (const [name, popup] of [["Inventory", ".inventory-popup"], ["Ship map", ".map-popup"]] as const) {
      await userEvent.click(panelTab(name));
      expect(document.querySelector(popup)).not.toBeNull();
      expect(panel()!.hidden).toBe(true);
      await closePanel(document.querySelector<HTMLElement>(popup)!);
      expect(document.querySelector(popup)).toBeNull();
      expect(panel()!.hidden).toBe(false);
      expect(within(panel()!).getByRole("tab", { name: /Minigames/ }).getAttribute("aria-selected")).toBe("true");
    }
  });
});

describe("closing gives the focus back", () => {
  it.each(["×", "Escape"])("to Access, from a terminal closed with %s", async (how) => {
    await openComms();
    expect(panel()!.contains(document.activeElement)).toBe(true);
    if (how === "×") await closePanel(panel()!);
    else await escapeTwice();
    expect(panel()).toBeNull();
    expect(document.activeElement).toBe(inspectButton(/^Access/));
  });

  it.each(["desktop", "phone"])("to Rename, from its window (%s)", async (size) => {
    layout.mobile = size === "phone";
    show(withDrone());
    await openRename();
    const onTab = () => document.querySelector(".three-panel")!.getAttribute("data-panel");
    const focus = vi.spyOn(HTMLElement.prototype, "focus");
    // jsdom lets hidden elements take focus, so check the tab was already back when Rename was focused.
    const tabs: [Element, string | null][] = [];
    focus.mockImplementation(function (this: HTMLElement) {
      tabs.push([this, onTab()]);
    });
    await closePanel(panel()!);
    focus.mockRestore();
    expect(panel()).toBeNull();
    const rename = tabs.find(([el]) => el === inspectButton("Rename"));
    expect(rename).toBeDefined();
    if (size === "phone") expect(rename![1]).toBe("inspect");
  });

  it("to the Inspect panel, when the button is gone", async () => {
    await openComms();
    inspectButton(/^Access/).remove();
    await escapeTwice();
    expect(document.activeElement).toBe(inspect());
  });
});

describe("a text window when something takes over the room view", () => {
  it("closes when you die", async () => {
    const s = withDrone();
    const update = show(s);
    await openRename();
    expect(panel()).not.toBeNull();
    await update(kill(s));
    expect(document.querySelector(".death-notice")).not.toBeNull();
    expect(panel()).toBeNull();
  });

  it("closes when you take off", async () => {
    const ship = patrolShip("PATROL_SHIP_A_0")!;
    const s = withDrone(moveTo(sampleState(), ship.bay));
    s.bios.crew_lock = "projects";
    const update = show(s);
    await openRename();
    expect(panel()).not.toBeNull();
    await update(play(s, { type: "takeoff", equipment: interfaceId(ship) }));
    expect(document.querySelector(".space-cockpit")).not.toBeNull();
    expect(panel()).toBeNull();
  });
});
