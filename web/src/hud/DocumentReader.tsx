// A printed document (#394): its Read button and what its window in the room view shows (RoomWindowOverlay.tsx). The rows travel on the
// item in the view (`ItemView.document`), so reading is client-only, free and private. Finola's lost analysis lists characters, some
// marked negative (not Mush); THE List (#266) lists characters with at least one Mush among them, or says none are left. A post-it
// shows the text its writer gave (actions/write_post_it.ts).

import type { CharacterId, DocumentState, ItemId, ItemView } from "@mush2/shared";
import type { TFunction } from "i18next";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { bustIcon } from "../art/assets.ts";
import { useNames } from "../i18n/names.ts";
import { Hint } from "./IconButton.tsx";
import { ReportIconButton, useReportActions } from "./ReportDialog.tsx";
import { useOpenRoomWindow } from "./roomWindow.ts";

/** The Read button, in the Inspect panel's action list and the inventory's ItemActionBar (there as an `icon`), styled like the actions. Opening is single-click: it spends nothing. */
export function DocumentReader({ document, item, className, icon }: { document: DocumentState; item: Pick<ItemView, "id" | "type">; className?: string; icon?: string }) {
  const { t } = useTranslation();
  const openWindow = useOpenRoomWindow();
  const label = t(($) => $.document.read);
  const open = () => openWindow({ kind: "document", document, item: item.id });
  if (icon === undefined) {
    return (
      <button type="button" className={className} onClick={open}>
        {label}
      </button>
    );
  }
  return (
    <Hint label={label}>
      <button type="button" className={className} aria-label={label} onClick={open}>
        <img src={icon} alt="" />
      </button>
    </Hint>
  );
}

export function documentHeading(document: DocumentState, t: TFunction): string {
  switch (document.kind) {
    case "post_it":
      return t(($) => $.document.postItTitle);
    case "lost_analysis":
      return t(($) => $.document.lostAnalysisTitle);
    default:
      return t(($) => $.document.theListTitle);
  }
}

/** Report, beside a post-it's title; a blank one has nothing to report (#978). */
export function PostItReport({ text, item }: { text: string; item: ItemId }) {
  const { t } = useTranslation();
  const reportText = useReportActions()?.reportText;
  if (!reportText || text === "") return null;
  return <ReportIconButton label={t(($) => $.report.titlePostIt)} onClick={() => reportText({ targetKind: "post_it", item }, text)} />;
}

/** What is printed or written on it. */
export function DocumentBody({ document }: { document: DocumentState }) {
  const { t } = useTranslation();
  const names = useNames();
  if (document.kind === "post_it") {
    return (
      <p className={document.text ? "document-headline post-it-text" : "document-headline sub"}>
        {document.text || t(($) => $.document.postItBlank)}
      </p>
    );
  }
  if (document.kind === "lost_analysis") {
    return (
      <>
        <p className="document-headline">{t(($) => $.document.lostAnalysisHeadline)}</p>
        <ul className="document-rows">
          {document.rows.map((row) => (
            <DocumentRow key={row.character} character={row.character}>
              {row.negative && <strong className="document-negative">{t(($) => $.document.negative)}</strong>}
            </DocumentRow>
          ))}
        </ul>
      </>
    );
  }
  const [first, ...others] = document.characters;
  if (first === undefined) return <p className="document-headline">{t(($) => $.document.theListNoMush)}</p>;
  const headline =
    others.length === 0 ? t(($) => $.document.theListCertainty, { name: names.character(first) }) : t(($) => $.document.theListHeadline);
  return (
    <>
      <p className="document-headline">{headline}</p>
      <ul className="document-rows">
        {document.characters.map((character) => (
          <DocumentRow key={character} character={character} />
        ))}
      </ul>
    </>
  );
}

/** One named character on a document: their bust and name, then anything the document marks them with. */
function DocumentRow({ character, children }: { character: CharacterId; children?: ReactNode }) {
  const names = useNames();
  return (
    <li className="document-row">
      <img src={bustIcon(character)} alt="" />
      <span className="document-name">{names.character(character)}</span>
      {children}
    </li>
  );
}
