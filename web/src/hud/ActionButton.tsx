// A button for an offered action, with a card (on hover, focus, or tap) giving its odds of dirt and injury when it has any. When you only lack the AP or MP for it (or are too dirty, or there's no debris to collect...), it shows disabled and a card
// says why (on hover, focus, or tap). It uses aria-disabled rather than disabled so it can still be hovered,
// focused and tapped to read the reason.

import { Popover } from "@base-ui/react/popover";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { dynamicKey } from "../i18n/dynamicKey.ts";
import { disabledReason } from "./actionText.ts";
import { ConsumeEffects } from "./ConsumeEffects.tsx";
import { HP_ICON, MUSH_ICON, STATUS_ICONS } from "../art/assets.ts";
import { RichText } from "../emotes/Emote.tsx";
import { SINGLE_PRESS_ACTIONS, useDoublePress } from "./DoublePress.tsx";
import { useConnected } from "../gameTransportContext.tsx";
import { affordable, blurredVision, exposureOf, type Action, type ActionOption, type ItemTypeId, type PlayerView } from "@mush2/shared";

/** Where a button's card opens when not right under it: past all of `anchor`, so it covers none of the buttons in it. */
export type CardPlace = { anchor: HTMLElement | null; side: "top" | "bottom" } | undefined;

/** A button that does the action on a double press (useDoublePress; one press for SINGLE_PRESS_ACTIONS or `singlePress`), or the disabled one with the reason when you lack the points. */
export function ActionButton(props: {
  view: PlayerView;
  option: ActionOption;
  onAction: (action: Action) => void;
  children?: ReactNode;
  className?: string;
  hint?: string | undefined;
  singlePress?: boolean;
  cardPlace?: CardPlace;
  /** What heads the card, for a button that doesn't say it itself (a quick action's name, cost and chance). */
  cardHead?: ReactNode;
  switchProps?: { checked: boolean; label: string };
  radioProps?: { checked: boolean };
}) {
  const { view, option, children, hint, cardPlace, cardHead, switchProps, radioProps } = props;
  // Pink Eye blurs the buttons' text (blurredVision); the card that opens from one stays readable.
  const classes = [props.className, blurredVision(view) && "blurred-vision", exposureOf(view, option.action) && "exposed"];
  const className = classes.filter(Boolean).join(" ") || undefined;
  // While the game socket is down nothing can go out, so every action waits, saying why (#590).
  const connected = useConnected();
  if (!affordable(option) || !connected) {
    return (
      <DisabledActionButton view={view} blocked={option} offline={!connected} className={className} hint={hint} cardPlace={cardPlace} cardHead={cardHead} switchProps={switchProps} radioProps={radioProps}>
        {children}
      </DisabledActionButton>
    );
  }
  return <EnabledActionButton {...props} className={className} />;
}

