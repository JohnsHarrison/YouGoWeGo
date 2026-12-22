// Profile photos (public bucket `avatars`, see migration 0018) and the colors of the
// generic picture shown when there's no photo.

import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Image as RNImage } from 'react-native';

import { unwrap } from '@/hooks/use-load';
import { readFileBytes } from '@/lib/read-file';
import { supabase } from '@/lib/supabase';

export const AVATAR_BUCKET = 'avatars';

/**
 * Circle colors, indexed by profiles.avatar_bg (0–9). All darker shades, so every icon
 * color below stands out on them.
 */
export const AVATAR_BACKGROUNDS = [
  '#C2410C', // orange
  '#1D4ED8', // blue
  '#047857', // green
  '#6D28D9', // violet
  '#B91C1C', // red
  '#0F766E', // teal
  '#BE185D', // pink
  '#4D7C0F', // olive
  '#374151', // slate
  '#92400E', // brown
] as const;

/** Icon colors, indexed by profiles.avatar_fg (0–5). All light. */
export const AVATAR_FOREGROUNDS = [
  '#FFFFFF', // white
  '#FDE68A', // pale yellow
  '#BFDBFE', // pale blue
  '#BBF7D0', // mint
  '#FBCFE8', // pale pink
  '#E5E7EB', // light grey
] as const;

/** What's needed to draw someone's picture. */
export type AvatarInfo = {
  avatar_path: string | null;
  avatar_bg: number;
  avatar_fg: number;
};

export function avatarUrl(path: string) {
  return supabase.storage.from(AVATAR_BUCKET).getPublicUrl(path).data.publicUrl;
}

/** Each user's picture details, by user id. Missing users are left out. */
export async function loadAvatars(ids: string[]) {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return {} as Record<string, AvatarInfo>;
  const rows = unwrap(
    await supabase
      .from('profiles')
      .select('id, avatar_path, avatar_bg, avatar_fg')
      .in('id', unique),
  ) as (AvatarInfo & { id: string })[];
  return Object.fromEntries(rows.map(({ id, ...info }) => [id, info])) as Record<
    string,
    AvatarInfo
  >;
}

/** Width and height of the saved photo, in pixels. Square; shown as a circle. */
export const AVATAR_PIXELS = 512;

export type PickedPhoto = { uri: string; width: number; height: number };

/**
 * Lets the user pick a photo. Resolves null if they cancel. Cropping happens next in the
 * app's own circle cropper (components/avatar-cropper.tsx), the same on phones and web.
 */
export async function pickAvatar(): Promise<PickedPhoto | null> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    quality: 1,
  });
  if (result.canceled) return null;
  const asset = result.assets[0];
  let { width, height } = asset;
  if (!width || !height) {
    ({ width, height } = await new Promise<{ width: number; height: number }>(
      (resolve, reject) =>
        RNImage.getSize(asset.uri, (w, h) => resolve({ width: w, height: h }), reject),
    ));
  }
  return { uri: asset.uri, width, height };
}

/** Cuts the chosen square (in the photo's own pixels) out and shrinks it for upload. */
export async function cropAvatar(
  photo: PickedPhoto,
  rect: { originX: number; originY: number; width: number; height: number },
) {
  const image = await ImageManipulator.manipulate(photo.uri)
    .crop(rect)
    .resize({ width: AVATAR_PIXELS, height: AVATAR_PIXELS })
    .renderAsync();
  const saved = await image.saveAsync({ compress: 0.85, format: SaveFormat.JPEG });
  return { uri: saved.uri, mimeType: 'image/jpeg' };
}

/**
 * Uploads a new photo to the user's folder, points their profile at it and deletes the
 * old one. Pass photo = null to go back to the generic picture. Returns the new path.
 */
export async function setAvatar(
  userId: string,
  oldPath: string | null,
  photo: { uri: string; mimeType: string } | null,
) {
  let path: string | null = null;
  if (photo) {
    const ext = photo.mimeType.split('/')[1]?.replace('jpeg', 'jpg') || 'jpg';
    path = `${userId}/${Date.now()}.${ext}`;
    const bytes = await readFileBytes(photo.uri);
    const { error } = await supabase.storage
      .from(AVATAR_BUCKET)
      .upload(path, bytes, { contentType: photo.mimeType, upsert: false });
    if (error) throw new Error(error.message);
  }
  unwrap(await supabase.from('profiles').update({ avatar_path: path }).eq('id', userId));
  // Cleanup only: the profile already points at the new photo.
  if (oldPath) await supabase.storage.from(AVATAR_BUCKET).remove([oldPath]);
  return path;
}
