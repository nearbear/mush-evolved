// Shared SVG deck plan (Mush/derived/ship-plan.json) with a tooltip on the pointed room, used by the corner Minimap and the
// Superkube's Travel tab. Presentational only.

import { Tooltip } from "@base-ui/react/tooltip";
import { useId, useMemo, useRef, useState, type PointerEvent } from "react";
import { useTranslation } from "react-i18next";
import planJson from "@mush2/assets/derived/ship-plan.json";
import { doorId, type DoorId, type InvalidMarker, type OtherPlayerView, type RoomId, type ShipPlan } from "@mush2/shared";
import { BROKEN_ICON, FIRE_ICON, MUSH_ICON, bustIcon } from "../art/assets.ts";
import { useNames } from "../i18n/names.ts";
import { URGENT_EQUIPMENT } from "../hud/alarmEquipment.ts";
import { GameTip } from "../hud/GameTip.tsx";
import { MapIcons, type IconRoom, type MapIcon } from "./MapIcons.tsx";
import { cellsPath, cutPlan, equipmentRuns, MINIMAP_CUT, runsPath, squareSpots, type MinimapBrokenEquipment, type SquareSpots } from "./plan.ts";
import "../hud/dialogs.css";

export const SHIP_PLAN = planJson as ShipPlan;
/** The minimap's plan, its largest rooms smaller. */
export const MINIMAP_PLAN = cutPlan(SHIP_PLAN, MINIMAP_CUT);

/** A plan with its SVG paths. */
function drawn(plan: ShipPlan) {
  const shapes = plan.rooms.map((r) => ({ id: r.id, runs: r.runs, d: runsPath(r.runs) }));
  return { plan, shapes, wallsPath: runsPath(plan.walls) };
}
const FULL = drawn(SHIP_PLAN);
const SMALL = drawn(MINIMAP_PLAN);
type Shape = (typeof FULL.shapes)[number];

/**
 * `squareSpots` for a room holding `count` people. The plan never changes, so each answer is computed once: the map
 * re-renders on every view, and scanning all 27 rooms each time was most of its cost.
 */
const squareCache = new Map<string, SquareSpots>();
function squaresFor(room: Shape, count: number): SquareSpots {
  const key = `${room.id}:${count}`;
  let found = squareCache.get(key);
  if (!found) {
    found = squareSpots(room.runs, count);
    squareCache.set(key, found);
  }
  return found;
}

export type MinimapPerson = Pick<OtherPlayerView, "id" | "isBot" | "character" | "room">;

/** One icon on the map. No `character`: unidentified. `invalid`: an iTrackie whose owner isn't there. */
interface Marker {
  character?: OtherPlayerView["character"] | undefined;
  invalid: boolean;
}

const isTouch = (e: PointerEvent) => e.pointerType === "touch";

/** Stands the plan on end, its front at the top: (x, y) goes to (height - y, x), as `standing` does for the icons over the full one. */
const standingTransform = (plan: ShipPlan) => `translate(${plan.height} 0) rotate(90)`;
const standing = (x: number, y: number) => ({ x: SHIP_PLAN.height - y, y: x });

