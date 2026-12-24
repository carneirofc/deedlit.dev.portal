import { Tower, TowerDefs } from "@/components/scene/Tower";

/** A fallen tower at full size, for when it is the portal itself that broke. */
export function Ruin() {
  return (
    <div className="tower isolate aspect-[2/5] h-full [--tower-height:100%]" data-state="down">
      <TowerDefs />
      <Tower category="ops" state="down" />
    </div>
  );
}
