import * as React from "react";
import { cn } from "@/lib/utils";

const Input = React.forwardRef<HTMLInputElement, React.ComponentProps<"input">>(
  ({ className, type, ...props }, ref) => {
    return (
      <input
        type={type}
        className={cn(
          "flex min-h-[48px] w-full rounded-xl border border-[#D1D5DB] bg-[#FFFFFF] px-4 py-2.5 text-base font-normal text-[#000000] placeholder:text-[#000000]/45 transition-colors focus-visible:border-[#1e96fc] focus-visible:ring-2 focus-visible:ring-[#1e96fc]/20 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50",
          className
        )}
        ref={ref}
        {...props}
      />
    );
  }
);
Input.displayName = "Input";

export { Input };
