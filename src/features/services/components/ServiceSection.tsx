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
  /** Down services: across the page, in pink. */
  trouble?: boolean;
}

/** More failures than this are listed as rows: forty solid tiles say less than one headline. */
const MAX_TILES = 6;

export function ServiceSection({
  id,
  label,
  apps,
  health,
  copier,
  targetId,
  trouble = false
}: ServiceSectionProps) {
  return (
    <section aria-labelledby={`group-${id}`} className={trouble ? "trouble mb-8" : "mb-6"}
      // A section stays in one column unless it is too long for that to be fair.
      data-long={apps.length > 8}>
      <h2 id={`group-${id}`} className="section-title">
        {label} <span className="font-normal">{apps.length}</span>
      </h2>
      <div className={!trouble ? undefined : apps.length > MAX_TILES ? "service-columns" : "trouble-tiles"}>
        {apps.map((app) => (
          <ServiceRow
            key={app.id}
            app={app}
            health={health[app.id]}
            copier={copier}
            isTarget={app.id === targetId}
          />
        ))}
      </div>
    </section>
  );
}
