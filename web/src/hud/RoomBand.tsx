// The band across the top of the bottom panel, over your ID card and up to the minimap, in your faction's colour: your faction (opens your
// goals; your own seat's, so a Mush reads alpha or beta), then the ship's name and the name of the room on screen, with icons for what
// is going on in it. No faction for an observer or the dead, no room name in a cockpit.

import { memo } from "react";
import type { PlayerView } from "@mush2/shared";
import { useTranslation } from "react-i18next";
import { CAMERA_ICON, FIRE_ICON, skillIcon } from "../art/assets.ts";
import { useNames } from "../i18n/names.ts";
import { Hint } from "./IconButton.tsx";
import { FactionInfo, factionOf } from "./PlayerSummary.tsx";
import { sameViewExceptSpots } from "./viewCompare.ts";

interface Props {
  view: PlayerView;
  /** The view of the room on screen: another one than yours while you watch through a camera. */
  seen: PlayerView;
  /** Your faction shows: you are in the game and alive. */
  you: boolean;
  /** The room view shows a room, which the band names. */
  inRoom: boolean;
  /** Watching through a room camera. */
  onCamera: boolean;
  /** Leaving the room is free (a roommate waited long enough with Terrence's wheelchair). */
  freeMove: boolean;
  /** The id of the room's name, which labels the scene. */
  titleId: string;
}

export const RoomBand = memo(function RoomBand({ view, seen, you, inRoom, onCamera, freeMove, titleId }: Props) {
  const { t } = useTranslation();
  const names = useNames();
  if (!you && !inRoom) return null;
  const ceasefire = seen.roomCeasefire;
  const ship = view.shipName ?? t(($) => $.idCard.defaultShip);
  return (
    <div className={you ? `room-band ${view.you.role}` : "room-band"}>
      {you && (
        <FactionInfo view={view} className="id-band">
          {t(($) => $.faction[factionOf(view)].name)}
        </FactionInfo>
      )}
      <div className="room-title">
        <span className={inRoom ? "ship-name before-room" : "ship-name"}>{ship}</span>
        {inRoom && (
          <>
            <div className="room-icons" role="status">
              {onCamera && <RoomIcon src={CAMERA_ICON} label={t(($) => $.cameraWatch.through)} />}
              {seen.roomOnFire && <RoomIcon src={FIRE_ICON} label={t(($) => $.roomList.onFire)} />}
              {seen.roomTrapped && <RoomIcon src={skillIcon("trapper")} label={t(($) => $.roomList.trapped)} />}
              {seen.roomFairyRing && <RoomIcon src={skillIcon("mycellium_spirit")} label={t(($) => $.roomList.fairyRing)} />}
              {freeMove && <RoomIcon src={skillIcon("disabled")} label={t(($) => $.roomList.freeMove)} />}
              {ceasefire !== null && <RoomIcon src={skillIcon("diplomacy")} label={t(($) => $.roomList.ceasefire, { count: ceasefire })} />}
            </div>
            <h2 id={titleId}>{names.room(seen.you.room)}</h2>
          </>
        )}
      </div>
    </div>
  );
}, (a, b) =>
  a.you === b.you &&
  a.inRoom === b.inRoom &&
  a.onCamera === b.onCamera &&
  a.freeMove === b.freeMove &&
  a.titleId === b.titleId &&
  sameViewExceptSpots(a.view, b.view) &&
  sameViewExceptSpots(a.seen, b.seen));

function RoomIcon({ src, label }: { src: string; label: string }) {
  return (
    <Hint label={label}>
      <img src={src} alt={label} />
    </Hint>
  );
}
