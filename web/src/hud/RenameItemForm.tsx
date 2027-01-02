// Renames an item you own (friendly NPC, plant, or customized blaster), in a room view window (RoomWindowOverlay.tsx). An empty name
// restores the item's default. It stays open with the draft until the server acks the rename (#589), and says why if it wasn't saved.

import { MAX_ITEM_NAME_LENGTH } from "@mush2/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useSubmitState, type Submitted } from "../reliableSubmit.ts";
import { SubmitError } from "./SubmitError.tsx";

interface Props {
  currentName: string | undefined;
  onRename: (name: string) => Submitted;
  onClose: () => void;
}

export function RenameItemForm({ currentName = "", onRename, onClose }: Props) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState(currentName);
  const saving = useSubmitState();
  return (
    <form
      className="rename-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (!saving.pending) saving.run(onRename(draft), onClose);
      }}
    >
      <input
        data-autofocus
        type="text"
        className="joke-input"
        value={draft}
        maxLength={MAX_ITEM_NAME_LENGTH}
        placeholder={t(($) => $.rename.placeholder)}
        aria-label={t(($) => $.rename.placeholder)}
        onFocus={(e) => e.target.select()}
        onChange={(e) => setDraft(e.target.value)}
      />
      <p className="sub rename-hint">{t(($) => $.rename.hint)}</p>
      <SubmitError failure={saving.failure} />
      <div className="skill-confirm-buttons">
        <button type="button" onClick={onClose}>
          {t(($) => $.rename.cancel)}
        </button>
        <button type="submit" disabled={saving.pending}>
          {t(($) => $.rename.save)}
        </button>
      </div>
    </form>
  );
}
