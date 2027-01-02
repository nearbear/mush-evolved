// The look of a room view panel with one tab (the map; the notes and trackers have the same with tabs of their own): a tab and the
// panel's × over a terminal-coloured card, a gold outline round both (TabOutline).

import { Tabs } from "@base-ui/react/tabs";
import type { ReactNode } from "react";
import { CloseButton } from "./CloseButton.tsx";
import { IconTab } from "./IconButton.tsx";
import { TabOutline } from "./TabOutline.tsx";

const ONLY_TAB = "only";

interface Props {
  icon: string;
  label: string;
  onClose: () => void;
  children: ReactNode;
}

export function OverlayCard({ icon, label, onClose, children }: Props) {
  return (
    <Tabs.Root className="tabbed-view notes-tabs-root" value={ONLY_TAB}>
      <div className="notes-top-row">
        <div className="notes-tabs-row">
          <Tabs.List className="notes-tabs" aria-label={label}>
            <IconTab value={ONLY_TAB} src={icon} label={label} className="notes-tab" />
          </Tabs.List>
        </div>
        <CloseButton onClose={onClose} />
      </div>
      <Tabs.Panel className="cut-card outlined-card notes-card trackers-card" value={ONLY_TAB}>
        <div className="trackers-scroll">{children}</div>
      </Tabs.Panel>
      <TabOutline />
    </Tabs.Root>
  );
}
