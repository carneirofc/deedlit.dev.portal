import { cn } from "@carneirofc/ui";

interface PanelProps extends React.ComponentProps<"div"> {
  art?: React.ReactNode;
}

export function Panel({ art, children, className, ...props }: PanelProps) {
  return (
    <div className={cn("panel", className)} {...props}>
      {art && <div className="panel-art">{art}</div>}
      {children}
    </div>
  );
}
