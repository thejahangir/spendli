import * as React from "react";
import { cn } from "@/lib/utils";

interface ProgressProps extends React.HTMLAttributes<HTMLDivElement> {
  value?: number;
  indicatorColor?: string;
}

const Progress = React.forwardRef<HTMLDivElement, ProgressProps>(
  ({ className, value = 0, indicatorColor = "#390099", ...props }, ref) => {
    const safeValue = Math.min(100, Math.max(0, value));
    return (
      <div
        ref={ref}
        className={cn(
          "relative h-2.5 w-full overflow-hidden rounded-full bg-[#EEF2F6] dark:bg-white/15",
          className
        )}
        {...props}
      >
        <div
          className="h-full rounded-full transition-all duration-300"
          style={{
            width: `${safeValue}%`,
            backgroundColor: indicatorColor,
          }}
        />
      </div>
    );
  }
);
Progress.displayName = "Progress";

export { Progress };