export function ShipPlanSvg({
  here,
  youId,
  people,
  unidentified,
  invalidMarkers,
  reachable,
  burningRooms = [],
  brokenDoors = [],
  brokenEquipment = [],
  pointed,
  interactive,
  vertical = false,
  squares = false,
  onPoint,
  onSelectRoom,
  onDoubleClickRoom,
  onPointerUpSvg,
  onPointerUpRoom,
}: {
  here?: RoomId;
  /** Whose room's tooltip says "You are here"; nothing when the view has no self (an observer). */
  youId?: string | undefined;
  people: MinimapPerson[];
  unidentified: RoomId[];
  /** iTrackies you can see are away from their owner (#802): drawn with an X badge. */
  invalidMarkers: readonly InvalidMarker[];
  /** The minimap, too small for icons: people as plain squares on its own plan (MINIMAP_PLAN), no names, and no iTrackies away from their owner. */
  squares?: boolean;
  reachable?: Set<RoomId>;
  burningRooms?: readonly RoomId[];
  brokenDoors?: readonly DoorId[];
  brokenEquipment?: readonly MinimapBrokenEquipment[];
  pointed: RoomId | null;
  interactive: boolean;
  /** Stood on end, the ship's front at the top. */
  vertical?: boolean;
  onPoint: (room: RoomId | null) => void;
  onSelectRoom?: (room: RoomId) => void;
  /** A double click on a room (the minimap's dev teleport). */
  onDoubleClickRoom?: (room: RoomId) => void;
  onPointerUpSvg?: (e: PointerEvent<SVGSVGElement>) => void;
  onPointerUpRoom?: (room: RoomId, e: PointerEvent<SVGPathElement>) => void;
}) {
  const { t } = useTranslation();
  const names = useNames();
  const tipId = useId();
  const svgRef = useRef<SVGSVGElement>(null);
  // The pointed room's shape, which the tooltip is placed against (the ref moves with `pointed`).
  const [anchor, setAnchor] = useState<SVGPathElement | null>(null);
  const tipRoom = interactive && anchor ? pointed : null;

  const { plan, shapes, wallsPath } = squares ? SMALL : FULL;
  const across = vertical ? plan.height : plan.width;
  const down = vertical ? plan.width : plan.height;

  const personSquares = useMemo(() => {
    if (!squares) return [];
    const rooms = [...people.map((p) => p.room), ...unidentified];
    return SMALL.shapes.flatMap((room) => {
      const count = rooms.filter((r) => r === room.id).length;
      const { size, spots } = squaresFor(room, count);
      return spots.map((at, i) => ({ ...at, size, key: `${room.id}:${i}` }));
    });
  }, [squares, people, unidentified]);

  const iconRoom = (room: Shape): IconRoom => {
    const inside: Marker[] = [
      ...people
        .filter((p) => p.room === room.id)
        .sort((a, b) => a.id.localeCompare(b.id))
        .map((p) => ({ character: p.character, invalid: false })),
      ...unidentified.filter((r) => r === room.id).map(() => ({ invalid: false })),
      ...invalidMarkers.filter((m) => m.room === room.id).map((m) => ({ character: m.character, invalid: true })),
    ];
    const icons = inside.map(({ character, invalid }): MapIcon => {
      const who = character !== undefined ? names.character(character) : t(($) => $.minimap.unidentified);
      return {
        src: character !== undefined ? bustIcon(character) : MUSH_ICON,
        label: invalid ? t(($) => $.minimap.invalidMarker, { who }) : who,
        unidentified: character === undefined,
        invalid,
      };
    });
    return { id: room.id, runs: room.runs, near: room.id === here, icons };
  };
  const iconRooms = squares ? [] : shapes.map(iconRoom).filter((room) => room.icons.length > 0);

  return (
    <>
      {/* biome-ignore lint/a11y/noSvgWithoutTitle: the enclosing section is labelled and each interactive room is labelled. */}
      <svg
        ref={svgRef}
        viewBox={`0 0 ${across} ${down}`}
        style={{ aspectRatio: `${across} / ${down}` }}
        onPointerUp={onPointerUpSvg}
      >
        <g transform={vertical ? standingTransform(plan) : undefined}>
        <path className="minimap-walls" d={wallsPath} />
        {shapes.map((r) => {
          const burning = burningRooms.includes(r.id);
          const roomLabel = burning ? `${names.room(r.id)} (${t(($) => $.minimap.onFire)})` : names.room(r.id);
          return (
            // biome-ignore lint/a11y/noStaticElementInteractions: interactive, the shape is a role="button" Tab stop (spread below); collapsed, it is aria-hidden and pointer-only.
            <path
              key={r.id}
              ref={r.id === pointed ? setAnchor : undefined}
              className={[
                "minimap-room",
                r.id === here && "here",
                reachable?.has(r.id) && "reachable",
                r.id === pointed && "pointed",
                burning && "burning",
              ]
                .filter(Boolean)
                .join(" ")}
              d={r.d}
              {...(interactive
                ? { role: "button", "aria-label": roomLabel, "aria-describedby": r.id === tipRoom ? tipId : undefined, tabIndex: 0 }
                : { "aria-hidden": true })}
              onPointerEnter={(e) => !isTouch(e) && onPoint(r.id)}
              onPointerUp={onPointerUpRoom ? (e) => onPointerUpRoom(r.id, e) : undefined}
              onFocus={() => onPoint(r.id)}
              onClick={interactive && onSelectRoom ? () => onSelectRoom(r.id) : undefined}
              onDoubleClick={interactive && onDoubleClickRoom ? () => onDoubleClickRoom(r.id) : undefined}
              onKeyDown={
                interactive && onSelectRoom
                  ? (e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onSelectRoom(r.id);
                      }
                    }
                  : undefined
              }
            />
          );
        })}
        {plan.doors.map((d) => {
          const broken = brokenDoors.includes(doorId(d.rooms[0], d.rooms[1]));
          return (
            <path
              key={`${d.rooms.join()}:${d.cells[0]!.join()}`}
              className={`minimap-door${here && d.rooms.includes(here) ? " here" : ""}${broken ? " broken" : ""}`}
              d={cellsPath(d.cells)}
            />
          );
        })}
        {brokenEquipment.map((b) => {
          const runs = equipmentRuns(plan, b);
          if (runs.length === 0) return null;
          return (
            <path
              key={b.id}
              className={`minimap-broken-equipment${URGENT_EQUIPMENT.has(b.equipment) ? " alarm" : ""}`}
              d={runsPath(runs)}
            />
          );
        })}
        {personSquares.map(({ key, x, y, size }) => (
          <rect key={key} className="minimap-square" x={x} y={y} width={size} height={size} />
        ))}
        </g>
      </svg>
      {!squares && <MapIcons rooms={iconRooms} svgRef={svgRef} columns={across} rows={down} place={vertical ? standing : undefined} />}
      <Tooltip.Root
        open={tipRoom !== null}
        // `pointed` decides when it shows; Escape goes on to the room view, which closes the map (useRoomFocus).
        onOpenChange={(_, details) => {
          details.cancel();
          details.allowPropagation();
        }}
      >
        <Tooltip.Portal>
          <Tooltip.Positioner anchor={anchor} sideOffset={6} collisionPadding={8}>
            <Tooltip.Popup id={tipId} className="tooltip">
              {tipRoom && (
                <RoomTip
                  room={tipRoom}
                  here={here}
                  youId={youId}
                  people={people}
                  unidentified={unidentified}
                  invalidMarkers={invalidMarkers}
                  burningRooms={burningRooms}
                  brokenEquipment={brokenEquipment}
                />
              )}
            </Tooltip.Popup>
          </Tooltip.Positioner>
        </Tooltip.Portal>
      </Tooltip.Root>
    </>
  );
}

