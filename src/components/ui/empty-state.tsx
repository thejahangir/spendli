"use client";

import type { LucideIcon } from "lucide-react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  tone?: "blue" | "green";
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  actionLabel,
  onAction,
  tone = "blue",
}: EmptyStateProps) {
  const badgeClasses =
    tone === "green"
      ? "bg-[#008000]/10 text-[#008000]"
      : "bg-[#1e96fc]/10 text-[#1e96fc]";

  return (
    <Card className="border-dashed border-[#DFE3E8] bg-[#F8F9FA]">
      <CardContent className="flex flex-col items-center justify-center space-y-3 px-5 py-9 sm:pt-9 text-center">
        <div
          className={`flex h-12 w-12 items-center justify-center rounded-2xl ${badgeClasses}`}
        >
          <Icon className="h-6 w-6" />
        </div>
        <div className="max-w-sm space-y-1">
          <p className="text-base font-medium text-[#000000]">{title}</p>
          <p className="text-xs font-normal leading-relaxed text-[#000000]/70 sm:text-sm">
            {description}
          </p>
        </div>
        {actionLabel && onAction && (
          <Button
            type="button"
            variant={tone === "green" ? "green" : "default"}
            size="default"
            onClick={onAction}
            className="min-h-[44px]"
          >
            <Plus className="h-4 w-4" />
            {actionLabel}
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
