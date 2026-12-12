import { describe, expect, it } from "vitest";
import { CHAT_PAGE, createThread, MAX_THREAD_NAME_LENGTH, neronAnnounce, readChannels, sendChat, THREAD_SOURCES, toggleCheckbox } from "../src/chat.ts";
import { DEFAULT_CONFIG } from "../src/config.ts";
import { ITRACKIE_ITEM } from "../src/itemIds.ts";
import { parseGameMessage } from "../src/protocol.ts";
import { addDisease } from "../src/diseases.ts";
import { applyInput } from "../src/replay.ts";
import { applyAction, createGame, viewFor, type ActionResult } from "../src/rules.ts";
import { normalizeThread, upgrade } from "../src/normalizeState.ts";
import { ANNOUNCEMENTS_CHANNEL, type ChannelId, type GameState, type MessageRef, type ThreadId } from "../src/types.ts";
import { clone, makeSeats, must, player } from "./support.ts";

const seats = makeSeats(4, "others");

/** Global message `seq`. */
const g = (seq: number): MessageRef => ({ channel: "global", seq });

const error = (r: ActionResult): string => {
  if (r.ok) throw new Error("expected a failure");
  return r.error;
};

/** p0 has posted in global chat, and p1 has started "Plans" from that message. */
function withThread(): { state: GameState; id: ThreadId; message: number } {
  let state = createGame(seats, DEFAULT_CONFIG, 42);
  state = must(sendChat(state, "p0", "global", "who has the wrench?"));
  const message = state.chat.at(-1)!.seq;
  state = must(createThread(state, "p1", "Plans", g(message)));
  return { state, id: state.threads[0]!.id, message };
}

