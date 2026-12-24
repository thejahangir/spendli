"use client";

import { useEffect, useRef, useState } from "react";
import { BarChart3, Lock, LogOut, User } from "lucide-react";
import type { Profile } from "@/types/database";
import { ChangePasswordModal } from "@/components/change-password-modal";

interface UserAvatarMenuProps {
  profile: Profile;
  onOpenProfile: () => void;
  onOpenReports: () => void;
  onSignOut: () => void;
}

export function UserAvatarMenu({
  profile,
  onOpenProfile,
  onOpenReports,
  onSignOut,
}: UserAvatarMenuProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const initial = (profile.full_name || "F").trim().charAt(0).toUpperCase();

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setMenuOpen(false);
      }
    }
    function handleEscape(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setMenuOpen(false);
      }
    }
    if (menuOpen) {
      document.addEventListener("mousedown", handleOutsideClick);
      document.addEventListener("keydown", handleEscape);
    }
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [menuOpen]);

  return (
    <>
      <div ref={containerRef} className="relative">
        <button
          type="button"
          onClick={() => setMenuOpen((prev) => !prev)}
          aria-label="Open account menu"
          aria-expanded={menuOpen}
          className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-[#919EAB]/25 bg-[#FFFFFF] p-0.5 transition-shadow hover:shadow-sm"
        >
          {profile.avatar_url ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={profile.avatar_url}
              referrerPolicy="no-referrer"
              alt={profile.full_name}
              className="h-10 w-10 rounded-full object-cover"
            />
          ) : (
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#390099] text-base font-medium text-[#FFFFFF]">
              {initial}
            </span>
          )}
        </button>

        <div
          aria-hidden={!menuOpen}
          className={`absolute right-0 z-50 mt-2 w-60 origin-top-right overflow-hidden rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] text-[#000000] shadow-xl transition-all duration-200 ease-out ${
            menuOpen
              ? "pointer-events-auto translate-y-0 scale-100 opacity-100"
              : "pointer-events-none -translate-y-2 scale-95 opacity-0"
          }`}
        >
          <div className="border-b border-[#E5E7EB] px-4 py-3">
            <p className="truncate text-sm font-medium text-[#000000]">
              {profile.full_name || "Family Member"}
            </p>
            {profile.phone_number && (
              <p className="truncate text-xs font-normal text-[#000000]">
                {profile.phone_number}
              </p>
            )}
          </div>

          <div className="space-y-1 p-1.5">
            <button
              type="button"
              tabIndex={menuOpen ? 0 : -1}
              onClick={() => {
                setMenuOpen(false);
                onOpenProfile();
              }}
              className="flex min-h-[48px] w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm font-medium text-[#000000] transition-colors hover:bg-[#F8F9FA]"
            >
              <User className="h-4 w-4 text-[#390099]" />
              My Profile
            </button>

            <button
              type="button"
              tabIndex={menuOpen ? 0 : -1}
              onClick={() => {
                setMenuOpen(false);
                onOpenReports();
              }}
              className="flex min-h-[48px] w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm font-medium text-[#000000] transition-colors hover:bg-[#F8F9FA]"
            >
              <BarChart3 className="h-4 w-4 text-[#9e0059]" />
              Month Wise Summary
            </button>

            <button
              type="button"
              tabIndex={menuOpen ? 0 : -1}
              onClick={() => {
                setMenuOpen(false);
                setPasswordOpen(true);
              }}
              className="flex min-h-[48px] w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm font-medium text-[#000000] transition-colors hover:bg-[#F8F9FA]"
            >
              <Lock className="h-4 w-4 text-[#390099]" />
              Change Password
            </button>

            <div className="my-1 border-t border-[#E5E7EB]" />

            <button
              type="button"
              tabIndex={menuOpen ? 0 : -1}
              onClick={() => {
                setMenuOpen(false);
                onSignOut();
              }}
              className="flex min-h-[48px] w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm font-medium text-[#ff0054] transition-colors hover:bg-[#ff0054]/10"
            >
              <LogOut className="h-4 w-4" />
              Log Out
            </button>
          </div>
        </div>
      </div>

      <ChangePasswordModal
        open={passwordOpen}
        onOpenChange={setPasswordOpen}
      />
    </>
  );
}
