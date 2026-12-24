import { createClient as createPlainClient } from "@supabase/supabase-js";
import { authErrorText } from "@/lib/auth-errors";
import { FriendlyError } from "@/lib/budget-actions";
import { forgetOtherPhones } from "@/lib/native-notify";
import { loginKey } from "@/lib/login-id";
import { createClient } from "@/lib/supabase/client";
import type { Profile } from "@/types/database";

/** Saving for My Profile. Every function throws when it did not work. */

type ProfileChange = Partial<
  Pick<
    Profile,
    | "full_name"
    | "phone_number"
    | "avatar_url"
    | "sunday_brief_time"
    | "alerts_off"
  >
>;

export async function saveProfile(userId: string, change: ProfileChange) {
  const { data, error } = await createClient()
    .from("profiles")
    .update(change)
    .eq("id", userId)
    .select("id");
  if (error) throw error;
  if (!data?.length) throw new Error("Not saved");
}

/** A column from a later migration is not there yet */
export const isMissingColumn = (error: unknown) =>
  ["PGRST204", "42703"].includes((error as { code?: string })?.code ?? "");

const shrink = (photo: HTMLCanvasElement, size: number) => {
  const small = document.createElement("canvas");
  small.width = size;
  small.height = size;
  small.getContext("2d")?.drawImage(photo, 0, 0, size, size);
  return small.toDataURL("image/jpeg", 0.8);
};

/** Takes away old photos. A photo that stays behind does no harm. */
async function clearPhotos(userId: string, keep?: string) {
  const photos = createClient().storage.from("avatars");
  const { data } = await photos.list(userId);
  const old = (data ?? []).map((f) => f.name).filter((name) => name !== keep);
  if (old.length) await photos.remove(old.map((name) => `${userId}/${name}`));
}

export async function savePhoto(userId: string, photo: HTMLCanvasElement) {
  const blob = await new Promise<Blob | null>((done) =>
    photo.toBlob(done, "image/jpeg", 0.85)
  );
  if (!blob) throw new Error("No photo");
  const name = `avatar-${Date.now()}.jpg`;
  const photos = createClient().storage.from("avatars");
  const { error } = await photos.upload(`${userId}/${name}`, blob, {
    contentType: "image/jpeg",
  });
  // Without a place for photos, a small copy is kept with the profile itself
  const noPlace = error && /bucket/i.test(error.message);
  if (error && !noPlace) throw error;
  await saveProfile(userId, {
    avatar_url: noPlace
      ? shrink(photo, 160)
      : photos.getPublicUrl(`${userId}/${name}`).data.publicUrl,
  });
  if (!noPlace) await clearPhotos(userId, name).catch(() => {});
}

export async function removePhoto(userId: string) {
  await saveProfile(userId, { avatar_url: null });
  await clearPhotos(userId).catch(() => {});
}

/** Logs in on the side, so the real login of this phone is not touched */
export async function checkPassword(login: string, password: string) {
  const side = createPlainClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
        storageKey: "spendli-password-check",
      },
    }
  );
  const { error } = await side.auth.signInWithPassword({
    ...loginKey(login),
    password,
  });
  if (!error) {
    await side.auth.signOut({ scope: "local" }).catch(() => {});
    return;
  }
  throw new FriendlyError(
    error.code === "invalid_credentials"
      ? "Your current password is not right."
      : authErrorText(error)
  );
}

/** Also logs out every other phone, in case one is lost */
export async function saveNewPassword(password: string) {
  const { auth } = createClient();
  const { error } = await auth.updateUser({ password });
  if (error) throw new FriendlyError(authErrorText(error));
  await forgetOtherPhones().catch(() => {});
  const { error: othersError } = await auth.signOut({ scope: "others" });
  return { othersOut: !othersError };
}

/** Deletes all files in a folder. Throws when some of them stay. */
async function clearFolder(bucket: string, folder: string) {
  const files = createClient().storage.from(bucket);
  // Many more rounds than anyone has photos for, so it always ends
  for (let round = 0; round < 200; round++) {
    const { data, error } = await files.list(folder);
    if (error) throw error;
    const paths = data.filter((f) => f.id).map((f) => `${folder}/${f.name}`);
    if (!paths.length) return;
    const { data: gone, error: stayed } = await files.remove(paths);
    if (stayed) throw stayed;
    if (!gone.length) throw new Error("Photos not deleted");
  }
}

/** The account and everything this person added. Cannot be undone. */
export async function deleteMyAccount(
  userId: string,
  login: string,
  /** Null for people who only use Google */
  password: string | null
) {
  if (password !== null) await checkPassword(login, password);
  const db = createClient();

  // Photos go first, so be sure that the rest can follow
  const { error: notReady } = await db.rpc("delete_my_account", {
    p_check: true,
  });
  if (notReady) {
    // The function from migration 017 is missing
    throw ["PGRST202", "42883"].includes(notReady.code)
      ? new FriendlyError(
          "This page is being updated. Deleting your account will work a little later."
        )
      : notReady;
  }

  await clearFolder("avatars", userId);
  // One folder for each family this person has been in
  const { data: homes, error: homesError } = await db.storage
    .from("receipts")
    .list("", { limit: 1000 });
  if (homesError) throw homesError;
  for (const home of homes) {
    await clearFolder("receipts", `${home.name}/${userId}`);
  }

  const { error } = await db.rpc("delete_my_account", { p_check: false });
  if (error) throw error;
}
