// The selected item's quick actions (QuickActionButton), a row of buttons in a popover against its tile (InventoryPanel), centred
// over or under it on phones: Take or Drop as an arrow pointing at the other zone, then the rest. Everything else
// stays on the Inspect panel. The buttons float, with no panel behind them, and leave out that an action is secret (the
// Inspect panel says it). Where there is no hover, what the tile's tooltip says is past the buttons, in a tooltip of its own.

import { Popover } from "@base-ui/react/popover";
import { Tooltip } from "@base-ui/react/tooltip";
import { type ReactNode, useState } from "react";
import type { Action, ActionOption, ItemView, PlayerView } from "@mush2/shared";
import { READ_ICON } from "../art/assets.ts";
import { useNames } from "../i18n/names.ts";
import { useMobile } from "../useMobile.ts";
import { DocumentReader } from "./DocumentReader.tsx";
import { ArrowIcon } from "./IconButton.tsx";
import { QUICK_BUTTON_CLASS, type QuickAction, QuickActionButton, quickActions } from "./QuickActionButton.tsx";
import { optionsOn } from "./targets.ts";

/** Which way the other zone is: your items are under the room's on phones, and on their right on desktop. */
function arrowTo(type: "take" | "drop", mobile: boolean): "up" | "down" | "left" | "right" {
  if (mobile) return type === "take" ? "down" : "up";
  return type === "take" ? "right" : "left";
}

/**
 * Where the buttons go: toward the other zone on phones, where yours is the bottom row. On desktop yours is a column, where buttons
 * under a tile would cover the next one.
 */
function barSide(carried: boolean, mobile: boolean): Side {
  if (!carried) return "bottom";
  return mobile ? "top" : "left";
}

/** Take or Drop, then the item's other quick actions. */
function barActions(options: ActionOption[], mobile: boolean): QuickAction[] {
  const arrows = options.flatMap((option): QuickAction[] => {
    const { type } = option.action;
    return type === "take" || type === "drop" ? [{ option, icon: <ArrowIcon direction={arrowTo(type, mobile)} /> }] : [];
  });
  return [...arrows, ...quickActions(options)];
}

type Side = "top" | "bottom" | "left";

/** The selection decides whether these show, and Escape is the room view's (useRoomFocus). */
const ignoreDismiss = (_open: boolean, event: { cancel: () => void; allowPropagation: () => void }) => {
  event.cancel();
  event.allowPropagation();
};

/** What the tile's tooltip says, past the buttons, so they stay between it and the tile. */
function ItemDetails({ anchor, side, children }: { anchor: HTMLElement; side: Side; children: ReactNode }) {
  return (
    <Tooltip.Root open onOpenChange={ignoreDismiss}>
      <Tooltip.Portal container={document.body}>
        <Tooltip.Positioner anchor={anchor} side={side} sideOffset={4} collisionPadding={8}>
          <Tooltip.Popup className="tooltip item-details">{children}</Tooltip.Popup>
        </Tooltip.Positioner>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

export function ItemActionBar({
  view,
  item,
  anchor,
  details,
  onAction,
}: {
  view: PlayerView;
  item: ItemView;
  /** The selected tile. */
  anchor: HTMLElement;
  /** Shown past the buttons: what the tile's tooltip says, where nothing can hover. */
  details?: ReactNode;
  onAction: (action: Action) => void;
}) {
  const names = useNames();
  const mobile = useMobile();
  const [bar, setBar] = useState<HTMLElement | null>(null);
  const buttons = barActions(optionsOn(view, { kind: "item", id: item.id }), mobile);
  const carried = view.inventory.some((i) => i.id === item.id);
  const side = barSide(carried, mobile);
  const hasButtons = buttons.length > 0 || item.document !== undefined;
  if (!hasButtons) return details === undefined ? null : <ItemDetails anchor={anchor} side={side}>{details}</ItemDetails>;
  // Inside the panel, so the buttons stay within its edges, keyboard focus stays in it, and Escape closes it (useRoomFocus).
  const container = anchor.closest<HTMLElement>(".room-overlay-panel") ?? undefined;
  return (
    <Popover.Root open onOpenChange={ignoreDismiss}>
      <Popover.Portal container={container}>
        <Popover.Positioner className="item-actions-positioner" anchor={anchor} side={side} sideOffset={4} collisionPadding={8}>
          <Popover.Popup
            ref={setBar}
            className="item-actions"
            role="group"
            aria-label={names.itemOf(item)}
            initialFocus={false}
            finalFocus={false}
            render={(props, state) => {
              // The side the buttons ended up on, which differs from `side` when they didn't fit there.
              const past = state.side === "top" ? "top" : "bottom";
              return (
                <>
                  <div {...props}>
                    {buttons.map((quick) => (
                      <QuickActionButton
                        key={JSON.stringify(quick.option.action)}
                        view={view}
                        quick={quick}
                        onAction={onAction}
                        cardPlace={mobile ? { anchor: bar, side: past } : undefined}
                      />
                    ))}
                    {item.document && <DocumentReader document={item.document} item={item} className={QUICK_BUTTON_CLASS} icon={READ_ICON} />}
                  </div>
                  {details !== undefined && bar && (
                    <ItemDetails anchor={bar} side={past}>
                      {details}
                    </ItemDetails>
                  )}
                </>
              );
            }}
          />
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
