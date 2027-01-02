// Whether a secret or covert action would be seen, for the mark on its button. Read only from the player's own view, so it
// can't say more than they can already see in the room. The rule itself is `logSecret` and `logCovert` in log.ts.

import { actionVisibility } from "./actions.ts";
import { namedTarget } from "./actionTarget.ts";
import { CAMERA_EQUIPMENT } from "./equipment.ts";
import type { Action, PlayerView } from "./types.ts";

/** What would show it: your own Outcast status, a working camera in the room, or someone else in it. */
export type Exposure = "outcast" | "camera" | "crew";

/**
 * What would give `action` away if you did it now, or null when nothing would, or there is nothing to hide (a public or
 * private action). A covert action is seen on camera only; an Observant's chance to notice one isn't counted.
 */
export function exposureOf(view: PlayerView, action: Action): Exposure | null {
  const visibility = actionVisibility(action.type, view);
  if (visibility !== "secret" && visibility !== "covert") return null;
  if (view.statuses.includes("outcast")) return "outcast";
  const target = namedTarget(action);
  const aimedAtCamera = target?.kind === "equipment" && view.roomEquipment.some((e) => e.id === target.id && e.type === CAMERA_EQUIPMENT);
  const camera = view.roomEquipment.some((e) => e.type === CAMERA_EQUIPMENT && !e.broken);
  if (camera && !aimedAtCamera) return "camera";
  const crew = view.players.some((p) => p.alive && p.room === view.you.room);
  return visibility === "secret" && crew ? "crew" : null;
}
