import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm sm:text-base font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#390099] focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 active:scale-[0.99]",
  {
    variants: {
      variant: {
        default:
          "bg-[#390099] text-[#FFFFFF] shadow-sm hover:bg-[#2a0073]",
        green:
          "bg-[#390099] text-[#FFFFFF] shadow-sm hover:bg-[#2a0073]",
        danger:
          "bg-[#ff0054] text-[#FFFFFF] shadow-sm hover:bg-[#9e0059]",
        outline:
          "border border-[#D1D5DB] bg-[#FFFFFF] text-[#000000] hover:bg-[#F8F9FA]",
        secondary:
          "border border-[#E5E7EB] bg-[#F8F9FA] text-[#000000] hover:bg-[#F1F5F9]",
        ghost: "bg-transparent text-[#000000] hover:bg-[#F8F9FA]",
      },
      size: {
        default: "min-h-[48px] px-5 py-2.5",
        lg: "min-h-[52px] px-6 py-3 text-base",
        sm: "min-h-[48px] px-4 py-2 text-sm",
        icon: "h-12 w-12",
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

export { Button, buttonVariants };
