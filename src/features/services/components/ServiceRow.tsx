import { FiCopy, FiLink } from "react-icons/fi";
import { CopyValueButton } from "@/features/services/components/CopyValueButton";
import { ServiceGlyph } from "@/features/services/components/ServiceGlyph";
import { ServiceLinks } from "@/features/services/components/ServiceLinks";
import { ROW_LINK } from "@/features/services/hooks/use-board-keys";
import type { Copier } from "@/features/services/hooks/use-copy-feedback";
import type { LocalServiceApp, ServiceHealth } from "@/features/services/types";

/** The state in words. Colour and shape repeat it; they never carry it alone. */
function healthText(health: ServiceHealth | undefined): string {
  switch (health?.state) {
    case "up":
      return health.responseTime === undefined ? "up" : `${health.responseTime} ms`;
    case "down":
      return health.detail ?? "down";
    default:
      return "not probed";
  }
}

interface ServiceRowProps {
  app: LocalServiceApp;
  health: ServiceHealth | undefined;
  copier: Copier;
  /** Enter in the search box opens this one. */
  isTarget: boolean;
}

/**
 * One service. The row is not a link, because `<a>` may not contain buttons:
 * the name carries it and stretches over the row, and every other control sits
 * above that overlay.
 */
export function ServiceRow({ app, health, copier, isTarget }: ServiceRowProps) {
  const state = health?.state ?? "unknown";

  return (
    <article className="service-row slant" data-service-id={app.id} data-state={state} data-target={isTarget}>
      <span className="service-plate slant" aria-hidden="true">
        <ServiceGlyph icon={app.icon} />
      </span>

      <div className="min-w-0 flex-1">
        <div className="service-title">
          <h3 className="min-w-0 font-display text-name font-semibold break-words">
            <a
              href={app.url}
              target="_blank"
              rel="noreferrer"
              {...{ [ROW_LINK]: app.id }}
              className="outline-none after:absolute after:inset-0"
            >
              {app.name}
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          </h3>
          {isTarget && <kbd className="key shrink-0 self-center max-sm:hidden">Enter</kbd>}
          <span className="service-health" title={health?.detail}>
            <span className="sr-only">{state === "unknown" ? "" : `${state}, `}</span>
            {healthText(health)}
          </span>
        </div>

        {/* Pulled up level with the host line, so the buttons add no height. */}
        <div className="flex items-start gap-1">
          <div className="min-w-0 flex-1">
            <p className="truncate font-mono text-2xs text-ink-soft" title={app.host}>
              {app.host}
              {app.namespace && ` · ${app.namespace}`}
            </p>
            {app.description && (
              <p className="service-description" title={app.description}>
                {app.description}
              </p>
            )}
          </div>
          <div className="relative z-10 -mt-1 -mr-1.5 -mb-2 flex shrink-0">
            <CopyValueButton
              value={app.host}
              what="hostname"
              serviceName={app.name}
              icon={FiCopy}
              copier={copier}
            />
            <CopyValueButton
              value={app.url}
              what="URL"
              serviceName={app.name}
              icon={FiLink}
              copier={copier}
            />
          </div>
        </div>

        <ServiceLinks serviceName={app.name} links={app.links} copier={copier} />
      </div>
    </article>
  );
}
