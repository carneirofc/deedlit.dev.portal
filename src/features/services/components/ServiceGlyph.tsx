import {
  LuBookOpen,
  LuBox,
  LuChartColumn,
  LuDatabase,
  LuFolder,
  LuHardDrive,
  LuImage,
  LuLock,
  LuMessageSquare,
  LuPackage,
  LuSearch,
  LuShare2,
} from "react-icons/lu";
import type { ServiceIcon } from "@/features/services/types";

const GLYPHS: Record<ServiceIcon, React.ComponentType<{ className?: string }>> = {
  gallery: LuImage,
  prompt: LuMessageSquare,
  metrics: LuChartColumn,
  comfyui: LuShare2,
  searnime: LuSearch,
  files: LuFolder,
  idp: LuLock,
  database: LuDatabase,
  storage: LuHardDrive,
  registry: LuPackage,
  books: LuBookOpen,
  generic: LuBox,
};

export function ServiceGlyph({ icon }: { icon: ServiceIcon }) {
  const Glyph = GLYPHS[icon] ?? LuBox;
  return <Glyph aria-hidden />;
}
