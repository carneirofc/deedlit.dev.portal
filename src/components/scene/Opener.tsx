import { cn } from "@carneirofc/ui";
import { Panel } from "@/components/scene/Panel";
import { Plate, type Scene } from "@/components/scene/Plate";

interface OpenerProps {
  scene: Scene;
  side?: "start" | "end";
  alarm?: boolean;
  children: React.ReactNode;
}

export function Opener({ scene, side = "start", alarm = false, children }: OpenerProps) {
  return (
    <div className="opener page" data-scene={scene} data-side={side}>
      <Panel className="opener-art lands" art={<Plate scene={scene} />} />
      <Panel className={cn("opener-title lands", alarm ? "on-pink" : "caption")}>{children}</Panel>
    </div>
  );
}