function EnabledActionButton({
  view,
  option,
  onAction,
  children,
  className,
  hint,
  singlePress,
  cardPlace,
  cardHead,
  switchProps,
  radioProps,
}: {
  view: PlayerView;
  option: ActionOption;
  onAction: (action: Action) => void;
  children?: ReactNode;
  className?: string | undefined;
  hint?: string | undefined;
  singlePress?: boolean | undefined;
  cardPlace?: CardPlace;
  cardHead?: ReactNode;
  switchProps?: { checked: boolean; label: string } | undefined;
  radioProps?: { checked: boolean } | undefined;
}) {
  const { onClick, armed } = useDoublePress(() => onAction(option.action), singlePress || SINGLE_PRESS_ACTIONS.has(option.action.type));
  const button = switchProps ? (
    <button
      type="button"
      role="switch"
      aria-checked={switchProps.checked}
      aria-label={switchProps.label}
      className={className}
      data-armed={armed ? "" : undefined}
      data-action={option.action.type}
      onClick={onClick}
    >
      {children}
    </button>
  ) : radioProps ? (
    <button
      type="button"
      role="radio"
      aria-checked={radioProps.checked}
      className={className}
      data-armed={armed ? "" : undefined}
      data-action={option.action.type}
      onClick={onClick}
    >
      {children}
    </button>
  ) : (
    <button type="button" className={className} data-armed={armed ? "" : undefined} data-action={option.action.type} onClick={onClick}>
      {children}
    </button>
  );
  const { i18n } = useTranslation();
  if (cardHead === undefined && !hasDetails(view, option, hint, i18n.exists(`actionDescriptions.${option.action.type}`))) return button;
  return (
    <Popover.Root>
      <Popover.Trigger openOnHover delay={200} render={button} />
      <Popover.Portal>
        <Popover.Positioner {...cardPlace} sideOffset={6}>
          {/* Only text: the focus stays on the button, or goes to the terminal or window it opened. */}
          <Popover.Popup className="tooltip resource-card status-card" initialFocus={false}>
            <ActionDetails view={view} option={option} hint={hint} head={cardHead} />
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

/**
 * The card under an action button: its description (`actionDescriptions.<type>`, one per action type, #572), the hint its caller
 * passes, and for food what eating it does; then, below a rule so they aren't read as eating's effects, its odds of
 * making you dirty or hurting you, each only when it isn't zero, and for a `spore`-tagged action that it triggers any
 * MycoAlarm on the floor (mycoalarm.ts), so a Mush knows which abilities give them away. `head` is its heading, if any, and `above`
 * anything the caller shows before the rest (a reason).
 */
function ActionDetails({ view, option, hint, head, above }: { view: PlayerView; option: ActionOption; hint?: string | undefined; head?: ReactNode; above?: ReactNode }) {
  const { t, i18n } = useTranslation();
  const key = `actionDescriptions.${option.action.type}`;
  const type = consumedType(view, option);
  const description = i18n.exists(key) ? t(dynamicKey(key)) : undefined;
  const dirt = Math.round(option.dirt * 100);
  const injury = Math.round(option.injury * 100);
  const alarm = option.tags.includes("spore");
  const risky = dirt > 0 || injury > 0 || alarm;
  const exposure = exposureOf(view, option.action);
  const body = head !== undefined || above !== undefined || exposure !== null || description !== undefined || hint !== undefined || type !== undefined;
  return (
    <>
      {head !== undefined && <strong className="action-card-head">{head}</strong>}
      {above}
      {exposure && <p className="action-reason">{t(($) => $.actions.exposed[exposure])}</p>}
      {description !== undefined && (
        <p>
          <RichText text={description} />
        </p>
      )}
      {hint !== undefined && (
        <p>
          <RichText text={hint} />
        </p>
      )}
      {type !== undefined && <ConsumeEffects type={type} view={view} />}
      {risky && body && <hr className="action-risks-rule" />}
      {risky && (
        <ul className="action-risks">
          {dirt > 0 && (
            <li>
              <img src={STATUS_ICONS["dirty"]} alt="" />
              <span>{t(($) => $.actions.dirtChance, { percent: dirt })}</span>
            </li>
          )}
          {injury > 0 && (
            <li>
              <img src={HP_ICON} alt="" />
              <span>{t(($) => $.actions.injuryChance, { percent: injury })}</span>
            </li>
          )}
          {alarm && (
            <li>
              <img src={MUSH_ICON} alt="" />
              <span>{t(($) => $.actions.triggersMycoAlarm)}</span>
            </li>
          )}
        </ul>
      )}
    </>
  );
}

/** Whether `ActionDetails` would show anything for an enabled button, so one with nothing to say gets no card. */
function hasDetails(view: PlayerView, option: ActionOption, hint: string | undefined, hasDescription: boolean): boolean {
  return hasDescription || exposureOf(view, option.action) !== null || hint !== undefined || consumedType(view, option) !== undefined || option.dirt > 0 || option.injury > 0 || option.tags.includes("spore");
}

/** The type of the item a consume action eats, so its button can say what it does. */
function consumedType(view: PlayerView, option: ActionOption): ItemTypeId | undefined {
  const a = option.action;
  if (a.type !== "consume") return undefined;
  return [...view.inventory, ...view.roomItems].find((i) => i.id === a.item)?.type;
}

export function DisabledActionButton({
  view,
  blocked,
  offline = false,
  children,
  className,
  hint,
  cardPlace,
  cardHead,
  switchProps,
  radioProps,
}: {
  view: PlayerView;
  blocked: ActionOption;
  /** The game socket is down: that is the reason shown, whatever else the action lacks. */
  offline?: boolean;
  children?: ReactNode;
  className?: string;
  hint?: string | undefined;
  cardPlace?: CardPlace;
  cardHead?: ReactNode;
  switchProps?: { checked: boolean; label: string } | undefined;
  radioProps?: { checked: boolean } | undefined;
}) {
  const { t } = useTranslation();
  const reason = disabledReason(t, view, blocked, offline);
  return (
    <Popover.Root>
      <Popover.Trigger
        openOnHover
        delay={200}
        className={className ? `action-disabled ${className}` : "action-disabled"}
        aria-disabled="true"
        data-action={blocked.action.type}
        render={
          switchProps ? (
            <button type="button" role="switch" aria-checked={switchProps.checked} aria-label={switchProps.label} />
          ) : radioProps ? (
            <button type="button" role="radio" aria-checked={radioProps.checked} />
          ) : (
            <button type="button" />
          )
        }
      >
        {children}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner {...cardPlace} sideOffset={6}>
          <Popover.Popup className="tooltip resource-card status-card">
            <ActionDetails view={view} option={blocked} hint={hint} head={cardHead} above={<p className="action-reason">{reason}</p>} />
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
