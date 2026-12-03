import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";

export function WorkspaceSidebarGroup({
  label,
  open,
  onOpenChange,
  compact = false,
  children,
}: {
  label: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  compact?: boolean;
  children: ReactNode;
}) {
  return (
    <Collapsible open={open} onOpenChange={onOpenChange}>
      <CollapsibleTrigger asChild>
        <button
          type="button"
          aria-label={`${open ? "Collapse" : "Expand"} ${label}`}
          title={compact ? label : undefined}
          onClick={(event) => event.stopPropagation()}
          className={`w-full flex items-center text-slate-500 hover:text-slate-300 focus-visible:outline-2 focus-visible:outline-blue-400 ${compact ? "justify-center py-2" : "justify-between gap-2 px-3 pt-3 pb-1 text-[10px] font-bold uppercase tracking-wider"}`}
        >
          <span className={compact ? "sr-only" : ""}>{label}</span>
          <ChevronDown
            aria-hidden="true"
            className={`h-3 w-3 shrink-0 ${open ? "" : "-rotate-90"}`}
          />
        </button>
      </CollapsibleTrigger>
      <CollapsibleContent className="space-y-1">{children}</CollapsibleContent>
    </Collapsible>
  );
}
