import { STATUS_LABEL, type HomeworkStatus } from "@/lib/homework";
import { cn } from "@/lib/utils";

const STYLES: Record<HomeworkStatus, string> = {
  graded: "bg-success/15 text-success",
  submitted: "bg-primary/10 text-primary",
  late: "bg-highlight text-highlight-foreground",
  missing: "bg-destructive/10 text-destructive",
  todo: "bg-muted text-muted-foreground",
};

export function StatusBadge({ status, className }: { status: HomeworkStatus; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-semibold",
        STYLES[status],
        className,
      )}
    >
      {STATUS_LABEL[status]}
    </span>
  );
}
