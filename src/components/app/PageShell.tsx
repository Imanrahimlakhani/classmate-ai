"use client";

import { motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";

/** Calm page enter animation used across app shells. */
export function PageShell({
  children,
  className,
  wide = false,
}: {
  children: React.ReactNode;
  className?: string;
  /** Use max-w-6xl (1200px) instead of reading width. */
  wide?: boolean;
}) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      initial={reduce === false ? { opacity: 0, y: 8 } : false}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
      className={cn(
        "mx-auto w-full px-4 sm:px-6",
        wide ? "max-w-[1200px]" : "max-w-[720px]",
        className,
      )}
    >
      {children}
    </motion.div>
  );
}

export function StaggerList({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const reduce = useReducedMotion();
  return (
    <motion.ul
      className={className}
      initial="hidden"
      animate="show"
      variants={{
        hidden: {},
        show: {
          transition: { staggerChildren: reduce ? 0 : 0.05 },
        },
      }}
    >
      {children}
    </motion.ul>
  );
}

export function StaggerItem({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const reduce = useReducedMotion();
  return (
    <motion.li
      className={className}
      variants={{
        hidden: reduce === false ? { opacity: 0, y: 8 } : { opacity: 1, y: 0 },
        show: { opacity: 1, y: 0 },
      }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
    >
      {children}
    </motion.li>
  );
}
