// The form for an action whose text the player writes (the Optimist's Tell joke, a post-it), in a room view window
// (RoomWindowOverlay.tsx). The server moderates the text; the rules decide the rest. Submitting takes one press (web/CLAUDE.md).

import { useEffect, useRef, useState } from "react";
import { SubmitError } from "./SubmitError.tsx";
import { noticeFailure, useSubmitState, type Submitted } from "../reliableSubmit.ts";

export function FreeTextForm({
  placeholder,
  hint,
  cancelLabel,
  submitLabel,
  maxLength,
  allowBlank = false,
  onSubmit,
  onClose,
}: {
  /** Also the text field's accessible name. */
  placeholder: string;
  hint: string;
  cancelLabel: string;
  submitLabel: string;
  maxLength: number;
  allowBlank?: boolean;
  /** Sends the text; its answer to come keeps the window open until it lands (#590). */
  onSubmit: (text: string) => Submitted;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState("");
  // Only a success closes it: a refusal (moderation, the chat limit) or a lost answer keeps the draft, with why (#590).
  const { pending, failure, run } = useSubmitState();
  /** The send still waiting for its answer. */
  const inFlight = useRef<Submitted>(undefined);
  const blocked = !allowBlank && !draft.trim();
  // Closed while a send is in flight: a failure shows as a notice, as the form is gone; a success shows in the room log.
  useEffect(() => () => noticeFailure(inFlight.current), []);

  const submit = () => {
    if (pending || blocked) return;
    const submitted = onSubmit(draft);
    inFlight.current = submitted;
    void submitted?.then(() => {
      inFlight.current = undefined;
    });
    run(submitted, onClose);
  };

  return (
    <form
      className="rename-form"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <textarea
        data-autofocus
        className="joke-input"
        value={draft}
        maxLength={maxLength}
        rows={5}
        placeholder={placeholder}
        aria-label={placeholder}
        onChange={(e) => setDraft(e.target.value)}
      />
      <p className="sub rename-hint">{hint}</p>
      <span className="sub" aria-hidden="true">
        {draft.length}/{maxLength}
      </span>
      <SubmitError failure={failure} />
      <div className="skill-confirm-buttons">
        <button type="button" onClick={onClose}>
          {cancelLabel}
        </button>
        <button type="submit" disabled={pending || blocked}>
          {submitLabel}
        </button>
      </div>
    </form>
  );
}
