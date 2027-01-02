// @vitest-environment jsdom
//
// Tests for InventoryPanel room-item stacking (identical-looking items stack in the room,
// while carried inventory items stay unstacked in their physical slots).

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { viewFor } from "@mush2/shared";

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
import { InventoryPanel } from "../../src/hud/InventoryPanel.tsx";
import { SAMPLE_SEAT, sampleState } from "../../src/designKit/sampleView.ts";

afterEach(cleanup);

function makeRationsState(role: "human" | "mush") {
  const state = sampleState({ role });
  const you = state.players.find((p) => p.id === SAMPLE_SEAT)!;
  state.items = [];
  for (let i = 1; i <= 31; i++) {
    state.items.push({ id: `r-${i}`, type: "uncooked_ration", at: { kind: "room", id: you.room } });
  }
  state.items.push({ id: "r-spiked", type: "uncooked_ration", at: { kind: "room", id: you.room }, spores: 1 });
  return state;
}

describe("InventoryPanel stacking", () => {
  it("stacks 31 normal rations and 1 spiked ration into one room slot of 32 for a human", () => {
    const view = viewFor(makeRationsState("human"), SAMPLE_SEAT);
    const { container } = render(
      <InventoryPanel view={view} selected={{ kind: "player", id: SAMPLE_SEAT }} onAction={() => {}} onSelect={() => {}} />,
    );
    const roomSlots = container.querySelectorAll('[data-zone="room"] li.item-slot');
    expect(roomSlots).toHaveLength(1);
    expect(roomSlots[0]!.querySelector(".item-count")?.textContent).toBe("32");
    expect(roomSlots[0]!.querySelector("button.item-tile")?.getAttribute("aria-label")).toContain("×32");
  });

  it("shows 31 normal rations and 1 spiked ration in two separate room slots for a Mush", () => {
    const view = viewFor(makeRationsState("mush"), SAMPLE_SEAT);
    const { container } = render(
      <InventoryPanel view={view} selected={{ kind: "player", id: SAMPLE_SEAT }} onAction={() => {}} onSelect={() => {}} />,
    );
    const roomSlots = [...container.querySelectorAll('[data-zone="room"] li.item-slot')];
    expect(roomSlots).toHaveLength(2);
    const counts = roomSlots.map((slot) => slot.querySelector(".item-count")?.textContent ?? null).sort();
    expect(counts).toEqual(["31", null]);
  });

  it("keeps carried inventory items unstacked so each occupies its own slot", () => {
    const state = sampleState({ role: "human" });
    state.items = [
      { id: "c-1", type: "uncooked_ration", at: { kind: "player", id: SAMPLE_SEAT } },
      { id: "c-2", type: "uncooked_ration", at: { kind: "player", id: SAMPLE_SEAT } },
      { id: "c-3", type: "uncooked_ration", at: { kind: "player", id: SAMPLE_SEAT } },
    ];
    const view = viewFor(state, SAMPLE_SEAT);
    const { container } = render(
      <InventoryPanel view={view} selected={{ kind: "player", id: SAMPLE_SEAT }} onAction={() => {}} onSelect={() => {}} />,
    );
    const invSlots = container.querySelectorAll('[data-zone="inventory"] li.item-slot');
    expect(invSlots).toHaveLength(3);
    expect(container.querySelectorAll('[data-zone="inventory"] .item-count')).toHaveLength(0);
  });
});

describe("InventoryPanel deselecting (#582)", () => {
  const carrying = () => {
    const state = sampleState({ role: "human" });
    state.items = [{ id: "c-1", type: "uncooked_ration", at: { kind: "player", id: SAMPLE_SEAT } }];
    return viewFor(state, SAMPLE_SEAT);
  };

  it("selects a tile, and tapping the selected tile again deselects it", () => {
    const view = carrying();
    const onSelect = vi.fn();
    const { container, rerender } = render(<InventoryPanel view={view} selected={{ kind: "player", id: SAMPLE_SEAT }} onAction={() => {}} onSelect={onSelect} />);
    const tile = () => container.querySelector<HTMLButtonElement>('[data-zone="inventory"] .item-tile')!;
    fireEvent.click(tile());
    expect(onSelect).toHaveBeenLastCalledWith({ kind: "item", id: "c-1" });
    rerender(<InventoryPanel view={view} selected={{ kind: "item", id: "c-1" }} onAction={() => {}} onSelect={onSelect} />);
    fireEvent.click(tile());
    expect(onSelect).toHaveBeenLastCalledWith(null);
  });

  it("deselects on a tap on the panel's background, not on a tile", () => {
    const onSelect = vi.fn();
    const { container } = render(<InventoryPanel view={carrying()} selected={{ kind: "item", id: "c-1" }} onAction={() => {}} onSelect={onSelect} />);
    fireEvent.click(container.querySelector('[data-zone="room"]')!);
    expect(onSelect).toHaveBeenCalledExactlyOnceWith(null);
  });
});

describe("InventoryPanel taking from a stack again while a take is under way", () => {
  it("drags or shift-clicks the next ration, not the one already being taken", () => {
    const state = sampleState({ role: "human" });
    const you = state.players.find((p) => p.id === SAMPLE_SEAT)!;
    state.items = ["r-1", "r-2", "r-3"].map((id) => ({ id, type: "uncooked_ration", at: { kind: "room" as const, id: you.room } }));
    const base = viewFor(state, SAMPLE_SEAT);
    const take = (item: string) => ({ action: { type: "take" as const, item }, cost: { ap: 0, mp: 0 }, chance: 1, dirt: 0, injury: 0, tags: [], lacks: [] });
    const view = { ...base, actions: ["r-1", "r-2", "r-3"].map(take), you: { ...base.you, current: { ...take("r-1"), startedAt: 0, endsAt: 1 } as never, queue: [{ type: "take" as const, item: "r-2" }] } };
    const onAction = vi.fn();
    const { container } = render(<InventoryPanel view={view} selected={{ kind: "player", id: SAMPLE_SEAT }} onAction={onAction} onSelect={() => {}} />);
    fireEvent.click(container.querySelector('[data-zone="room"] button.item-tile')!, { shiftKey: true });
    expect(onAction).toHaveBeenCalledWith({ type: "take", item: "r-3" });
  });
});

