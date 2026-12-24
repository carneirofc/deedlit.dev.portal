import type { LocalServiceApp } from "@/features/services/types";

/**
 * Development fallback for the service list.
 *
 * In the cluster the portal discovers these from Kubernetes Ingress objects
 * (see `../server/discover.ts`). This copy exists so `pnpm dev` renders
 * something realistic on a laptop, where there is no ServiceAccount token.
 *
 * Every service here is invented, on reserved example hosts: this repository is
 * public, so real addresses must not be listed. Between them they use each icon
 * and category, extra links, a long name and a missing description. There are
 * no `probeUrl`s, so every one shows as not probed rather than a misleading
 * "down".
 */
export const localServiceApps: LocalServiceApp[] = [
  {
    id: "database-console",
    name: "Database Console",
    host: "db.example.com",
    url: "https://db.example.com",
    description: "Browse tables and run queries.",
    category: "ops",
    icon: "database",
    order: 10
  },
  {
    id: "metrics",
    name: "Metrics",
    host: "metrics.example.com",
    url: "https://metrics.example.com",
    description: "Dashboards and alert history for every node.",
    category: "ops",
    icon: "metrics",
    order: 11
  },
  {
    id: "image-registry",
    name: "Image Registry",
    host: "images.example.com",
    url: "https://images.example.com",
    description: "Container images built at home.",
    category: "ops",
    icon: "registry",
    order: 12
  },
  {
    id: "file-browser",
    name: "File Browser",
    host: "files.example.com",
    url: "https://files.example.com",
    description: "Shared folders, in the browser.",
    category: "storage",
    icon: "files",
    order: 20
  },
  {
    id: "object-store",
    name: "Object Store",
    host: "objects.example.internal",
    url: "https://objects.example.internal",
    description: "Bucket storage behind the photo archive and the backups.",
    category: "storage",
    icon: "storage",
    order: 21
  },
  {
    id: "identity",
    name: "Identity",
    host: "id.example.com",
    url: "https://id.example.com/realms/home/account",
    links: [
      { label: "OIDC issuer", url: "https://id.example.com/realms/home" },
      {
        label: "OIDC discovery",
        url: "https://id.example.com/realms/home/.well-known/openid-configuration"
      },
      { label: "Admin console", url: "https://id-admin.example.internal/admin/" }
    ],
    description: "One account for everything else on this page.",
    category: "auth",
    icon: "idp",
    order: 30
  },
  {
    id: "reading-room",
    name: "Reading Room",
    host: "books.example.com",
    url: "https://books.example.com",
    description: "Ebooks and audiobooks, with progress kept across devices.",
    category: "media",
    icon: "books",
    order: 40
  },
  {
    id: "photo-archive",
    name: "Photo Archive",
    host: "photos.example.com",
    url: "https://photos.example.com",
    description: "Twenty years of pictures, searchable.",
    category: "archive",
    icon: "gallery",
    order: 50
  },
  {
    id: "series-index",
    name: "Series Index",
    host: "series.example.com",
    url: "https://series.example.com",
    description: "What has been watched, and what comes next.",
    category: "archive",
    icon: "searnime",
    order: 51
  },
  {
    id: "prompt-desk",
    name: "Prompt Desk",
    host: "prompts.example.com",
    url: "https://prompts.example.com",
    description: "Chat with the models running on the spare machine.",
    category: "workflow",
    icon: "prompt",
    order: 60
  },
  {
    id: "node-canvas",
    name: "Node Canvas for Image Workflows",
    host: "canvas.example.com",
    url: "https://canvas.example.com",
    description: "Build and queue image pipelines.",
    category: "workflow",
    icon: "comfyui",
    order: 61
  },
  {
    id: "greenhouse",
    name: "Greenhouse",
    host: "greenhouse.example.internal",
    url: "https://greenhouse.example.internal",
    description: "",
    category: "other",
    icon: "generic",
    order: 70
  }
];
