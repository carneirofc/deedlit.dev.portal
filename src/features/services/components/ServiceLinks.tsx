import { FiCopy, FiExternalLink } from "react-icons/fi";
import { CopyValueButton } from "@/features/services/components/CopyValueButton";
import type { Copier } from "@/features/services/hooks/use-copy-feedback";
import type { ServiceLink } from "@/features/services/types";

interface ServiceLinksProps {
  serviceName: string;
  links: ServiceLink[] | undefined;
  copier: Copier;
}

/**
 * The extra addresses a service advertises (`portal.deedlit.dev/links`), each
 * with its own open and copy controls. `z-10` keeps them above the row's
 * stretched main link.
 */
export function ServiceLinks({ serviceName, links, copier }: ServiceLinksProps) {
  if (!links?.length) return null;

  return (
    <ul className="relative z-10 mt-0.5 flex flex-wrap gap-x-3" aria-label={`Other addresses for ${serviceName}`}>
      {links.map((link) => (
        <li key={`${link.label}|${link.url}`} className="flex min-w-0 items-center">
          <a
            href={link.url}
            target="_blank"
            rel="noreferrer"
            title={link.url}
            className="inline-flex min-h-7 min-w-0 items-center gap-1.5 text-xs text-ink-soft underline decoration-rule underline-offset-4 hover:text-ink hover:decoration-current"
          >
            <span className="truncate">{link.label}</span>
            <FiExternalLink className="size-3 shrink-0" aria-hidden />
          </a>
          <CopyValueButton
            value={link.url}
            what={`${link.label} URL`}
            serviceName={serviceName}
            icon={FiCopy}
            copier={copier}
          />
        </li>
      ))}
    </ul>
  );
}
