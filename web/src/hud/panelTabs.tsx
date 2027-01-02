// The row over each of the room view's panels: the panel's own tabs on the left, then the ×. The inventory, the map and a terminal
// open in the room view (TerminalOverlay) also have tabs before the × that switch between the three, the terminal's only while you
// are at one. An open text window (RoomWindowOverlay) has its tab in the terminal's place. GameView owns which panel is open
// (useRoomFocus) and provides PanelTabsContext.

import { Tabs } from "@base-ui/react/tabs";
import { createContext, type ReactNode, type Ref, useContext } from "react";
import { useTranslation } from "react-i18next";
import { STATUS_ICONS, TAB_ICONS } from "../art/assets.ts";
import { CloseButton } from "./CloseButton.tsx";
import { IconTab } from "./IconButton.tsx";

/** The panels that share the tabs on the right, left to right. */
export type TabbedPanel = "window" | "terminal" | "map" | "inventory";

export interface PanelTabsState {
  /** The open one; null while none of them is. */
  shown: TabbedPanel | null;
  /** Which of them this view has. */
  available: Record<Exclude<TabbedPanel, "window">, boolean>;
  /** The open text window's tab, or null. */
  window: { icon: string; label: string } | null;
  open: (panel: TabbedPanel) => void;
}

export const PanelTabsContext = createContext<PanelTabsState | null>(null);

function PanelTabs({ shown, available, window, open }: PanelTabsState) {
  const { t } = useTranslation();
  const tabs: { panel: keyof typeof available; icon: string; label: string }[] = [
    // The Focused status's icon and name: what you are while at a terminal.
    { panel: "terminal", icon: STATUS_ICONS.focused!, label: t(($) => $.status.focused) },
    { panel: "map", icon: TAB_ICONS.roomLog, label: t(($) => $.minimap.title) },
    { panel: "inventory", icon: TAB_ICONS.inventory, label: t(($) => $.inventory.button) },
  ];
  return (
    <Tabs.Root className="panel-tabs" value={shown} onValueChange={(panel) => open(panel as TabbedPanel)}>
      <Tabs.List className="notes-tabs">
        {window && <IconTab value="window" src={window.icon} label={window.label} className="notes-tab" />}
        {tabs
          .filter((tab) => available[tab.panel])
          .map((tab) => (
            <IconTab key={tab.panel} value={tab.panel} src={tab.icon} label={tab.label} className="notes-tab" />
          ))}
      </Tabs.List>
    </Tabs.Root>
  );
}

interface RowProps {
  onClose: () => void;
  /** Shows the tabs that switch between the terminal, the map and the inventory. */
  switcher?: boolean;
  /** The box the left tabs scroll in. */
  tabsRef?: Ref<HTMLDivElement>;
  /** The panel's own tabs, which scroll sideways when they don't fit. */
  children?: ReactNode;
}

export function PanelTopRow({ onClose, switcher = false, tabsRef, children }: RowProps) {
  const panels = useContext(PanelTabsContext);
  return (
    <div className="notes-top-row">
      <div className="notes-tabs-row" ref={tabsRef}>
        {children}
      </div>
      {switcher && panels && <PanelTabs {...panels} />}
      <CloseButton onClose={onClose} />
    </div>
  );
}
