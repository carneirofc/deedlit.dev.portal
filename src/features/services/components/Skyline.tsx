import { Tower, TowerDefs } from "@/components/scene/Tower";
import { stateOf } from "@/features/services/lib/summary";
import type { LocalServiceApp, ServiceHealthMap } from "@/features/services/types";

function heightOf(id: string): number {
  let hash = 0;
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) % 997;
  return 70 + (hash % 31);
}

interface SkylineProps {
  apps: LocalServiceApp[];
  health: ServiceHealthMap;
  activeId: string | null;
  shownIds: ReadonlySet<string>;
  onPoint: (id: string | null) => void;
}

export function Skyline({ apps, health, activeId, shownIds, onPoint }: SkylineProps) {
  const scale = apps.length > 24 ? 0.66 : apps.length > 12 ? 0.82 : 1;

  return (
    <div aria-hidden="true" className="skyline">
      <TowerDefs />
      {apps.map((app, index) => {
        const state = stateOf(health, app.id);
        const active = app.id === activeId;
        return (
          <a
            key={app.id}
            href={app.url}
            target="_blank"
            rel="noreferrer"
            tabIndex={-1}
            className="tower"
            data-state={state}
            data-active={active}
            data-dimmed={!shownIds.has(app.id)}
            data-side={index >= apps.length / 2 ? "end" : "start"}
            style={{ "--tower-height": `${heightOf(app.id) * scale}%` } as React.CSSProperties}
            onPointerEnter={() => onPoint(app.id)}
            onPointerLeave={() => onPoint(null)}
          >
            {state === "down" && <span className="tower-flare" />}
            <Tower category={app.category} state={state} />
            {active && <span className="tower-name">{app.name}</span>}
          </a>
        );
      })}
    </div>
  );
}
