// Names, status badges, action bars and speech bubbles over the heads of the people (and hostiles) in this room. Always
// DOM over the Pixi canvas (chat text stays in the DOM), in a world of its own above the
// renderer's that moves with the same camera and walker offsets, so nothing in the scene can cover it.

import { useRef, type CSSProperties, type Ref } from "react";
import { useTranslation } from "react-i18next";
import { ActionBar } from "../scene/ActionBar.tsx";
import { characterGivenName, overheadStatuses } from "@mush2/shared";
import { StatusBadges } from "../scene/StatusBadges.tsx";
import { BUBBLE_MS, type Bubble } from "../scene/useSpeechBubbles.ts";
import { Markdown } from "../hud/Markdown.tsx";
import { useOverheadNames } from "../overheadNames.ts";
import { roleKey, useReplayHud } from "../hud/replayHud.tsx";
import { MUSH_ICON, TAB_ICONS } from "../art/assets.ts";
import type { FrameTarget, Occupant } from "./scene.ts";
import { useDomFrame } from "./useDomFrame.ts";

/** Where a person's or hostile's sprite is drawn (world pixels, as in the Scene); their badges sit over it. */
export interface Anchor {
  key: string;
  x: number;
  y: number;
  width: number;
  height: number;
  /** A hostile has no character (so no name) and no busy bar, and its id is the actor id (`HOSTILE_PREFIX`), so it never matches a speech bubble. */
  person: Pick<Occupant, "id" | "statuses" | "busy"> & { character?: Occupant["character"] };
}

/** What is selected: the Inspect button stands over it. `key` is its sprite's; a person's or hostile's is also their anchor's. */
export interface Inspected {
  key: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Over every other anchor, so a neighbour's badges never cover the button. */
const INSPECTED_Z = 10000;

/** The magnifying glass nearest the head; everything else over it stacks above (--inspect-height, iso.css). The same size at any zoom. */
function InspectButton({ onInspect }: { onInspect: () => void }) {
  const { t } = useTranslation();
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: only keeps presses on the button inside it from reaching the room, which would read them as a press on the floor.
    // biome-ignore lint/a11y/useKeyWithClickEvents: as above, nothing to do from the keyboard.
    <div className="overhead-inspect" onClick={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
      <button type="button" className="icon-regular" onClick={onInspect} aria-label={t(($) => $.nav.inspect)}>
        <img src={TAB_ICONS.inspect} alt="" />
      </button>
    </div>
  );
}

export function SceneOverlay({
  anchors,
  inspected,
  onInspect,
  zoom,
  width,
  height,
  bubbles,
  ref,
}: {
  anchors: readonly Anchor[];
  inspected: Inspected | null;
  /** Phones only; without it there is no Inspect button. */
  onInspect?: (() => void) | undefined;
  /** CSS pixels per room pixel. */
  zoom: number;
  width: number;
  height: number;
  bubbles: ReadonlyMap<string, Bubble[]>;
  ref?: Ref<FrameTarget>;
}) {
  const { t } = useTranslation();
  const showNames = useOverheadNames();
  // Only an all-seeing replay has this; null in a live game (#824). Humans get no icon (owner, 2026-12-25).
  const seats = useReplayHud()?.reveal?.seats;
  const world = useRef<HTMLDivElement>(null);
  useDomFrame(world, ref);
  // Anchors come in paint order, which changes as people walk. Moving a node restarts its CSS animations (a bar would
  // start over), so the DOM order is fixed, by key, and the paint order is a z-index.
  const placed = anchors.map((a, z) => ({ ...a, z })).sort((a, b) => (a.key < b.key ? -1 : 1));
  const inspectOver = onInspect ? inspected : null;
  const overSomeone = placed.some((a) => a.key === inspectOver?.key);
  return (
    <div ref={world} className="iso-world" style={{ width, height, "--overlay-zoom": zoom } as CSSProperties}>
      <div className="iso-layer iso-badges">
        {placed.map(({ key, x, y, z, width, height, person: o }) => {
          const seat = showNames && o.character ? seats?.[o.id] : undefined;
          const mush = seat !== undefined && roleKey(seat) !== "human";
          const inspecting = key === inspectOver?.key;
          return (
            <div key={key} className={`iso-badge-anchor${inspecting ? " inspecting" : ""}${showNames && o.character ? " named" : ""}${mush ? " with-role" : ""}${o.busy ? " busy" : ""}`} style={{ left: x, top: y, width, height, zIndex: inspecting ? INSPECTED_Z : z }} data-walker={o.id}>
              {inspecting && onInspect && <InspectButton onInspect={onInspect} />}
              {/* Hidden from screen readers: who is in the room, and their role in all-seeing, is already listed in the panels. */}
              {showNames && o.character && (
                <div className="overhead-name" aria-hidden="true">
                  {mush && <img className="overhead-role" src={MUSH_ICON} alt="" />}
                  {characterGivenName(o.character)}
                </div>
              )}
              {o.busy && (
                <ActionBar bar={o.busy.bar} label={o.busy.label ? t(($) => $.queue.underWay, { action: o.busy.label }) : t(($) => $.queue.busy)} />
              )}
              <StatusBadges statuses={o.statuses} />
              {bubbles.get(o.id) && (
                <div className={`speech-bubbles${overheadStatuses(o.statuses).length ? " raised" : ""}`}>
                  {bubbles.get(o.id)!.map((b) => (
                    <div key={b.id} className="speech-bubble" style={{ "--bubble-ms": `${BUBBLE_MS}ms` } as CSSProperties}>
                      <Markdown text={b.text} links={false} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
        {/* Equipment, a door, a body or a drone: nothing else stands over it. */}
        {inspectOver && onInspect && !overSomeone && (
          <div
            className="iso-badge-anchor inspecting"
            style={{ left: inspectOver.x, top: inspectOver.y, width: inspectOver.width, height: inspectOver.height, zIndex: INSPECTED_Z }}
          >
            <InspectButton onInspect={onInspect} />
          </div>
        )}
      </div>
    </div>
  );
}
