// A terminal in the room view's own panel (RoomOverlay) instead of a window over the whole screen, so the iTrackie, Inspect and your ID
// card stay usable beside it (owner, 2027-01-01). Every terminal but a turret, which takes over the room view (TurretCockpit).
// It is open exactly while the terminal is (useTerminalWindow): the inventory and map open over it from their tabs (panelTabs.tsx),
// and closing one of those comes back to it. It stays mounted under them, so an open conversation or a half-typed word is kept. Its ×, Escape and the phone's back button leave the terminal; a press
// elsewhere doesn't, so a stray one never costs you your place.

import { type ComponentProps, memo } from "react";
import { useNames } from "../i18n/names.ts";
import { BackStepsShown } from "./backButton.ts";
import { PanelTopRow } from "./panelTabs.tsx";
import { RoomOverlay } from "./RoomOverlay.tsx";
import { TabOutline } from "./TabOutline.tsx";
import { TerminalBody } from "./TerminalBody.tsx";
import { TerminalCard } from "./TerminalFrame.tsx";
import { TipCard } from "./TipCard.tsx";
import { terminalLogin } from "./terminalUsername.ts";
import { sameViewExceptSpots } from "./viewCompare.ts";

interface Props extends ComponentProps<typeof TerminalBody> {
  /** False while another panel is over it. */
  open: boolean;
  /** The room view is on screen: always on a desktop, its own tab on a phone. */
  onScreen: boolean;
  onClose: () => void;
}

export const TerminalOverlay = memo(function TerminalOverlay({ open, onScreen, onClose, ...body }: Props) {
  const { terminal, view } = body;
  const names = useNames();
  const name = names.equipment(terminal.type);
  const openChange = (next: boolean) => {
    if (!next) onClose();
  };
  return (
    <RoomOverlay
      name="room-terminal"
      label={name}
      open={open}
      onOpenChange={openChange}
      keepMounted
      panel={(closePanel) => (
        <BackStepsShown value={open && onScreen}>
          <div className="tabbed-view notes-tabs-root">
            <PanelTopRow onClose={closePanel} switcher />
            <TerminalCard name={name} type={terminal.type} login={terminalLogin(terminal.type, view, terminal.id)}>
              <TerminalBody {...body} />
            </TerminalCard>
            <TabOutline />
          </div>
          {view.you.alive && <TipCard view={view} terminal={terminal.type} />}
        </BackStepsShown>
      )}
      controls={() => null}
    />
  );
}, (a, b) => {
  const { view: aView, ...aRest } = a;
  const { view: bView, ...bRest } = b;
  const keys = Object.keys(bRest) as (keyof typeof bRest)[];
  if (!keys.every((key) => aRest[key] === bRest[key])) return false;
  return !a.open || sameViewExceptSpots(aView, bView);
});
