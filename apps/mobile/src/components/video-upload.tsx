import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Message } from '@/components/message';
import { ThemedText } from '@/components/themed-text';
import { errorMessage } from '@/hooks/use-load';
import { rpc } from '@/lib/supabase';
import { uploadVideo } from '@/lib/upload-video';
import type { PickedVideo, UploadHandle } from '@/lib/video-common';

const MAX_BYTES = 2 * 1024 * 1024 * 1024; // Matches the storage bucket limit.

function formatSize(bytes: number | null) {
  if (!bytes) return '';
  return bytes > 1e9 ? `${(bytes / 1e9).toFixed(2)} GB` : `${Math.round(bytes / 1e6)} MB`;
}

/** Pick the final video and upload it, original quality, then mark it delivered. */
export function VideoUpload({ collabId, onDelivered }: { collabId: string; onDelivered: () => void }) {
  const [video, setVideo] = useState<PickedVideo | null>(null);
  const [disclosed, setDisclosed] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [handle, setHandle] = useState<UploadHandle | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function pick() {
    setMessage(null);
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['videos'],
      // Hand over the original file, not a re-encoded copy.
      preferredAssetRepresentationMode:
        ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Current,
      videoExportPreset: ImagePicker.VideoExportPreset.Passthrough,
      quality: 1,
    });
    if (result.canceled) return;
    const asset = result.assets[0];
    // Native sizes can arrive as BigInt; keep everything an ordinary number.
    const size = asset.fileSize != null ? Number(asset.fileSize) : null;
    if (size && size > MAX_BYTES) {
      setMessage('That file is over 2 GB. Export a smaller version and try again.');
      return;
    }
    setVideo({
      uri: asset.uri,
      fileName: asset.fileName ?? 'video.mp4',
      mimeType: asset.mimeType ?? 'video/mp4',
      size,
    });
  }

  async function upload() {
    if (!video) return;
    setMessage(null);
    setProgress(0);
    const next = uploadVideo(collabId, video, setProgress);
    setHandle(next);
    try {
      const path = await next.promise;
      await rpc('submit_video', {
        collab: collabId,
        path,
        original_file_name: video.fileName,
        file_size_bytes: video.size,
        file_mime_type: video.mimeType,
      });
      onDelivered();
    } catch (error) {
      setMessage(errorMessage(error));
      setProgress(null);
    } finally {
      setHandle(null);
    }
  }

  const uploading = progress !== null;

  return (
    <Card>
      <ThemedText type="smallBold">Deliver your video</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        Upload the final, full-quality file. The restaurant can approve it or ask for one
        revision.
      </ThemedText>

      {video ? (
        <ThemedText type="small">
          {video.fileName} {formatSize(video.size)}
        </ThemedText>
      ) : null}

      {!uploading ? (
        <Button
          label={video ? 'Choose a different video' : 'Choose video'}
          variant="secondary"
          onPress={pick}
        />
      ) : null}

      {video ? (
        <>
          <ThemedText type="small" themeColor="textSecondary">
            Heads up: a free meal for content counts as a sponsorship under US (FTC) rules. If you
            post this on your own account, label it, for example #ad or &quot;gifted&quot;. This is
            a reminder, not legal advice.
          </ThemedText>
          <Button
            label={disclosed ? '✓ Got it' : "Got it, I'll disclose it"}
            variant={disclosed ? 'primary' : 'secondary'}
            disabled={uploading}
            onPress={() => setDisclosed((d) => !d)}
          />
        </>
      ) : null}

      {uploading ? (
        <>
          <ThemedText type="smallBold">Uploading… {Math.round((progress ?? 0) * 100)}%</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            You can switch apps, but don&apos;t close this one until it finishes.
          </ThemedText>
          {handle ? <Button label="Cancel upload" variant="secondary" onPress={handle.cancel} /> : null}
        </>
      ) : (
        <Button label="Upload and deliver" disabled={!video || !disclosed} onPress={upload} />
      )}
      {message ? <Message>{message}</Message> : null}
    </Card>
  );
}