describe("InventoryPanel's action bar on the selected item", () => {
  const option = (action: object, ap = 0, lacks: string[] = []) => ({ action, cost: { ap, mp: 0 }, chance: 1, dirt: 0, injury: 0, tags: [], lacks });
  const show = (type: string, where: "room" | "player", actions: object[]) => {
    const state = sampleState({ role: "human" });
    const you = state.players.find((p) => p.id === SAMPLE_SEAT)!;
    state.items = [{ id: "i-1", type, at: { kind: where, id: where === "room" ? you.room : SAMPLE_SEAT } } as never];
    const view = { ...viewFor(state, SAMPLE_SEAT), actions } as ReturnType<typeof viewFor>;
    const onAction = vi.fn();
    const onSelect = vi.fn();
    render(<InventoryPanel view={view} selected={{ kind: "item", id: "i-1" }} onAction={onAction} onSelect={onSelect} onClose={() => {}} />);
    return { onAction, onSelect };
  };
  const buttons = () => [...document.querySelectorAll<HTMLElement>(".item-actions button")];

  it("takes an item from the room on a double press, without deselecting it", () => {
    const { onAction, onSelect } = show("uncooked_ration", "room", [option({ type: "take", item: "i-1" })]);
    const take = screen.getByRole("button", { name: "Take" });
    fireEvent.click(take);
    expect(onAction).not.toHaveBeenCalled();
    fireEvent.click(take);
    expect(onAction).toHaveBeenCalledExactlyOnceWith({ type: "take", item: "i-1" });
    expect(onSelect).not.toHaveBeenCalled();
  });

  it("puts Drop first, then Consume as an icon, and leaves the longer actions to Inspect", () => {
    show("uncooked_ration", "player", [option({ type: "consume", item: "i-1" }), option({ type: "dismantle", item: "i-1" }), option({ type: "hide", item: "i-1" }), option({ type: "drop", item: "i-1" })]);
    expect(buttons().map((b) => b.dataset.action)).toEqual(["drop", "consume"]);
    expect(buttons()[1]!.querySelectorAll("img")).toHaveLength(1); // the apple, and nothing for its being secret
    expect(buttons()[1]!.querySelector(".sr-only")?.textContent).toBe("Consume");
  });

  it("shows Repair and Extinguish as icons on a broken extinguisher", () => {
    show("extinguisher", "player", [option({ type: "extinguish", item: "i-1" }, 1), option({ type: "repair", item: "i-1" }, 1), option({ type: "drop", item: "i-1" })]);
    expect(buttons().map((b) => b.dataset.action)).toEqual(["drop", "repair", "extinguish"]);
    expect(buttons()[1]!.querySelector("img")?.getAttribute("src")).toContain("engineer");
    expect(buttons()[2]!.querySelector("img")?.getAttribute("src")).toContain("fire");
  });

  it("draws one icon and no text on every button, whatever it costs, and says the rest to a screen reader", () => {
    const quick = ["repair", "extinguish", "consume", "read_book", "open_lunchbox", "cook", "water", "treat"];
    show("book", "player", ["drop", ...quick].map((type) => ({ ...option({ type, item: "i-1" }, 2), chance: 0.5 })));
    expect(buttons().map((b) => b.dataset.action)).toEqual(["drop", ...quick]);
    for (const button of buttons()) {
      expect(button.querySelectorAll("img, svg")).toHaveLength(1);
      const shown = [...button.childNodes].filter((n) => !(n instanceof Element && n.matches(".sr-only")));
      expect(shown.map((n) => n.textContent).join("")).toBe("");
    }
    expect(buttons()[4]!.textContent).toBe("Read, 2 AP (50%)");
  });

  it("heads a button's card with the name, cost and chance it leaves out", () => {
    show("book", "player", [{ ...option({ type: "repair", item: "i-1" }, 2), chance: 0.5 }]);
    fireEvent.click(buttons()[0]!);
    const head = document.querySelector(".action-card-head");
    expect(head?.textContent).toContain("Repair");
    expect(head?.textContent).toContain("2");
    expect(head?.textContent).toContain("(50%)");
  });

  it("shows Take disabled when your hands are full", () => {
    const { onAction } = show("uncooked_ration", "room", [option({ type: "take", item: "i-1" }, 0, ["space"])]);
    const take = buttons()[0]!;
    expect(take.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(take);
    fireEvent.click(take);
    expect(onAction).not.toHaveBeenCalled();
  });

  it("keeps the details out of the buttons' group on touch, so nothing is between the buttons and the tile", () => {
    const real = window.matchMedia;
    window.matchMedia = (query: string) => ({ ...real(query), matches: true });
    try {
      show("uncooked_ration", "room", [option({ type: "take", item: "i-1" })]);
      const details = document.querySelector(".item-details");
      expect(details?.textContent).toContain("Ration");
      expect(details?.closest(".item-actions")).toBeNull();
    } finally {
      window.matchMedia = real;
    }
  });
});
