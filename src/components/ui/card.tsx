import * as React from "react";
import { cn } from "@/lib/utils";

/** The very light colour behind a card. Use the same one as its icon. */
const TINTS = {
  purple: "tint-purple",
  pink: "tint-pink",
  blue: "tint-blue",
  orange: "tint-orange",
  green: "tint-green",
  red: "tint-red",
};

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  tint?: keyof typeof TINTS;
}

const Card = React.forwardRef<HTMLDivElement, CardProps>(
  ({ className, tint = "purple", ...props }, ref) => (
    <div
      ref={ref}
      className={cn(
        "rounded-[22px] border border-[#E6EAF0] bg-[#FFFFFF] text-[#000000] shadow-[0_2px_12px_-2px_rgba(15,23,42,0.05),0_1px_3px_rgba(15,23,42,0.03)] transition-shadow",
        TINTS[tint],
        className
      )}
      {...props}
    />
  )
);
Card.displayName = "Card";

const CardHeader = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, ...props }, ref) => (
  <div
    ref={ref}
    className={cn("flex flex-col space-y-1 p-5 sm:p-6", className)}
    {...props}
  />
));
CardHeader.displayName = "CardHeader";

const CardTitle = React.forwardRef<
  HTMLHeadingElement,
  React.HTMLAttributes<HTMLHeadingElement>
>(({ className, ...props }, ref) => (
  <h3
    ref={ref}
    className={cn(
      "text-base font-medium leading-snug tracking-tight text-[#000000]",
      className
    )}
    {...props}
  />
));
CardTitle.displayName = "CardTitle";

const CardContent = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, ...props }, ref) => (
  <div
    ref={ref}
    className={cn("p-5 pt-0 sm:p-6 sm:pt-0", className)}
    {...props}
  />
));
CardContent.displayName = "CardContent";

export { Card, CardHeader, CardTitle, CardContent };
