// What a text window in the room view shows (RoomWindowOverlay.tsx): a printed document, or a form whose text you write. Its button is
// in the Inspect panel, and GameView holds the open one. So it outlives the selection it was opened from: the rest of
// the screen stays usable beside it, and selecting something else must not lose a half-written joke.

import { createContext, useContext } from "react";
import type { Action, AnnounceSource, DocumentState, ItemId } from "@mush2/shared";

export type TellJoke = Extract<Action, { type: "tell_joke" }>;
export type WritePostIt = Extract<Action, { type: "write_post_it" }>;

export type RoomWindow =
  | { kind: "document"; document: DocumentState; item: ItemId }
  | { kind: "joke"; offer: TellJoke; listenerName: string }
  | { kind: "postIt"; offer: WritePostIt }
  | { kind: "announce"; source: AnnounceSource }
  | { kind: "rename"; item: ItemId; itemName: string; currentName: string | undefined };

/** Opens a window in the room view, in place of the one that is open. Given by GameView. */
export const OpenRoomWindow = createContext<(window: RoomWindow) => void>(() => {});

export const useOpenRoomWindow = () => useContext(OpenRoomWindow);
