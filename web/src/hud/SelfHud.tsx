// Your full ID card, in the bottom panel under the band with your ship, faction and room (RoomBand), beside the minimap.
// Left, who you are: a row of your given name, glory and titles over your portrait (a button that opens you in the inspect panel) and the
// HP and morale bars, with hunger and sanity after them. Past the divider, what you can do: spores and your other resources in a row over
// the AP and MP bars. Always the one on a desktop; a phone shows the small one (PlayerSummary) where this doesn't fit (useCompactRoom).

import { memo } from "react";
import { characterGivenName, characterName, type PlayerView } from "@mush2/shared";
import { useTranslation } from "react-i18next";
import { AP_PIP, AP_SLOT_ICON, HP_ICON, HP_PIP, MORALE_ICON, MORALE_PIP, MP_PIP, MP_SLOT_ICON, bustIcon } from "../art/assets.ts";
import { Hint } from "./IconButton.tsx";
import { PipBar } from "./PipBar.tsx";
import { IdBadges, factionOf } from "./PlayerSummary.tsx";
import { HungerChip, ResourceLine, SanityChip } from "./ResourceChips.tsx";
import { StatInfo } from "./StatInfo.tsx";
import { sameYouExceptSpot } from "./viewCompare.ts";

export const SelfHud = memo(function SelfHud({ view, onInspect }: { view: PlayerView; onInspect: () => void }) {
  const { t } = useTranslation();
  const { you } = view;
  const name = characterName(you.character);
  return (
    <div className="self-hud-top">
      {/* The card isn't one button: each stat opens its own card, and a button can't hold other controls. */}
      <div className={`id-card ${you.role}`}>
        {/* Your name, glory and titles in a row, then your portrait beside two rows: HP and hunger, morale and sanity. */}
        <div className="id-self">
          <div className="id-head">
            <strong className="id-value id-name">{characterGivenName(you.character)}</strong>
            <IdBadges view={view} />
          </div>
          <Hint label={t(($) => $.faction[factionOf(view)].name)}>
            <button type="button" className="id-open" aria-label={t(($) => $.inspect.self, { character: name })} onClick={onInspect}>
              <span className="id-portrait">
                <img className="avatar" src={bustIcon(you.character)} alt="" />
              </span>
            </button>
          </Hint>
          <StatInfo stat="hp" view={view} value={you.hp} max={view.maxHp}>
            <PipBar label={t(($) => $.stat.hp)} value={you.hp} max={view.maxHp} pip={HP_PIP} icon={HP_ICON} bigIcon thin plainIcon />
          </StatInfo>
          <HungerChip view={view} />
          <StatInfo stat="morale" view={view} value={you.morale} max={view.maxMorale}>
            <PipBar label={t(($) => $.stat.morale)} value={you.morale} max={view.maxMorale} pip={MORALE_PIP} icon={MORALE_ICON} bigIcon thin plainIcon />
          </StatInfo>
          <SanityChip view={view} />
        </div>
        <span className="id-points">
          {/* Home for resources that belong nowhere else (spores, free IT points, ...). Its row stays while you have none. */}
          <span className="id-resources">
            <ResourceLine view={view} chipClass="stat-chip" />
          </span>
          <StatInfo stat="ap" view={view} value={you.ap} max={view.maxAp}>
            <PipBar label={t(($) => $.stat.ap)} value={you.ap} max={view.maxAp} pip={AP_PIP} icon={AP_SLOT_ICON} bigIcon plainIcon />
          </StatInfo>
          <StatInfo stat="mp" view={view} value={you.mp} max={view.maxMp}>
            <PipBar label={t(($) => $.stat.mp)} value={you.mp} max={view.maxMp} pip={MP_PIP} icon={MP_SLOT_ICON} bigIcon plainIcon />
          </StatInfo>
        </span>
      </div>
    </div>
  );
}, (a, b) => {
  const [v, w] = [a.view, b.view];
  return (
    a.onInspect === b.onInspect &&
    sameYouExceptSpot(v.you, w.you) &&
    v.maxHp === w.maxHp &&
    v.maxMorale === w.maxMorale &&
    v.maxAp === w.maxAp &&
    v.maxMp === w.maxMp &&
    v.titles === w.titles &&
    v.movement === w.movement &&
    v.caps === w.caps &&
    v.statuses === w.statuses &&
    v.cycle === w.cycle &&
    v.config.gardenRoom === w.config.gardenRoom
  );
});
