// @vitest-environment jsdom
//
// The Announcements tab and Megaphone announce button (#581):
// - Second from the left after Room log (Room log stays default); first and default for the dead.
// - Read-only: no composer and no Announce button in the tab.
// - `announceSourceOf` matches iTrackie for Comms Officer access and Megaphone for a carried Megaphone (no iTrackie needed).

import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ANNOUNCEMENTS_CHANNEL, ITRACKIE_ITEM, MEGAPHONE_ITEM, neronAnnounce, postAnnouncement } from "@mush2/shared";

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
import { ITrackie } from "../../src/hud/ITrackie.tsx";
import { announceSourceOf } from "../../src/hud/GeneralAnnouncement.tsx";
import { giveItems, giveTitle, kill, sampleState, sampleView } from "../../src/designKit/sampleView.ts";

afterEach(cleanup);

describe("Announcements tab (#581)", () => {
  it("sits second from the left after Room log (Room log default), and is read-only", async () => {
    const start = giveTitle(sampleState(), "comms_officer");
    const r = postAnnouncement(start, "p0", "All hands on deck", "itrackie");
    if (!r.ok) throw new Error(r.error);
    const view = sampleView(r.state);

    render(<ITrackie view={view} roomLogRequest={0} onChat={vi.fn()} onCreateThread={vi.fn()} onToggle={() => {}} quiet />);

    const tabs = screen.getAllByRole("tab").map((el) => el.getAttribute("aria-label"));
    expect(tabs.slice(0, 3)).toEqual(["Room log", "Announcements", "Global chat"]);
    expect(screen.getByRole("tab", { name: "Room log" }).getAttribute("aria-selected")).toBe("true");

    await userEvent.click(screen.getByRole("tab", { name: "Announcements" }));
    const panel = screen.getByRole("tabpanel", { name: "Announcements" });
    expect(within(panel).getByText("All hands on deck")).toBeTruthy();
    expect(within(panel).queryByRole("textbox")).toBeNull();
    expect(within(panel).queryByRole("button", { name: /announce/i })).toBeNull();
  });

  it("starts a thread from an announcement, NERON's included, named from its line", async () => {
    const user = userEvent.setup();
    const start = giveTitle(sampleState(), "comms_officer");
    neronAnnounce(start, "hunterWave");
    const r = postAnnouncement(start, "p0", "All hands on deck", "itrackie");
    if (!r.ok) throw new Error(r.error);
    const view = sampleView(r.state);
    const onCreateThread = vi.fn(() => new Promise<never>(() => {}));

    render(<ITrackie view={view} roomLogRequest={0} onChat={vi.fn()} onCreateThread={onCreateThread} onToggle={() => {}} quiet />);
    await user.click(screen.getByRole("tab", { name: "Announcements" }));
    const panel = screen.getByRole("tabpanel", { name: "Announcements" });
    const menus = () => [...panel.querySelectorAll<HTMLElement>("button.message-menu-button")];
    // NERON's line and the player's announcement each have a menu.
    expect(menus()).toHaveLength(view.chat.filter((m) => m.channel === ANNOUNCEMENTS_CHANNEL).length);
    const neronMenu = () => menus()[0]!;
    // Hovering swaps the plain stand-in for the real menu trigger (lazyPopup.ts).
    await user.hover(neronMenu());
    await user.click(neronMenu());
    await user.click(await screen.findByRole("menuitem", { name: "Start a thread" }));

    const name = screen.getByRole("textbox", { name: "Thread name" }) as HTMLInputElement;
    expect(name.value).not.toBe("");
    await user.click(screen.getByRole("button", { name: "Create thread" }));
    const neronSeq = view.chat.find((m) => m.channel === ANNOUNCEMENTS_CHANNEL && m.system)!.seq;
    expect(onCreateThread).toHaveBeenCalledWith(name.value, { channel: ANNOUNCEMENTS_CHANNEL, seq: neronSeq }, "");
  });

  it("sits second after Room log for the dead too (#605)", () => {
    const view = sampleView(kill(sampleState()));
    render(<ITrackie view={view} roomLogRequest={0} onChat={vi.fn()} onCreateThread={vi.fn()} onToggle={() => {}} quiet />);

    const tabs = screen.getAllByRole("tab").map((el) => el.getAttribute("aria-label"));
    expect(tabs.slice(0, 2)).toEqual(["Room log", "Announcements"]);
    expect(screen.getByRole("tab", { name: "Room log" }).getAttribute("aria-selected")).toBe("true");
  });
});

describe("announceSourceOf (#581)", () => {
  it("offers iTrackie for Comms Officer, Megaphone for a carried Megaphone (even without an iTrackie), and both when carrying both", () => {
    // Comms Officer carrying both iTrackie and Megaphone.
    const both = sampleView(giveItems(giveTitle(sampleState(), "comms_officer"), [MEGAPHONE_ITEM]));
    const trackie = both.inventory.find((i) => i.type === ITRACKIE_ITEM)!;
    const mega = both.inventory.find((i) => i.type === MEGAPHONE_ITEM)!;
    expect(announceSourceOf(both, trackie)).toBe("itrackie");
    expect(announceSourceOf(both, mega)).toBe("megaphone");

    // Mush carrying a Megaphone with no iTrackie.
    const state = giveItems(sampleState({ role: "mush" }), [MEGAPHONE_ITEM]);
    state.items = state.items.filter((i) => !(i.type === ITRACKIE_ITEM && i.at.kind === "player" && i.at.id === "p0"));
    const mushMega = sampleView(state);
    const carriedMega = mushMega.inventory.find((i) => i.type === MEGAPHONE_ITEM)!;
    expect(announceSourceOf(mushMega, carriedMega)).toBe("megaphone");

    // Floor Megaphone does not grant it.
    const floorMega = { ...carriedMega, id: "not-in-inventory" };
    expect(announceSourceOf(mushMega, floorMega)).toBeNull();
  });
});
