// Menu dish and comp list item photos (public bucket `menu-photos`, see migration 0010).

import * as ImagePicker from 'expo-image-picker';

import { readFileBytes } from '@/lib/read-file';
import { supabase } from '@/lib/supabase';

export const MENU_PHOTO_BUCKET = 'menu-photos';

/** Allergens restaurants can tick (the 9 major US food allergens). */
export const ALLERGENS = [
  'Milk',
  'Eggs',
  'Fish',
  'Shellfish',
  'Tree nuts',
  'Peanuts',
  'Wheat',
  'Soy',
  'Sesame',
] as const;

export function menuPhotoUrl(path: string) {
  return supabase.storage.from(MENU_PHOTO_BUCKET).getPublicUrl(path).data.publicUrl;
}

/** Lets the restaurant pick and crop a photo. Resolves null if they cancel. */
export async function pickMenuPhoto() {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect: [4, 3],
    // Plenty for a phone screen, and keeps uploads small.
    quality: 0.7,
  });
  if (result.canceled) return null;
  const asset = result.assets[0];
  return { uri: asset.uri, mimeType: asset.mimeType ?? 'image/jpeg' };
}

/** Uploads a picked photo to the restaurant's folder and returns its storage path. */
export async function uploadMenuPhoto(restaurantId: string, photo: { uri: string; mimeType: string }) {
  const ext = photo.mimeType.split('/')[1]?.replace('jpeg', 'jpg') || 'jpg';
  const random = Math.random().toString(36).slice(2, 10);
  const path = `${restaurantId}/${Date.now()}-${random}.${ext}`;
  const bytes = await readFileBytes(photo.uri);
  const { error } = await supabase.storage
    .from(MENU_PHOTO_BUCKET)
    .upload(path, bytes, { contentType: photo.mimeType, upsert: false });
  if (error) throw new Error(error.message);
  return path;
}
