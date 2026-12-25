import type { Mood } from "@/features/services/lib/board";

interface BoardTierProps {
  mood?: Mood;
  busy?: boolean;
  children: React.ReactNode;
}

export function BoardTier({ mood, busy = false, children }: BoardTierProps) {
  return (
    <div className="page">
      <div className="tier" data-mood={mood} aria-busy={busy}>
        {children}
      </div>
    </div>
  );
}
