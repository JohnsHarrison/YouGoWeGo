// Web video upload: resumable (TUS) upload straight to Supabase Storage, in 6 MB chunks,
// so a dropped connection resumes instead of starting over.

import { Upload } from 'tus-js-client';

import { supabase, supabaseUrl } from '@/lib/supabase';
import { type PickedVideo, type UploadHandle, VIDEO_BUCKET, videoPath } from '@/lib/video-common';

// Supabase recommends the direct storage hostname for large uploads.
function resumableEndpoint() {
  const url = new URL(supabaseUrl);
  const ref = url.hostname.endsWith('.supabase.co') ? url.hostname.split('.')[0] : null;
  return ref
    ? `https://${ref}.storage.supabase.co/storage/v1/upload/resumable`
    : `${url.origin}/storage/v1/upload/resumable`;
}

export function uploadVideo(
  collabId: string,
  video: PickedVideo,
  onProgress: (fraction: number) => void,
): UploadHandle {
  let upload: Upload | null = null;
  let cancelled = false;
  let rejectUpload: ((error: Error) => void) | null = null;

  const promise = (async () => {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) throw new Error('Sign in again to upload.');

    const blob = await (await fetch(video.uri)).blob();
    const path = videoPath(collabId, video.fileName);
    if (cancelled) throw new Error('Upload cancelled.');

    return new Promise<string>((resolve, reject) => {
      rejectUpload = reject;
      upload = new Upload(blob, {
        endpoint: resumableEndpoint(),
        retryDelays: [0, 3000, 5000, 10000, 20000],
        headers: { authorization: `Bearer ${token}`, 'x-upsert': 'false' },
        uploadDataDuringCreation: true,
        removeFingerprintOnSuccess: true,
        metadata: {
          bucketName: VIDEO_BUCKET,
          objectName: path,
          contentType: video.mimeType,
          cacheControl: '3600',
        },
        chunkSize: 6 * 1024 * 1024, // Supabase requires exactly 6 MB chunks.
        onError: reject,
        onProgress: (sent, total) => total > 0 && onProgress(sent / total),
        onSuccess: () => resolve(path),
      });
      upload
        .findPreviousUploads()
        .then((previous) => {
          if (previous.length > 0) upload!.resumeFromPreviousUpload(previous[0]);
          upload!.start();
        })
        .catch(reject);
    });
  })();

  return {
    promise,
    cancel: () => {
      cancelled = true;
      upload?.abort();
      // tus's abort() never settles the promise, so settle it here.
      rejectUpload?.(new Error('Upload cancelled.'));
    },
  };
}
