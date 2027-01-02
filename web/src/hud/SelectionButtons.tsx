// The buttons over what is selected in the room (SceneOverlay places them): on phones the magnifying glass that opens the
// Inspect panel (always on screen on desktop), then the thing's quick actions, such as Repair and Report on a broken door.

import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { Action, PlayerView, Target } from "@mush2/shared";
import { TAB_ICONS } from "../art/assets.ts";
import { QuickActionButton, type QuickAction } from "./QuickActionButton.tsx";

export function SelectionButtons({
  view,
  target,
  quick,
  onAction,
  onInspect,
}: {
  view: PlayerView;
  target: Target;
  /** The target's quick actions (`quickActions`). */
  quick: readonly QuickAction[];
  onAction: (action: Action) => void;
  /** Phones only; without it there is no Inspect button. */
  onInspect?: (() => void) | undefined;
}) {
  const { t } = useTranslation();
  const [row, setRow] = useState<HTMLElement | null>(null);
  return (
    <div className="selection-buttons" ref={setRow}>
      {onInspect && (
        <button type="button" className="icon-regular" onClick={onInspect} aria-label={t(($) => $.nav.inspect)}>
          <img src={TAB_ICONS.inspect} alt="" />
        </button>
      )}
      {/* By target too: a button armed on one thing must not stay armed on the next. */}
      {quick.map((q) => (
        <QuickActionButton key={`${target.id} ${q.option.action.type}`} view={view} quick={q} onAction={onAction} cardPlace={{ anchor: row, side: "top" }} />
      ))}
    </div>
  );
}
