import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

/** A soft light from above, and a little glow below. Also for odd shapes. */
const primaryLook =
  "bg-gradient-to-b from-[#4c14b3] to-[#390099] text-[#FFFFFF] shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_4px_12px_-4px_rgba(57,0,153,0.5)] transition-all hover:brightness-110 dark:from-[#7442e0] dark:to-[#5722c4]";

const buttonVariants = cva(
  // Slim to look at, but the unseen "after" part keeps it easy to tap
  "relative inline-flex select-none items-center justify-center whitespace-nowrap rounded-xl font-medium transition-all after:absolute after:inset-x-0 after:-inset-y-1 after:content-[''] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#390099] focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 active:scale-[0.97] dark:focus-visible:ring-[#b79cff] dark:focus-visible:ring-offset-0 [&_svg]:h-4 [&_svg]:w-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: primaryLook,
        green: primaryLook,
        danger:
          "bg-gradient-to-b from-[#f5104f] to-[#d6004a] text-[#FFFFFF] shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_4px_12px_-4px_rgba(255,0,84,0.5)] hover:brightness-95",
        outline:
          "border border-[#D1D5DB] bg-[#FFFFFF] text-[#000000] hover:bg-[#F8F9FA]",
        secondary:
          "border border-[#E5E7EB] bg-[#F8F9FA] text-[#000000] hover:bg-[#F1F5F9]",
        ghost: "bg-transparent text-[#000000] hover:bg-[#F8F9FA]",
      },
      size: {
        default: "min-h-[40px] gap-2 px-4 py-1.5 text-sm",
        lg: "min-h-[44px] gap-2 px-5 py-2 text-[15px]",
        sm: "min-h-[36px] gap-1.5 px-3.5 py-1 text-[13px]",
        icon: "h-10 w-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";

export { Button, buttonVariants, primaryLook };
