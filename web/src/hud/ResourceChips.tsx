// Your resources besides AP, MP, HP and morale, as icons and counts. The hunger countdown goes beside HP and sanity beside morale on
// both ID cards (HungerChip, SanityChip). The rest (spores, free IT points, ...) are a row of as many as fit (ResourceLine), over AP and
// MP on the full card and after your name, glory and titles on the small one; a "…" opens them all when some don't show. Each chip opens its own card (name, description, and for spores how many the Mush can still
// extract today and how they are gained and spent, like StatInfo's AP card).

import { Popover } from "@base-ui/react/popover";
import { useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { Trans, useTranslation } from "react-i18next";
import { DEFAULT_CONFIG, RESOURCE_IDS, resourceAvailable, type PlayerView } from "@mush2/shared";
import { AP_SLOT_ICON, HUNGER_ICON, RESOURCE_ICONS, SANITY_ICON, SPORE_ICON } from "../art/assets.ts";
import { RichText } from "../emotes/Emote.tsx";
import { SatietyHelp, cyclesUntilHungry, useSatietyLines } from "./SatietyInfo.tsx";

/** `help`: rules help under the description (base numbers, as StatInfo's). */
type Chip = { key: string; icon: string; name: string; description?: string; help?: ReactNode; count: number };

/** What the Mush can still extract today and the day's cap (`leftToday`, `perDay`; living Mush only), then how spores are gained and spent, in broad strokes: the skills that use them are left to their own cards. */
function SporeHelp({ leftToday, perDay }: { leftToday: number | undefined; perDay: number | undefined }) {
  const { t } = useTranslation();
  const { spores, spike } = DEFAULT_CONFIG;
  const values = { extractAp: spores.cost.ap, max: spores.max, spikeAp: spike.cost.ap };
  // Each line is one whole sentence with its label ("Gained:", "Spent:") in a <b> tag and the AP/spore icons as <ap/>/<spore/>, so translators keep the word order.
  const components = {
    b: <strong />,
    ap: <img className="inline-stat-icon" src={AP_SLOT_ICON} alt={t(($) => $.stat.ap)} />,
    spore: <img className="inline-stat-icon" src={SPORE_ICON} alt={t(($) => $.emotes.names.spore)} />,
  };
  return (
    <>
      {/* Outside the list, whose opacity would dull the warning colour. */}
      {leftToday !== undefined && perDay !== undefined && (
        <p className="spores-left">
          <Trans i18nKey={($) => $.resources.sporesInfo.left} count={leftToday} values={{ perDay }} components={components} />
        </p>
      )}
      <ul className="stat-info-help">
        <li>
          <Trans i18nKey={($) => $.resources.sporesInfo.gain} values={values} components={components} />
        </li>
        <li>
          <Trans i18nKey={($) => $.resources.sporesInfo.spend} values={values} components={components} />
        </li>
      </ul>
    </>
  );
}

/** The hunger countdown: cycles until Hungry. */
function useHungerChip(view: PlayerView): Chip {
  const { t } = useTranslation();
  const satietyLines = useSatietyLines(view);
  return {
    key: "hunger",
    icon: HUNGER_ICON,
    name: t(($) => $.stat.hunger),
    description: satietyLines.join(" "),
    help: <SatietyHelp view={view} />,
    count: cyclesUntilHungry(view),
  };
}

function useSanityChip(view: PlayerView): Chip {
  const { t } = useTranslation();
  return { key: "sanity", icon: SANITY_ICON, name: t(($) => $.stat.sanity), description: t(($) => $.stat.sanityInfo), count: view.you.sanity };
}

function useSporeChip(view: PlayerView): Chip {
  const { t } = useTranslation();
  const { spores, sporesLeftToday, sporesPerDay } = view.you;
  return {
    key: "spores",
    icon: SPORE_ICON,
    name: t(($) => $.resources.spores),
    description: t(($) => $.resources.sporesInfo.what),
    help: <SporeHelp leftToday={sporesLeftToday} perDay={sporesPerDay} />,
    count: spores,
  };
}

/** Every resource but hunger and sanity that this player could use: held, or granted by one of their skills (spores: Mush only). */
function useExtraChips(view: PlayerView): Chip[] {
  const { t } = useTranslation();
  const { spores, resources, skills, bookSkill, role } = view.you;
  const sporeChip = useSporeChip(view);
  const available = RESOURCE_IDS.filter((id) => resourceAvailable(id, resources[id], skills, bookSkill));
  const resourceChips = available.map((id) => ({
    key: id,
    icon: RESOURCE_ICONS[id],
    name: t(($) => $.resources[id].name),
    description: t(($) => $.resources[id].desc),
    count: resources[id],
  }));
  const hasSpores = spores > 0 || role === "mush";
  return hasSpores ? [sporeChip, ...resourceChips] : resourceChips;
}

/** "2 Spores, 1 IT point": the chips as one line, for a group's accessible name. */
function useAmountsList(chips: Chip[]): string {
  const { t, i18n } = useTranslation();
  const amounts = chips.map((c) => t(($) => $.resources.amount, { name: c.name, count: c.count }));
  return new Intl.ListFormat(i18n.language, { type: "unit" }).format(amounts);
}

/** The hunger countdown, after HP. */
export function HungerChip({ view }: { view: PlayerView }) {
  const { key: _, ...chip } = useHungerChip(view);
  return <ResourceChip {...chip} className="stat-chip resource-cell" />;
}

/** Sanity, after morale. */
export function SanityChip({ view }: { view: PlayerView }) {
  const { key: _, ...chip } = useSanityChip(view);
  return <ResourceChip {...chip} className="stat-chip resource-cell" />;
}

/** The trigger (`className`, holding `children`) opens a popover with every one of `chips`, each with its own card. */
function AllResources({ chips, shown, className, children }: { chips: Chip[]; shown: Chip[]; className?: string; children: ReactNode }) {
  const { t } = useTranslation();
  const list = useAmountsList(shown);
  return (
    <Popover.Root>
      <Popover.Trigger
        openOnHover
        delay={200}
        nativeButton={false}
        render={<span role="button" tabIndex={0} />}
        className={className}
        aria-label={t(($) => $.resources.otherSummary, { list })}
      >
        {children}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner sideOffset={6}>
          <Popover.Popup className="tooltip resource-rest" aria-label={t(($) => $.resources.other)}>
            {chips.map(({ key, ...chip }) => (
              <ResourceChip key={key} {...chip} />
            ))}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** Widths are fractions of a pixel, so a chip this little past the edge still fits. */
const FIT_SLACK_PX = 0.5;

/** How many of the chips in `list` fit in it, leaving space for the "…" (`more`, drawn after it) unless they all do. */
function useChipsThatFit(list: RefObject<HTMLElement | null>, more: RefObject<HTMLElement | null>, count: number): number {
  const [fitting, setFitting] = useState(count);
  const measure = () => {
    const box = list.current;
    if (!box || box.getClientRects().length === 0) return; // hidden: another phone tab
    const { left, right } = box.getBoundingClientRect();
    const ends = [...box.querySelectorAll(".resource-cell")].map((chip) => chip.getBoundingClientRect().right);
    const lastEnd = ends.at(-1) ?? left;
    // Without the "…", the list would reach as far as the "…" does now.
    const fullRight = more.current?.getBoundingClientRect().right ?? right;
    const allFit = lastEnd <= fullRight + FIT_SLACK_PX;
    const fit = allFit ? ends.length : ends.filter((end) => end <= right + FIT_SLACK_PX).length;
    // Before the "…" is drawn, a cut list is at least one short.
    setFitting(allFit ? fit : Math.min(fit, ends.length - 1));
  };
  const latest = useRef(measure);
  // After every render: the chips and the name, glory and titles before them change.
  useLayoutEffect(() => {
    latest.current = measure;
    measure();
  });
  useLayoutEffect(() => {
    const box = list.current;
    if (!box) return;
    const resized = new ResizeObserver(() => latest.current());
    resized.observe(box);
    return () => resized.disconnect();
  }, [list]);
  return Math.min(fitting, count);
}

/** Your other resources in a row. Those that don't fit are hidden, and a "…" after the rest opens them all. `chipClass` adds to each one's look. */
export function ResourceLine({ view, chipClass = "" }: { view: PlayerView; chipClass?: string }) {
  const chips = useExtraChips(view);
  return chips.length === 0 ? null : <FittedResources chips={chips} chipClass={chipClass} />;
}

function FittedResources({ chips, chipClass }: { chips: Chip[]; chipClass: string }) {
  const { t } = useTranslation();
  const listRef = useRef<HTMLSpanElement>(null);
  const moreRef = useRef<HTMLSpanElement>(null);
  const fitting = useChipsThatFit(listRef, moreRef, chips.length);
  const shown = chips.slice(0, fitting);
  const list = useAmountsList(shown);
  return (
    <>
      <span ref={listRef} className="resource-line" role="group" aria-label={t(($) => $.resources.otherSummary, { list })}>
        {chips.map(({ key, ...chip }, i) => (
          <ResourceChip key={key} {...chip} className={`${chipClass} resource-cell${i < fitting ? "" : " unfit"}`} />
        ))}
      </span>
      {fitting < chips.length && (
        <span ref={moreRef} className="resource-more">
          <AllResources chips={chips} shown={shown} className={`${chipClass} resource-cell`}>
            …
          </AllResources>
        </span>
      )}
    </>
  );
}

/** An icon and a count; the name (and description) open in a popover on hover, focus, or tap (touch has no hover). */
function ResourceChip({ icon, name, description, help, count, className = "resource" }: Omit<Chip, "key"> & { className?: string }) {
  return (
    <Popover.Root>
      <Popover.Trigger
        openOnHover
        delay={200}
        nativeButton={false}
        render={<span role="button" tabIndex={0} />}
        className={className}
        aria-label={`${name}: ${count}`}
      >
        <img src={icon} alt="" />
        {count}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner sideOffset={6}>
          <Popover.Popup className={`tooltip resource-card${help ? " skill-card" : ""}`}>
            <strong>{name}</strong>
            {description && (
              <p>
                <RichText text={description} />
              </p>
            )}
            {help}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
