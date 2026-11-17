// Shared by upload-video.ts (native) and upload-video.web.ts.

export const VIDEO_BUCKET = 'collab-videos';

export type PickedVideo = {
  uri: string;
  fileName: string;
  mimeType: string;
  size: number | null;
};

export type UploadHandle = {
  /** Resolves with the storage path once the file is fully uploaded. */
  promise: Promise<string>;
  cancel: () => void;
};

export function videoPath(collabId: string, fileName: string) {
  const ext = fileName.includes('.') ? fileName.split('.').pop()!.toLowerCase() : 'mp4';
  const random = Math.random().toString(36).slice(2, 10);
  return `${collabId}/${Date.now()}-${random}.${ext}`;
}
