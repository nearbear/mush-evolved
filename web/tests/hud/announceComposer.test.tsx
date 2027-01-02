// @vitest-environment jsdom
//
// The general announcement composer waits for the server's ack (#589): a refusal keeps the text with why, and only
// the ack shows "posted".

import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  Element.prototype.getAnimations = () => [];
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

import { loadGameLocale } from "../../src/i18n/index.ts";
await loadGameLocale();
import { AnnouncementForm } from "../../src/hud/GeneralAnnouncement.tsx";
import type { SubmitOutcome } from "../../src/reliableSubmit.ts";

afterEach(cleanup);

describe("announcement composer (#589)", () => {
  it("keeps the text on a refusal and shows posted only on the ack", async () => {
    const user = userEvent.setup();
    let answer!: (outcome: SubmitOutcome) => void;
    const onAnnounce = vi.fn(() => new Promise<SubmitOutcome>((resolve) => (answer = resolve)));
    const onClose = vi.fn();
    render(<AnnouncementForm replaces={false} onPost={onAnnounce} onClose={onClose} />);
    await user.type(screen.getByLabelText("Your announcement"), "Meeting at the bridge");
    const post = screen.getByRole("button", { name: "Post" });
    await user.click(post);
    expect(onAnnounce).toHaveBeenCalledWith("Meeting at the bridge");
    expect((post as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByRole("status")).toBeNull();
    await act(async () => answer({ ok: false, failure: { lost: "offline" } }));
    expect((screen.getByLabelText("Your announcement") as HTMLTextAreaElement).value).toBe("Meeting at the bridge");
    expect(screen.getByRole("alert").textContent).toBe("Not sent. The connection dropped.");
    await user.click(post);
    await act(async () => answer({ ok: true }));
    expect(screen.getByRole("status").textContent).toBe("Your announcement went out to the whole ship.");
    expect(onClose).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "OK" }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("shows posted at once where nothing waits for an ack", async () => {
    const user = userEvent.setup();
    render(<AnnouncementForm replaces={false} onPost={() => undefined} onClose={() => {}} />);
    await user.type(screen.getByLabelText("Your announcement"), "Hello");
    await user.click(screen.getByRole("button", { name: "Post" }));
    expect(screen.getByRole("status")).toBeTruthy();
  });
});
