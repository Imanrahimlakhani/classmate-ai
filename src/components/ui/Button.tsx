"use client";

import { forwardRef, type ButtonHTMLAttributes } from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 font-medium transition-[color,background-color,box-shadow,transform,opacity] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50 active:scale-[0.98] min-h-11",
  {
    variants: {
      variant: {
        primary:
          "bg-primary text-white hover:bg-primary-hover glow-primary shadow-sm",
        secondary:
          "bg-surface text-foreground border border-border hover:border-border-strong hover:bg-background shadow-sm",
        outline:
          "border border-border bg-transparent text-foreground hover:bg-background",
        ghost:
          "bg-transparent text-foreground-muted hover:bg-background hover:text-foreground",
        destructive: "bg-danger text-white hover:opacity-90 shadow-sm",
        danger: "bg-danger text-white hover:opacity-90 shadow-sm",
        accent: "bg-accent text-white hover:opacity-90 glow-primary shadow-sm",
      },
      size: {
        sm: "h-9 min-h-9 px-3.5 text-sm rounded-[var(--radius-control)]",
        md: "h-11 px-5 text-sm rounded-[var(--radius-control)]",
        lg: "h-12 px-6 text-base rounded-[calc(var(--radius-control)+2px)]",
        icon: "h-11 w-11 rounded-[var(--radius-control)]",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "md",
    },
  },
);

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  loading?: boolean;
  asChild?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant = "primary",
      size = "md",
      loading = false,
      disabled,
      asChild = false,
      children,
      ...props
    },
    ref,
  ) => {
    const Comp = asChild ? Slot : "button";
    // Slot requires exactly one child — never inject the spinner beside a Link.
    const content = asChild ? (
      children
    ) : (
      <>
        {loading ? (
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
        ) : null}
        {children}
      </>
    );
    return (
      <Comp
        ref={ref}
        className={cn(buttonVariants({ variant, size }), className)}
        disabled={disabled || loading}
        aria-busy={loading || undefined}
        {...props}
      >
        {content}
      </Comp>
    );
  },
);

Button.displayName = "Button";
export { buttonVariants };
