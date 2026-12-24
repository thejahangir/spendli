"use client";

import type { Profile } from "@/types/database";
import { getAvatarTheme } from "@/lib/category-theme";
import { cn } from "@/lib/utils";

interface MemberAvatarProps {
  member?: Pick<Profile, "id" | "full_name" | "avatar_url"> | null;
  fallbackName?: string;
  colorIndex?: number;
  size?: "xs" | "sm" | "md";
  showName?: boolean;
  isCurrentUser?: boolean;
  className?: string;
}

const SIZE_MAP = {
  xs: "h-5 w-5 text-[10px]",
  sm: "h-7 w-7 text-xs",
  md: "h-9 w-9 text-sm",
};

function hashIndex(seed: string): number {
  let sum = 0;
  for (let i = 0; i < seed.length; i++) {
    sum = (sum * 31 + seed.charCodeAt(i)) % 997;
  }
  return sum;
}

export function MemberAvatar({
  member,
  fallbackName = "Family",
  colorIndex,
  size = "sm",
  showName = false,
  isCurrentUser = false,
  className,
}: MemberAvatarProps) {
  const rawName = isCurrentUser
    ? "You"
    : member?.full_name || fallbackName || "Family";
  const shortName = rawName.split(" ")[0];
  const initial = (member?.full_name || fallbackName || "F")
    .trim()
    .charAt(0)
    .toUpperCase();
  const idx =
    typeof colorIndex === "number"
      ? colorIndex
      : hashIndex(member?.id || rawName);
  const themeClass = getAvatarTheme(idx);

  return (
    <span className={cn("inline-flex items-center gap-1.5", className)}>
      {member?.avatar_url ? (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          src={member.avatar_url}
          referrerPolicy="no-referrer"
          alt={rawName}
          className={cn(
            "shrink-0 rounded-full object-cover ring-1 ring-[#DFE3E8]",
            SIZE_MAP[size]
          )}
        />
      ) : (
        <span
          className={cn(
            "inline-flex shrink-0 items-center justify-center rounded-full font-medium ring-1",
            SIZE_MAP[size],
            themeClass
          )}
        >
          {initial}
        </span>
      )}
      {showName && (
        <span className="truncate text-xs font-normal text-[#000000]/80">
          {shortName}
        </span>
      )}
    </span>
  );
}
