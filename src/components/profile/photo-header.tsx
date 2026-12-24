"use client";

import { useRef, useState } from "react";
import { Camera, Images, Trash2 } from "lucide-react";
import { ErrorNote, useSaving } from "@/components/budgets/parts";
import { PhotoDialog } from "@/components/profile/photo-dialog";
import { Button } from "@/components/ui/button";
import { Collapse } from "@/components/ui/collapse";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { removePhoto } from "@/lib/profile-actions";
import type { Profile } from "@/types/database";

interface PhotoHeaderProps {
  profile: Profile;
  onRefresh: () => Promise<void>;
}

/** The coloured top of My Profile: the person, and their photo to tap */
export function PhotoHeader({ profile, onRefresh }: PhotoHeaderProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const choose = () => fileRef.current?.click();
  const name = profile.full_name.trim() || "Family Member";

  return (
    <div className="rounded-t-[21px] bg-gradient-to-br from-[#390099] via-[#9e0059] to-[#ff5400] p-5 text-[#FFFFFF] sm:px-6">
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          setFile(e.target.files?.[0] ?? null);
          // So the same photo can be chosen again
          e.target.value = "";
        }}
      />
      <button
        type="button"
        onClick={() => (profile.avatar_url ? setMenuOpen(true) : choose())}
        className="flex w-full items-center gap-4 rounded-2xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
      >
        <span className="relative shrink-0">
          {profile.avatar_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={profile.avatar_url}
              referrerPolicy="no-referrer"
              alt=""
              className="h-[88px] w-[88px] rounded-full object-cover ring-[3px] ring-white"
            />
          ) : (
            <span
              aria-hidden
              className="flex h-[88px] w-[88px] items-center justify-center rounded-full bg-white/20 text-4xl font-medium ring-[3px] ring-white"
            >
              {name.charAt(0).toUpperCase()}
            </span>
          )}
          <span className="absolute -bottom-0.5 -right-0.5 flex h-8 w-8 items-center justify-center rounded-full bg-white shadow-md">
            {/* Not a class, as the dark look would make it pale on white */}
            <Camera className="h-4 w-4" color="#390099" />
          </span>
        </span>
        <span className="min-w-0">
          <span className="line-clamp-2 break-words text-xl font-medium leading-tight">
            {name}
          </span>
          <span className="mt-1 block text-sm text-white/90">
            {profile.avatar_url ? "Tap to change photo" : "Tap to add a photo"}
          </span>
        </span>
      </button>

      {menuOpen && profile.avatar_url && (
        <PhotoMenu
          userId={profile.id}
          photo={profile.avatar_url}
          onChoose={() => {
            choose();
            setMenuOpen(false);
          }}
          onClose={() => setMenuOpen(false)}
          onRefresh={onRefresh}
        />
      )}
      {file && (
        <PhotoDialog
          userId={profile.id}
          file={file}
          onClose={() => setFile(null)}
          onRefresh={onRefresh}
        />
      )}
    </div>
  );
}

interface PhotoMenuProps {
  userId: string;
  photo: string;
  onChoose: () => void;
  onClose: () => void;
  onRefresh: () => Promise<void>;
}

/** The photo in full, with what can be done with it */
function PhotoMenu({
  userId,
  photo,
  onChoose,
  onClose,
  onRefresh,
}: PhotoMenuProps) {
  const [removing, setRemoving] = useState(false);
  const { saving, error, save } = useSaving(
    "Photo not removed. Check your internet and try again."
  );

  async function remove() {
    if (!(await save(() => removePhoto(userId)))) return;
    onClose();
    await onRefresh();
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !saving && onClose()}>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>Your photo</DialogTitle>
        </DialogHeader>
        <div className="mt-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={photo}
            referrerPolicy="no-referrer"
            alt="Your photo now"
            className="mx-auto mb-4 h-48 w-48 rounded-full object-cover"
          />
          <Collapse open={!removing}>
            <div className="space-y-2">
              <Button
                type="button"
                size="lg"
                className="w-full"
                onClick={onChoose}
              >
                <Images className="h-5 w-5" />
                Choose a New Photo
              </Button>
              <button
                type="button"
                onClick={() => setRemoving(true)}
                className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 text-sm font-medium text-[#ff0054]"
              >
                <Trash2 className="h-4 w-4" />
                Remove photo
              </button>
            </div>
          </Collapse>
          <Collapse open={removing}>
            <div className="space-y-3">
              <p className="text-center text-sm text-[#000000]">
                Remove it? Your family will see the first letter of your name
                instead.
              </p>
              <ErrorNote text={error} />
              <div className="grid grid-cols-2 gap-3">
                <Button
                  type="button"
                  variant="outline"
                  disabled={saving}
                  onClick={() => setRemoving(false)}
                >
                  Keep
                </Button>
                <Button
                  type="button"
                  variant="danger"
                  disabled={saving}
                  onClick={remove}
                >
                  {saving ? "Removing..." : "Remove"}
                </Button>
              </div>
            </div>
          </Collapse>
        </div>
      </DialogContent>
    </Dialog>
  );
}
