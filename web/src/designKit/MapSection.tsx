// The kit's full ship map both ways round: on end, as a phone draws it, and lying down, as wider screens do. Dev-only.

import { MapOverlay, type MapData } from "../scene/Minimap.tsx";
import { ShipCounters } from "../hud/ShipResources.tsx";
import { allPeople } from "../viewPeople.ts";
import { Figure, noop, Section } from "./KitSection.tsx";
import { humanView } from "./samples.ts";

type View = typeof humanView;

const mapOf = (view: View): MapData => ({
  here: view.you.room,
  youId: view.you.id,
  people: allPeople(view),
  unidentified: view.unidentified,
  invalidMarkers: view.invalidMarkers,
  reachable: new Set(),
  burningRooms: view.burningRooms,
});

function SampleMap({ vertical }: { vertical: boolean }) {
  const view = humanView;
  const counters = view.ship && <ShipCounters ship={view.ship} hunters={view.hunters} alerts={view.alerts} />;
  const size = vertical ? "m2k-room-phone" : "m2k-room-tall";
  return (
    <div className={`room-view m2k-room ${size}`}>
      <MapOverlay {...mapOf(view)} vertical={vertical} open onOpenChange={noop} counters={counters} />
    </div>
  );
}

export function MapSection() {
  return (
    <Section
      id="ship-map"
      heading="Ship map"
      about={
        <>
          <code>scene/Minimap.tsx</code>&apos;s <code>MapOverlay</code>. <code>useCompactRoom</code> stands it on end on phones where the full
          ID card doesn&apos;t fit beside the minimap; the dead and observers, who have no card, get it the same way round.
        </>
      }
    >
      <Figure caption="Phone: on end">
        <SampleMap vertical />
      </Figure>
      <Figure caption="Wider: lying down">
        <SampleMap vertical={false} />
      </Figure>
    </Section>
  );
}
