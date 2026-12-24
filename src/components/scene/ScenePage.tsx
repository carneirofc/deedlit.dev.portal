import { Horizon } from "@/components/scene/Horizon";

interface ScenePageProps {
  id: string;
  title: string;
  /** A drawing standing on the horizon, right of the panel. */
  drawing: React.ReactNode;
  children: React.ReactNode;
}

/**
 * A page that is one scene and one message: not found, and the error pages.
 * Works from both server and client components.
 */
export function ScenePage({ id, title, drawing, children }: ScenePageProps) {
  return (
    <main className="scene flex min-h-[34rem] flex-1 flex-col justify-end">
      <Horizon id={id} height={420} />
      <div className="rampart z-1" />
      <div className="page-width relative pb-16">
        {/* Below `lg` the drawing stands on the panel; there is no room beside it. */}
        <div
          aria-hidden="true"
          className="absolute right-12 bottom-full h-56 lg:right-[14%] lg:bottom-0 lg:h-[clamp(20rem,62vh,34rem)]"
        >
          {drawing}
        </div>
        <section className="slab z-2 max-w-xl py-7 pr-14 pl-7">
          <h1 className="font-display text-title font-bold text-balance">{title}</h1>
          {children}
        </section>
      </div>
    </main>
  );
}
