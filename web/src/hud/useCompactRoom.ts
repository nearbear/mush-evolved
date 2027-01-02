// Phones: whether the full ID card (SelfHud) fits in the bottom panel, beside the minimap, or on its own while
// the full map is open and the minimap hidden. Where it doesn't, the small card (PlayerSummary) shows. Measured from the room view,
// which is as wide, not the viewport. Desktops always show the full card (owner, 2027-01-01): where it and the map don't fit side by side, the map
// goes under it (self-hud.css).

import { type RefObject, useCallback, useLayoutEffect, useRef, useState } from "react";

/** Space for the minimap and the ship's counters beside it, in rem: more than they take, so only a wide phone or a tablet has the full card. */
const MIN_MAP_REM = 9.5;
/** The full card's usual width, for a screen that never has one to measure (the dead, observers): their map turns where yours does. */
const USUAL_CARD_REM = 22.4;
/** The row's outline and the line between the card and the map, in px. */
const LINES_PX = 9;

interface RoomFit {
  /** No room for the full card beside the minimap, whether or not the minimap is showing. */
  narrow: boolean;
  /** The small card shows. */
  smallCard: boolean;
}

/** What the full card needs: its width less the spare space it gives your other resources (self-hud.css's .id-points). */
function contentWidth(card: HTMLElement): number {
  const points = card.querySelector<HTMLElement>(".id-points");
  if (!points) return card.offsetWidth;
  const bars = [...points.querySelectorAll<HTMLElement>(":scope > .stat-info")].map((bar) => bar.offsetWidth);
  const spare = points.offsetWidth - Math.max(0, ...bars);
  return card.offsetWidth - spare;
}

/** Until the room view can be measured, a phone is narrow. `hasCard`: you have an ID card (not dead or observing). */
export function useCompactRoom(roomRef: RefObject<HTMLElement | null>, mobile: boolean, mapOpen: boolean, hasCard: boolean): RoomFit {
  const [fit, setFit] = useState<RoomFit>({ narrow: mobile, smallCard: mobile });
  // The full card's last width: while the small one shows, it isn't there to measure.
  const cardWidth = useRef(0);
  const measure = useCallback(() => {
    const room = roomRef.current;
    if (!room || room.clientWidth === 0) return; // hidden: another phone tab
    const card = room.parentElement?.querySelector<HTMLElement>(".self-hud-top > .id-card");
    if (card) cardWidth.current = contentWidth(card);
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    // Your own card, not measured yet, counts as 0, so the full one shows and can be.
    const unmeasured = hasCard ? 0 : USUAL_CARD_REM * rem;
    const alone = (cardWidth.current || unmeasured) + LINES_PX;
    const withMap = alone + MIN_MAP_REM * rem;
    const narrow = mobile && room.clientWidth < withMap;
    const smallCard = mobile && room.clientWidth < (mapOpen ? alone : withMap);
    setFit((old) => (old.narrow === narrow && old.smallCard === smallCard ? old : { narrow, smallCard }));
  }, [roomRef, mobile, mapOpen, hasCard]);
  // After every render: the card's width changes with its content (titles, resources).
  useLayoutEffect(measure);
  useLayoutEffect(() => {
    const room = roomRef.current;
    if (!room) return;
    const resized = new ResizeObserver(measure);
    resized.observe(room);
    return () => resized.disconnect();
  }, [measure, roomRef]);
  return fit;
}
