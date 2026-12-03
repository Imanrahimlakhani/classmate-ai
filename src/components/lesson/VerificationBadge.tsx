import { Badge } from "@/components/ui/Badge";
import type { VerificationStatus } from "@/lib/types";
import { CheckCircle2, AlertCircle, HelpCircle, ShieldQuestion } from "lucide-react";

const config: Record<
  VerificationStatus,
  { label: string; variant: "success" | "warning" | "neutral"; icon: typeof CheckCircle2 }
> = {
  VERIFIED: { label: "Verified solution", variant: "success", icon: CheckCircle2 },
  PARTIALLY_VERIFIED: {
    label: "Partially verified",
    variant: "warning",
    icon: AlertCircle,
  },
  NEEDS_CLARIFICATION: {
    label: "Needs clarification",
    variant: "warning",
    icon: HelpCircle,
  },
  UNVERIFIED: { label: "Unverified", variant: "neutral", icon: ShieldQuestion },
};

export function VerificationBadge({ status }: { status: VerificationStatus }) {
  const item = config[status] ?? config.UNVERIFIED;
  const Icon = item.icon;
  return (
    <Badge variant={item.variant} className="gap-1.5 py-1 px-3">
      <Icon className="h-3.5 w-3.5" aria-hidden />
      {item.label}
    </Badge>
  );
}