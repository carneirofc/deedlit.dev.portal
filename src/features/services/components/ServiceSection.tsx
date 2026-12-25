import { ServiceRow } from "@/features/services/components/ServiceRow";
import type { Copier } from "@/features/services/hooks/use-copy-feedback";
import type { LocalServiceApp, ServiceHealthMap } from "@/features/services/types";

interface ServiceSectionProps {
  id: string;
  label: string;
  apps: LocalServiceApp[];
  health: ServiceHealthMap;
  copier: Copier;
  targetId: string | null;
  trouble?: boolean;
}

const MAX_TILES = 6;

export function ServiceSection({
  id,
  label,
  apps,
  health,
  copier,
  targetId,
  trouble = false,
}: ServiceSectionProps) {
  const tiled = trouble && apps.length <= MAX_TILES;

  return (
    <section
      aria-labelledby={`group-${id}`}
      className={trouble ? "trouble mb-10" : "mb-8"}
      data-long={apps.length > 8}
    >
      <h2 id={`group-${id}`} className="section-title title-md">
        {label} <span>{apps.length}</span>
      </h2>
      <div className={tiled ? "trouble-tiles" : trouble ? "service-columns" : undefined}>
        {apps.map((app) => (
          <ServiceRow
            key={app.id}
            app={app}
            health={health[app.id]}
            copier={copier}
            isTarget={app.id === targetId}
            tiled={tiled}
          />
        ))}
      </div>
    </section>
  );
}
