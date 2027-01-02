// The open text window (roomWindow.ts) in the room view's panel, like a terminal (TerminalOverlay): it stays under the map and the
// inventory, which have their tabs beside its own, so looking at either keeps what you wrote. Its ×, Escape and the phone's back
// button close it; a press elsewhere doesn't.

import type { ReactNode } from "react";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { MAX_JOKE_LENGTH, MAX_POST_IT_LENGTH, type Action, type AnnounceSource, type ItemId } from "@mush2/shared";
import { TAB_ICONS } from "../art/assets.ts";
import type { Submitted } from "../reliableSubmit.ts";
import { DocumentBody, documentHeading, PostItReport } from "./DocumentReader.tsx";
import { FreeTextForm } from "./FreeTextForm.tsx";
import { AnnouncementForm } from "./GeneralAnnouncement.tsx";
import { PanelTopRow } from "./panelTabs.tsx";
import { RenameItemForm } from "./RenameItemForm.tsx";
import { RoomOverlay } from "./RoomOverlay.tsx";
import type { RoomWindow } from "./roomWindow.ts";
import { TabOutline } from "./TabOutline.tsx";
import "./dialogs.css";
import "./terminal.css";

function windowHeading(window: RoomWindow, t: TFunction): string {
  switch (window.kind) {
    case "document":
      return documentHeading(window.document, t);
    case "joke":
      return t(($) => $.joke.title, { name: window.listenerName });
    case "postIt":
      return t(($) => $.postIt.title);
    case "announce":
      return t(($) => $.announcement.composeTitle);
    case "rename":
      return t(($) => $.rename.title, { item: window.itemName });
  }
}

/** The window's tab on the right of the room view's panels: the same page for every kind (owner, 2027-01-01). */
export const windowTab = (window: RoomWindow, t: TFunction) => ({ icon: TAB_ICONS.freeText, label: windowHeading(window, t) });

interface Props {
  window: RoomWindow;
  /** False while another panel is over it. */
  open: boolean;
  onClose: () => void;
  onAction: (action: Action) => Submitted;
  onRenameItem: (item: ItemId, name: string) => Submitted;
  onAnnounce: (text: string, source: AnnounceSource) => Submitted;
  /** An announcement is up, which a new one replaces. */
  hasAnnouncement: boolean;
}

export function RoomWindowOverlay({ window, open, onClose, ...handlers }: Props) {
  const { t } = useTranslation();
  const heading = windowHeading(window, t);
  const openChange = (next: boolean) => {
    if (!next) onClose();
  };
  const report = window.kind === "document" && window.document.kind === "post_it" && (
    <PostItReport text={window.document.text} item={window.item} />
  );
  return (
    <RoomOverlay
      name="room-terminal"
      label={heading}
      open={open}
      onOpenChange={openChange}
      keepMounted
      panel={(closePanel) => (
        <div className="tabbed-view notes-tabs-root">
          <PanelTopRow onClose={closePanel} switcher />
          <div className="cut-card terminal-card outlined-card">
            <div className="terminal-top">
              <header className="dialog-header terminal-header">
                <h2 className="modal-title">{heading}</h2>
                {report}
              </header>
            </div>
            <div className="terminal-body">
              <WindowBody window={window} onClose={onClose} {...handlers} />
            </div>
          </div>
          <TabOutline />
        </div>
      )}
      controls={() => null}
    />
  );
}

function WindowBody({ window, onClose, onAction, onRenameItem, onAnnounce, hasAnnouncement }: Omit<Props, "open">): ReactNode {
  const { t } = useTranslation();
  switch (window.kind) {
    case "document":
      return <DocumentBody document={window.document} />;
    case "joke":
      return (
        <FreeTextForm
          placeholder={t(($) => $.joke.placeholder)}
          hint={t(($) => $.joke.hint, { name: window.listenerName })}
          cancelLabel={t(($) => $.joke.cancel)}
          submitLabel={t(($) => $.joke.tell)}
          maxLength={MAX_JOKE_LENGTH}
          onSubmit={(text) => onAction({ ...window.offer, text })}
          onClose={onClose}
        />
      );
    case "postIt":
      // Blank is fine (owner, 2026-12-03).
      return (
        <FreeTextForm
          placeholder={t(($) => $.postIt.placeholder)}
          hint={t(($) => $.postIt.hint)}
          cancelLabel={t(($) => $.postIt.cancel)}
          submitLabel={t(($) => $.postIt.write)}
          maxLength={MAX_POST_IT_LENGTH}
          allowBlank
          onSubmit={(text) => onAction({ ...window.offer, text })}
          onClose={onClose}
        />
      );
    case "announce":
      return <AnnouncementForm replaces={hasAnnouncement} onPost={(text) => onAnnounce(text, window.source)} onClose={onClose} />;
    case "rename":
      return <RenameItemForm currentName={window.currentName} onRename={(name) => onRenameItem(window.item, name)} onClose={onClose} />;
  }
}
