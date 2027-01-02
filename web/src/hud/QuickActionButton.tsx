// A quick action: a floating button that is one icon and nothing else (owner, 2027-01-02). Its name, cost and chance are the
// heading of the card it opens. They stand against the selected item in the inventory (ItemActionBar) and over the selected
// thing in the room (SelectionButtons); every other action is on the Inspect panel.

import type { ReactElement } from "react";
import { useTranslation } from "react-i18next";
import type { Action, ActionOption, PlayerView } from "@mush2/shared";
import { ArtImg } from "../art/ArtImg.tsx";
import { FIRE_ICON, HUNGER_ICON, PLANT_ICONS, RATION_ICON, READ_ICON, SHIP_RESOURCE_ICONS, skillIcon, TAB_ICONS } from "../art/assets.ts";
import { useNames } from "../i18n/names.ts";
import { ActionButton, type CardPlace } from "./ActionButton.tsx";
import { ActionLabel } from "./ActionLabel.tsx";

export const QUICK_BUTTON_CLASS = "icon-regular quick-action";

/** An image's URL, or a drawn icon (`ArrowIcon`). */
type QuickIcon = string | ReactElement;

/** A button to draw: what it does and its one icon. */
export interface QuickAction {
  option: ActionOption;
  icon: QuickIcon;
}

/** The quick actions besides Take and Drop, in order. None opens a picker or a window first (InspectPanel handles those). */
const QUICK_ACTIONS: readonly { type: Action["type"]; icon: string }[] = [
  { type: "repair", icon: skillIcon("engineer") },
  { type: "report_equipment", icon: SHIP_RESOURCE_ICONS.alerts },
  { type: "report_door", icon: SHIP_RESOURCE_ICONS.doors },
  { type: "extinguish", icon: FIRE_ICON },
  { type: "consume", icon: HUNGER_ICON },
  { type: "read_book", icon: READ_ICON },
  { type: "open_lunchbox", icon: RATION_ICON },
  { type: "cook", icon: TAB_ICONS.food },
  { type: "water", icon: PLANT_ICONS.thirsty },
  { type: "treat", icon: PLANT_ICONS.sick },
];

/** The quick ones among the actions offered on one thing. */
export function quickActions(options: readonly ActionOption[]): QuickAction[] {
  return QUICK_ACTIONS.flatMap(({ type, icon }) => {
    const option = options.find((o) => o.action.type === type);
    return option ? [{ option, icon }] : [];
  });
}

/** The action's name, cost and chance in words, for a screen reader. */
function useSpokenName({ action, cost, chance }: ActionOption): string {
  const { t } = useTranslation();
  const names = useNames();
  const { paidBy } = cost;
  const ap = cost.ap > 0 ? `, ${cost.ap} ${t(($) => $.stat.ap)}` : "";
  const resource = paidBy ? t(($) => $.actions.paidBy, { resource: t(($) => $.resources[paidBy].name) }) : "";
  const odds = chance < 1 ? ` ${t(($) => $.actions.chance, { percent: Math.round(chance * 100) })}` : "";
  return `${names.action(action.type)}${ap}${resource}${odds}`;
}

export function QuickActionButton({
  view,
  quick: { option, icon },
  onAction,
  cardPlace,
}: {
  view: PlayerView;
  quick: QuickAction;
  onAction: (action: Action) => void;
  cardPlace?: CardPlace;
}) {
  const names = useNames();
  const spokenName = useSpokenName(option);
  return (
    <ActionButton
      className={QUICK_BUTTON_CLASS}
      view={view}
      option={option}
      onAction={onAction}
      cardPlace={cardPlace}
      cardHead={<ActionLabel text={names.action(option.action.type)} cost={option.cost} chance={option.chance} />}
    >
      {typeof icon === "string" ? <ArtImg src={icon} fit="center" /> : icon}
      <span className="sr-only">{spokenName}</span>
    </ActionButton>
  );
}
