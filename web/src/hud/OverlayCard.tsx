// The look the room view's panels share (the inventory, the ship card, the map; the notes and trackers have the same with tabs of
// their own): a row of tabs and the panel's × (PanelTopRow) over a terminal-coloured card, a gold outline round both (TabOutline).

import { Tabs } from "@base-ui/react/tabs";
import { type ReactNode, useContext } from "react";
import { IconTab } from "./IconButton.tsx";
import { PanelTabsContext, PanelTopRow } from "./panelTabs.tsx";
import { TabOutline } from "./TabOutline.tsx";

const ONLY_TAB = "only";
const CARD = "cut-card outlined-card notes-card trackers-card";

interface Props {
  icon: string;
  label: string;
  onClose: () => void;
  /** This panel has a tab on the right (PanelTabs), so it needs none of its own on the left where those are shown. */
  tabOnRight?: boolean;
  children: ReactNode;
}

export function OverlayCard({ icon, label, onClose, tabOnRight = false, children }: Props) {
  const hasRightTabs = useContext(PanelTabsContext) !== null;
  const body = <div className="trackers-scroll">{children}</div>;
  if (tabOnRight && hasRightTabs) {
    return (
      <div className="tabbed-view notes-tabs-root">
        <PanelTopRow onClose={onClose} switcher />
        <div className={CARD}>{body}</div>
        <TabOutline />
      </div>
    );
  }
  return (
    <Tabs.Root className="tabbed-view notes-tabs-root" value={ONLY_TAB}>
      <PanelTopRow onClose={onClose}>
        <Tabs.List className="notes-tabs" aria-label={label}>
          <IconTab value={ONLY_TAB} src={icon} label={label} className="notes-tab" />
        </Tabs.List>
      </PanelTopRow>
      <Tabs.Panel className={CARD} value={ONLY_TAB}>
        {body}
      </Tabs.Panel>
      <TabOutline />
    </Tabs.Root>
  );
}
