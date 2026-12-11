import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg font-medium transition-all duration-150 disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas active:translate-y-[0.5px] [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary:
          "bg-primary text-white shadow-[0_1px_0_0_rgba(255,255,255,0.12)_inset,0_8px_20px_-8px_rgba(124,108,255,0.7)] hover:bg-primary-deep",
        secondary:
          "bg-surface2 text-ink border border-line hover:border-[#333b4d] hover:bg-surface3",
        outline:
          "bg-transparent text-ink-soft border border-line hover:bg-surface2 hover:text-ink",
        ghost: "bg-transparent text-ink-soft hover:bg-surface2 hover:text-ink",
        danger:
          "bg-danger/90 text-[#1a0707] font-semibold hover:bg-danger",
        success:
          "bg-success/90 text-[#04160f] font-semibold hover:bg-success",
        cyan: "bg-cyan/90 text-[#04151a] font-semibold hover:bg-cyan",
        link: "bg-transparent text-primary-soft underline-offset-4 hover:underline p-0 h-auto",
      },
      size: {
        sm: "h-8 px-3 text-[12.5px] [&_svg]:size-3.5",
        md: "h-9.5 px-3.5 text-[13px] [&_svg]:size-4",
        lg: "h-11 px-5 text-sm [&_svg]:size-4.5",
        icon: "h-9 w-9 [&_svg]:size-4",
        iconSm: "h-7 w-7 rounded-md [&_svg]:size-3.5",
      },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  loading?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, loading, children, disabled, ...props }, ref) => (
    <button
      ref={ref}
      className={cn(buttonVariants({ variant, size }), className)}
      disabled={disabled || loading}
      {...props}
    >
      {loading ? <Loader2 className="animate-spin" /> : null}
      {children}
    </button>
  ),
);
Button.displayName = "Button";

export { buttonVariants };
