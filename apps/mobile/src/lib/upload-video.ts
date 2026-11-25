// Native video upload (iOS/Android).
//
// Uses the OS's own upload session (expo-file-system UploadTask) to PUT the original
// file to a Supabase signed upload URL. The file streams from disk, so a 1 GB video
// doesn't need to fit in memory, and on iOS the transfer keeps going if the creator
// switches apps. If the upload fails partway it restarts from zero; if that proves
// painful on cellular, swap this for a TUS (resumable) client like upload-video.web.ts.

import { File, UploadTask, UploadType } from 'expo-file-system';

import { supabase } from '@/lib/supabase';
import { type PickedVideo, type UploadHandle, VIDEO_BUCKET, videoPath } from '@/lib/video-common';

/** Uploads the video and resolves with its storage path. */
export function uploadVideo(
  collabId: string,
  video: PickedVideo,
  onProgress: (fraction: number) => void,
): UploadHandle {
  const controller = new AbortController();

  const promise = (async () => {
    const path = videoPath(collabId, video.fileName);
    const { data, error } = await supabase.storage
      .from(VIDEO_BUCKET)
      .createSignedUploadUrl(path);
    if (error) throw new Error(error.message);

    const task = new UploadTask(new File(video.uri), data.signedUrl, {
      httpMethod: 'PUT',
      uploadType: UploadType.BINARY_CONTENT,
      mimeType: video.mimeType,
      headers: { 'Content-Type': video.mimeType, 'x-upsert': 'false' },
      sessionType: 'background',
      signal: controller.signal,
      onProgress: ({ bytesSent, totalBytes }) => {
        // iOS can report these as BigInt (native Int64); mixing BigInt with ordinary
        // numbers throws, so convert before doing any math.
        const sent = Number(bytesSent);
        const total = Number(totalBytes);
        if (total > 0) onProgress(Math.min(sent / total, 1));
      },
    });

    const result = await task.uploadAsync();
    if (result.status < 200 || result.status >= 300) {
      throw new Error(`Upload failed (${result.status}): ${result.body.slice(0, 200)}`);
    }
    return path;
  })();

  return { promise, cancel: () => controller.abort() };
}
