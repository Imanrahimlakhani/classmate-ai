"use client";

import { CheckCircle2 } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { cn } from "@/lib/utils";

export function VerifiedBadge({
  className,
  label = "Answer checked",
}: {
  className?: string;
  label?: string;
}) {
  return (
    <Badge variant="verified" className={cn("gap-1.5 py-1.5 px-3 text-sm", className)}>
      <CheckCircle2 className="h-4 w-4" aria-hidden />
      <span className="font-medium">{label}</span>
      <span aria-hidden>✓</span>
    </Badge>
  );
}
