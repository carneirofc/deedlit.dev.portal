import { LuCopy, LuExternalLink } from "react-icons/lu";
import { CopyValueButton } from "@/features/services/components/CopyValueButton";
import type { Copier } from "@/features/services/hooks/use-copy-feedback";
import type { ServiceLink } from "@/features/services/types";

interface ServiceLinksProps {
  serviceName: string;
  links: ServiceLink[] | undefined;
  copier: Copier;
}

export function ServiceLinks({ serviceName, links, copier }: ServiceLinksProps) {
  if (!links?.length) return null;

  return (
    <ul
      className="relative z-10 mt-0.5 flex flex-wrap gap-x-3"
      aria-label={`Other addresses for ${serviceName}`}
    >
      {links.map((link) => (
        <li key={`${link.label}|${link.url}`} className="flex min-w-0 items-center">
          <a
            href={link.url}
            target="_blank"
            rel="noreferrer"
            title={link.url}
            className="link min-w-0 text-xs"
          >
            <span className="truncate">{link.label}</span>
            <LuExternalLink className="size-3 shrink-0" aria-hidden />
          </a>
          <CopyValueButton
            value={link.url}
            what={`${link.label} URL`}
            serviceName={serviceName}
            icon={LuCopy}
            copier={copier}
          />
        </li>
      ))}
    </ul>
  );
}
