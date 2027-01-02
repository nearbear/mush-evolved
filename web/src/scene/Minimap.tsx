// The whole ship as a small deck plan. Your room is drawn in color; every other room is fogged to a grey silhouette,
// with the iTrackies in it as faded markers (their owners may be elsewhere, #802). Doors
// are marked in the walls. On the full map each person is a small character bust. Without ACTOPI you
// only know who is in your own room; everyone else is a mush.png icon. A marker you can see is wrong has an X badge. The minimap shows
// each person as a plain square instead, and no wrong markers.
//
// `Minimap` is the one in the corner of the room view, under your room's name. Pressing it anywhere opens `MapOverlay`, the whole plan
// in a panel like the trackers'. There, hovering, tapping or
// focusing a room shows a tooltip on it (its name, fire, broken equipment, the people in it). In development, with the
// infiniteMp cheat on, a double click on a room teleports you there through the Superkube's teleport option. Presentational
// only: whether the panel is open is the room view's focus (useRoomFocus), and arriving in a room keeps it open. In a
// replay, a double press on a room (two clicks or taps) switches the room camera to it.

import { memo, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { useTranslation } from "react-i18next";
import type { DoorId, InvalidMarker, RoomId } from "@mush2/shared";
import { SHIP_PLAN, ShipPlanSvg, type MinimapPerson } from "./ShipPlanMap.tsx";
import type { MinimapBrokenEquipment } from "./plan.ts";
import { TAB_ICONS } from "../art/assets.ts";
import { DOUBLE_PRESS_MS } from "../hud/DoublePress.tsx";
import { OverlayCard } from "../hud/OverlayCard.tsx";
import { RoomOverlay } from "../hud/RoomOverlay.tsx";
import { sameArrayShallow, sameInvalidMarkers, sameMinimapPeople, sameSet } from "../hud/viewCompare.ts";

/** What both maps draw. */
export interface MapData {
  /** The room you are in. */
  here: RoomId;
  /** Your id, or nothing when the view has no self (an observer). */
  youId?: string | undefined;
  /** Everyone you can place, including you when there is a you. */
  people: MinimapPerson[];
  /** Rooms of people you can't identify (ACTOPI off), one entry each. */
  unidentified: RoomId[];
  /** iTrackies you can see are away from their owner (#802). */
  invalidMarkers: readonly InvalidMarker[];
  reachable: Set<RoomId>;
  /** Rooms on fire revealed ship-wide by Fire Detectors or player reports. */
  burningRooms?: readonly RoomId[];
  /** Broken doors revealed ship-wide by Defective piston sensors. */
  brokenDoors?: readonly DoorId[];
  /** Reported broken equipment (by players, the Anomaly detector, or the public Gravity Simulator). */
  brokenEquipment?: readonly MinimapBrokenEquipment[];
  /** Stood on end: a phone's maps. */
  vertical?: boolean;
}

const sameMapData = (a: MapData, b: MapData) =>
  a.here === b.here &&
  a.youId === b.youId &&
  a.vertical === b.vertical &&
  a.brokenEquipment === b.brokenEquipment &&
  sameMinimapPeople(a.people, b.people) &&
  sameArrayShallow(a.unidentified, b.unidentified) &&
  sameInvalidMarkers(a.invalidMarkers, b.invalidMarkers) &&
  sameSet(a.reachable, b.reachable) &&
  sameArrayShallow(a.burningRooms ?? [], b.burningRooms ?? []) &&
  sameArrayShallow(a.brokenDoors ?? [], b.brokenDoors ?? []);

const nothing = () => {};
/** For minimap.css, which sets a cell's size. */
const PLAN_SIZE = { "--cols": SHIP_PLAN.width } as CSSProperties;

/** The whole plan; a button that opens it larger. */
export const Minimap = memo(function Minimap({ open, onOpenChange, ...map }: MapData & { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { t } = useTranslation();
  return (
    <button type="button" className="minimap" aria-label={t(($) => $.minimap.title)} aria-expanded={open} onClick={() => onOpenChange(!open)}>
      <span className="minimap-plan" style={PLAN_SIZE}>
        <ShipPlanSvg {...map} squares pointed={null} interactive={false} onPoint={nothing} />
      </span>
    </button>
  );
}, (a, b) => a.open === b.open && a.onOpenChange === b.onOpenChange && sameMapData(a, b));

interface MapActions {
  /** Development only, with the infiniteMp cheat: a double click on a room teleports you there (the Superkube's teleport). */
  onTeleport?: ((room: RoomId) => void) | undefined;
  /** A replay: a double press on a room (two clicks, taps or Enter presses) watches it with the room camera. */
  onWatchRoom?: ((room: RoomId) => void) | undefined;
}

/** The whole plan, as large as the panel allows. */
function MapPanel({ onTeleport, onWatchRoom, ...map }: MapData & MapActions) {
  const { here } = map;
  const [pointed, setPointed] = useState<RoomId | null>(null);

  // Arriving somewhere new keeps the map open but forgets the room you pointed at (the derived-state pattern).
  const [lastHere, setLastHere] = useState(here);
  if (lastHere !== here) {
    setLastHere(here);
    setPointed(null);
  }

  // Counted from clicks, not the dblclick event, so two taps work too (as the action buttons count them).
  const lastPress = useRef<{ room: RoomId; at: number } | null>(null);
  const pressRoom = (room: RoomId) => {
    const last = lastPress.current;
    const now = performance.now();
    if (last && last.room === room && now - last.at < DOUBLE_PRESS_MS) {
      lastPress.current = null;
      if (room !== here) onWatchRoom?.(room);
      return;
    }
    lastPress.current = { room, at: now };
  };

  // Only real pointers hover; touch taps instead.
  const touch = (e: PointerEvent) => e.pointerType === "touch";

  return (
    <div className="map-field" onPointerLeave={(e) => !touch(e) && setPointed(null)}>
      <ShipPlanSvg
        {...map}
        pointed={pointed}
        interactive
        onPoint={setPointed}
        onDoubleClickRoom={onTeleport ? (room) => room !== here && onTeleport(room) : undefined}
        onSelectRoom={onWatchRoom ? pressRoom : undefined}
        onPointerUpRoom={(room, e) => touch(e) && setPointed(room)}
      />
    </div>
  );
}

/** The whole ship's map in a panel over the room view. Its button is the `Minimap` itself. */
export const MapOverlay = memo(function MapOverlay({ open, onOpenChange, ...map }: MapData & MapActions & { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { t } = useTranslation();
  const label = t(($) => $.minimap.title);
  return (
    <RoomOverlay
      name="map"
      label={label}
      open={open}
      onOpenChange={onOpenChange}
      panel={(closePanel) => (
        <OverlayCard icon={TAB_ICONS.roomLog} label={label} onClose={closePanel}>
          <MapPanel {...map} />
        </OverlayCard>
      )}
      controls={() => null}
    />
  );
}, (a, b) => {
  if (a.open !== b.open || a.onOpenChange !== b.onOpenChange) return false;
  if (!a.open) return true;
  return a.onTeleport === b.onTeleport && a.onWatchRoom === b.onWatchRoom && sameMapData(a, b);
});