describe("threads", () => {
  it("are started from a global message, and everyone with global chat reads and posts in them", () => {
    const { state: base, id, message } = withThread();
    expect(base.threads).toEqual([{ id, name: "Plans", from: g(message), createdBy: "p1", cycle: base.cycle }]);
    const state = must(sendChat(base, "p2", id, "I do"));
    for (const seat of seats) {
      const view = viewFor(state, seat.id);
      expect(view.threads).toEqual(state.threads);
      expect(view.chatChannels).toContain(id);
      expect(view.chat.find((m) => m.channel === id)?.text).toBe("I do");
    }
  });

  it("can be started on their own", () => {
    const state = must(createThread(createGame(seats, DEFAULT_CONFIG, 42), "p0", "  Repairs \n list "));
    expect(state.threads).toEqual([{ id: "th-1", name: "Repairs list", createdBy: "p0", cycle: state.cycle }]);
    expect(must(createThread(state, "p1", "Food")).threads.map((t) => t.id)).toEqual(["th-1", "th-2"]);
  });

  it("allow one thread per message, named by its global seq, which must exist", () => {
    const { state, message } = withThread();
    expect(error(createThread(state, "p2", "Again", g(message)))).toBe("thread_exists");
    // `message` is the latest global message: `message + 1` is not posted yet, whatever other channels hold.
    const botany = must(sendChat(state, "p0", "botany", "plant"));
    for (const seq of [message + 1, 999, -1, 0.5]) expect(error(createThread(botany, "p2", "Nowhere", g(seq)))).toBe("message_not_found");
  });

  it("can start from an Announcements message, one thread per message, counted apart from global's seqs", () => {
    let state = createGame(seats, DEFAULT_CONFIG, 42);
    neronAnnounce(state, "hullDamaged");
    state = must(sendChat(state, "p0", "global", "first global message"));
    const seq = state.chat.find((m) => m.channel === ANNOUNCEMENTS_CHANNEL)!.seq;
    expect(seq).toBe(0);
    const count = state.chatSeq[ANNOUNCEMENTS_CHANNEL]!;
    // Global seq 0 and Announcements seq 0 are different messages: each may have its own thread.
    const announcement = { channel: ANNOUNCEMENTS_CHANNEL, seq };
    state = must(createThread(state, "p1", "Hull", announcement));
    state = must(createThread(state, "p2", "Global", g(0)));
    expect(state.threads).toEqual([
      { id: "th-1", name: "Hull", from: announcement, createdBy: "p1", cycle: state.cycle },
      { id: "th-2", name: "Global", from: g(0), createdBy: "p2", cycle: state.cycle },
    ]);
    expect(error(createThread(state, "p3", "Again", announcement))).toBe("thread_exists");
    expect(error(createThread(state, "p3", "Nowhere", { channel: ANNOUNCEMENTS_CHANNEL, seq: count }))).toBe("message_not_found");
    for (const seat of seats) expect(viewFor(state, seat.id).threads).toEqual(state.threads);
  });

  it("start from an Announcements message through the wire and replay", () => {
    const base = createGame(seats, DEFAULT_CONFIG, 42);
    neronAnnounce(base, "hullDamaged");
    const msg = parseGameMessage(JSON.stringify({ type: "createThread", name: "Hull", from: { channel: ANNOUNCEMENTS_CHANNEL, seq: 0 } }));
    if (msg?.type !== "createThread") throw new Error("expected createThread");
    const state = must(applyInput(base, { ...msg, by: "p0" }));
    expect(state.threads[0]!.from).toEqual({ channel: ANNOUNCEMENTS_CHANNEL, seq: 0 });
  });

  it("refuse a channel that isn't a thread source, whatever it holds", () => {
    let state = createGame(seats, DEFAULT_CONFIG, 42);
    state = must(sendChat(state, "p0", "botany", "plant"));
    for (const channel of ["botany", "mush", "th-1"] as ChannelId[]) expect(error(createThread(state, "p1", "Nope", { channel, seq: 0 }))).toBe("thread_source_invalid");
  });

  // Every global reader sees every thread and what it starts from, so a source channel global readers can't all read
  // would leak. This fails the moment someone lists such a channel.
  it("start only from channels everyone who reads global chat can read: living, Mush, dead", () => {
    const base = createGame(seats, DEFAULT_CONFIG, 42);
    const states: GameState[] = [base];
    const mush = clone(base);
    player(mush, "p1").role = "mush";
    states.push(mush);
    const dead = clone(base);
    player(dead, "p2").alive = false;
    states.push(dead);
    for (const state of states) {
      for (const p of state.players) {
        const reads = readChannels(state, p);
        if (!reads.includes("global")) continue;
        for (const channel of Object.keys(THREAD_SOURCES) as ChannelId[]) expect(reads, `${p.id} reads ${channel}`).toContain(channel);
      }
    }
  });

  it("read a stored thread from before the source channels: a bare `from` is a global seq", () => {
    const raw = { game: { threads: [{ id: "th-1", name: "Old", from: 3, createdBy: "p0", cycle: 1 }, { id: "th-2", name: "Free", createdBy: "p0", cycle: 1 }] }, overrides: {} };
    upgrade(raw, 125);
    const threads = (raw.game.threads as never[]).map(normalizeThread);
    expect(threads.map((t) => t.from)).toEqual([g(3), undefined]);
  });

  it("replay a recorded createThread from before the source channels, whose `from` is a bare global seq", () => {
    let state = createGame(seats, DEFAULT_CONFIG, 42);
    state = must(sendChat(state, "p0", "global", "hi"));
    const legacy = { type: "createThread", name: "Old", from: 0, by: "p1" } as unknown as Parameters<typeof applyInput>[1];
    expect(must(applyInput(state, legacy)).threads[0]!.from).toEqual(g(0));
  });

  it("can start from a global message whose page has left the state", () => {
    let state = createGame(seats, DEFAULT_CONFIG, 42);
    for (let i = 0; i < 2 * CHAT_PAGE + 1; i++) state = must(sendChat(state, "p0", "global", `m${i}`));
    expect(state.chat.some((m) => m.channel === "global" && m.seq === 0)).toBe(false);
    state = must(createThread(state, "p1", "Old times", g(0)));
    expect(state.threads[0]!.from).toEqual(g(0));
    expect(error(createThread(state, "p2", "Again", g(0)))).toBe("thread_exists");
  });

  it("need a one-line name of at most the limit", () => {
    const state = createGame(seats, DEFAULT_CONFIG, 42);
    expect(error(createThread(state, "p0", "   "))).toBe("thread_name_invalid");
    expect(error(createThread(state, "p0", "x".repeat(MAX_THREAD_NAME_LENGTH + 1)))).toBe("thread_name_invalid");
    expect(createThread(state, "p0", "x".repeat(MAX_THREAD_NAME_LENGTH)).ok).toBe(true);
  });

  it("count a known emote in the name as one character (#526)", () => {
    const state = createGame(seats, DEFAULT_CONFIG, 42);
    const name = `${"x".repeat(MAX_THREAD_NAME_LENGTH - 1)}:frieda:`;
    expect(createThread(state, "p0", name).ok).toBe(true);
    expect(error(createThread(state, "p0", `${name}x`))).toBe("thread_name_invalid");
    // An unknown token is plain text and counts at its length.
    expect(error(createThread(state, "p0", `${"x".repeat(MAX_THREAD_NAME_LENGTH - 1)}:nope:`))).toBe("thread_name_invalid");
  });

  it("need an iTrackie, like global chat: without one you see no threads and can't start or post in one", () => {
    let { state, id } = withThread();
    state = must(sendChat(state, "p0", id, "secret-ish"));
    const mine = viewFor(state, "p2").inventory.find((i) => i.type === ITRACKIE_ITEM)!.id;
    state = must(applyAction(state, "p2", { type: "drop", item: mine }));
    const view = viewFor(state, "p2");
    expect(view.threads).toEqual([]);
    const json = JSON.stringify(view);
    expect(json).not.toContain("Plans");
    expect(json).not.toContain("secret-ish");
    expect(error(createThread(state, "p2", "Mine"))).toBe("thread_forbidden");
    expect(sendChat(state, "p2", id, "hi").ok).toBe(false);
  });

  it("can be read but not posted in or started by the dead", () => {
    const { state: base, id } = withThread();
    const state = must(sendChat(base, "p0", id, "still here"));
    const dead = clone(state);
    player(dead, "p3").alive = false;
    const view = viewFor(dead, "p3");
    expect(view.threads.map((t) => t.id)).toEqual([id]);
    expect(view.readChannels).toContain(id);
    expect(view.chatChannels).not.toContain(id);
    expect(view.chat.some((m) => m.text === "still here")).toBe(true);
    expect(sendChat(dead, "p3", id, "boo").ok).toBe(false);
    expect(error(createThread(dead, "p3", "Ghosts"))).toBe("thread_forbidden");
  });

  it("let authors tick checkboxes in their thread messages", () => {
    const { state: base, id } = withThread();
    const state = must(sendChat(base, "p0", id, "- [ ] fix the hull"));
    const message = state.chat.at(-1)!;
    expect(viewFor(must(toggleCheckbox(state, "p0", id, message.seq, 0)), "p1").chat.at(-1)!.text).toBe("- [x] fix the hull");
  });

  it("post a starter message with the thread, both or neither (#589)", () => {
    const base = createGame(seats, DEFAULT_CONFIG, 42);
    const state = must(createThread(base, "p0", "Plans", undefined, "  who has the wrench?  "));
    const id = state.threads[0]!.id;
    expect(state.chat.at(-1)).toMatchObject({ channel: id, seq: 0, from: "p0", text: "who has the wrench?" });
    expect(viewFor(state, "p1").chat.find((m) => m.channel === id)?.text).toBe("who has the wrench?");
    // A blank starter is no starter: an empty thread, as without one.
    expect(must(createThread(base, "p0", "Plans", undefined, "   ")).chat).toEqual(base.chat);
    // Whatever chat refuses in the starter refuses the thread too.
    const muted = clone(base);
    addDisease(muted, player(muted, "p0"), "punctured_lung_injury");
    expect(error(createThread(muted, "p0", "Plans", undefined, "hello"))).toBe("cant_speak");
    expect(createThread(muted, "p0", "Plans").ok).toBe(true);
    const toothless = clone(base);
    addDisease(toothless, player(toothless, "p0"), "missing_teeth_injury");
    expect(error(createThread(toothless, "p0", "Plans", undefined, "TFVSDL"))).toBe("empty_message");
    expect(error(createThread(base, "p0", "Plans", undefined, "x".repeat(10_000)))).toBe("message_too_long");
  });

  it("are replayed from the createThread input", () => {
    const state = createGame(seats, DEFAULT_CONFIG, 42);
    expect(must(applyInput(state, { type: "createThread", name: "Plans", by: "p0" })).threads).toHaveLength(1);
    const started = must(applyInput(state, { type: "createThread", name: "Plans", by: "p0", text: "hi" }));
    expect(started).toEqual(must(createThread(state, "p0", "Plans", undefined, "hi")));
    expect(started.chat.at(-1)).toMatchObject({ channel: started.threads[0]!.id, text: "hi" });
  });

  it("parse thread messages from clients", () => {
    const parse = (m: unknown) => parseGameMessage(JSON.stringify(m));
    expect(parse({ type: "createThread", name: "x" })).toEqual({ type: "createThread", name: "x" });
    // A bare number is a global seq, from a client older than the source channels.
    expect(parse({ type: "createThread", name: "x", from: 4 })).toEqual({ type: "createThread", name: "x", from: g(4) });
    // Any channel id parses: which ones a thread may start from is the rules' call.
    expect(parse({ type: "createThread", name: "x", from: { channel: "botany", seq: 2 } })).toEqual({ type: "createThread", name: "x", from: { channel: "botany", seq: 2 } });
    for (const from of [{ channel: "nowhere", seq: 1 }, { channel: "global" }, { channel: "global", seq: -1 }, { channel: "global", seq: 1.5 }, { seq: 1 }, null])
      expect(parse({ type: "createThread", name: "x", from })).toBeNull();
    expect(parse({ type: "createThread", name: "x", from: "4" })).toBeNull();
    expect(parse({ type: "createThread", name: "x", text: "hi", extra: 1 })).toEqual({ type: "createThread", name: "x", text: "hi" });
    expect(parse({ type: "createThread", name: "x", from: 4, text: "hi" })).toEqual({ type: "createThread", name: "x", from: g(4), text: "hi" });
    expect(parse({ type: "createThread", name: "x", text: 3 })).toBeNull();
    expect(parse({ type: "createThread", name: 3 })).toBeNull();
    expect(parse({ type: "chat", channel: "th-3", text: "hi" })).toEqual({ type: "chat", channel: "th-3", text: "hi" });
    for (const bad of ["th-", "th-x", "th-1; drop"]) expect(parse({ type: "chat", channel: bad, text: "hi" })).toBeNull();
  });
});
