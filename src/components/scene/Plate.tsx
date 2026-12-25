import Image, { type StaticImageData } from "next/image";
import gateComic from "@/art/gate-comic.webp";
import gateNight from "@/art/gate-night.webp";
import gatePrint from "@/art/gate-print.webp";
import roadComic from "@/art/road-comic.webp";
import roadNight from "@/art/road-night.webp";
import roadPrint from "@/art/road-print.webp";
import ruinComic from "@/art/ruin-comic.webp";
import ruinNight from "@/art/ruin-night.webp";
import ruinPrint from "@/art/ruin-print.webp";
import vaultComic from "@/art/vault-comic.webp";
import vaultNight from "@/art/vault-night.webp";
import vaultPrint from "@/art/vault-print.webp";
import vigilComic from "@/art/vigil-comic.webp";
import vigilNight from "@/art/vigil-night.webp";
import vigilPrint from "@/art/vigil-print.webp";
import watchComic from "@/art/watch-comic.webp";
import watchNight from "@/art/watch-night.webp";
import watchPrint from "@/art/watch-print.webp";
import { EDITIONS, type Edition } from "@/lib/edition/edition";

const PLATES = {
  gate: { light: gatePrint, dark: gateNight, comic: gateComic },
  road: { light: roadPrint, dark: roadNight, comic: roadComic },
  ruin: { light: ruinPrint, dark: ruinNight, comic: ruinComic },
  vault: { light: vaultPrint, dark: vaultNight, comic: vaultComic },
  vigil: { light: vigilPrint, dark: vigilNight, comic: vigilComic },
  watch: { light: watchPrint, dark: watchNight, comic: watchComic },
} satisfies Record<string, Record<Edition, StaticImageData>>;

export type Scene = keyof typeof PLATES;

export function Plate({ scene }: { scene: Scene }) {
  return (
    <div className="plate" data-scene={scene}>
      {EDITIONS.map((edition) => (
        <Image
          key={edition}
          src={PLATES[scene][edition]}
          alt=""
          unoptimized
          loading="lazy"
          fetchPriority="high"
          className={`edition-${edition}`}
        />
      ))}
    </div>
  );
}