/** The pointed room's tooltip: its name, then one line each for a fire, every reported broken equipment and everyone you can place there. */
function RoomTip({
  room,
  here,
  youId,
  people,
  unidentified,
  invalidMarkers,
  burningRooms,
  brokenEquipment,
}: {
  room: RoomId;
  here: RoomId | undefined;
  /** Nothing when the view has no self (an observer): the room lists its occupants, never "You are here". */
  youId: string | undefined;
  people: MinimapPerson[];
  unidentified: RoomId[];
  invalidMarkers: readonly InvalidMarker[];
  burningRooms: readonly RoomId[];
  brokenEquipment: readonly MinimapBrokenEquipment[];
}) {
  const { t } = useTranslation();
  const names = useNames();
  const invalid = (who: string) => t(($) => $.minimap.invalidMarker, { who });
  const strangers = unidentified.filter((r) => r === room).length;
  const invalidHere = invalidMarkers.filter((m) => m.room === room);
  const invalidStrangers = invalidHere.filter((m) => m.character === undefined).length;
  const you = room === here ? people.find((p) => p.id === youId) : undefined;

  const who = [
    ...(you ? [{ key: "you", icon: bustIcon(you.character), text: t(($) => $.minimap.youAreHere) }] : []),
    ...people
      .filter((p) => p.room === room && p.id !== youId)
      .map((p) => ({ key: p.id, icon: bustIcon(p.character), text: names.characterGiven(p.character) })),
    ...(strangers ? [{ key: "strangers", icon: MUSH_ICON, text: t(($) => $.minimap.unidentifiedCount, { count: strangers }) }] : []),
    ...invalidHere.flatMap((m) =>
      m.character !== undefined ? [{ key: `invalid:${m.character}`, icon: bustIcon(m.character), text: invalid(names.characterGiven(m.character)) }] : [],
    ),
    ...(invalidStrangers
      ? [{ key: "invalid", icon: MUSH_ICON, text: invalid(t(($) => $.minimap.unidentifiedCount, { count: invalidStrangers })) }]
      : []),
  ];
  const lines: { key: string; icon?: string; text: string }[] = [
    ...(burningRooms.includes(room) ? [{ key: "fire", icon: FIRE_ICON, text: t(($) => $.minimap.onFire) }] : []),
    ...brokenEquipment
      .filter((b) => b.room === room)
      .map((b) => ({ key: b.id, icon: BROKEN_ICON, text: t(($) => $.roomList.brokenEquipment, { equipment: names.equipment(b.equipment) }) })),
    ...(who.length > 0 ? who : [{ key: "nobody", text: t(($) => $.minimap.nobodyHere) }]),
  ];

  return (
    <GameTip
      head={names.room(room)}
      state={
        <ul className="minimap-tip-lines">
          {lines.map((line) => (
            <li key={line.key}>
              {line.icon !== undefined && <img src={line.icon} alt="" />}
              {line.text}
            </li>
          ))}
        </ul>
      }
    />
  );
}
