import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Message } from '@/components/message';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { LocalVideoPreview } from '@/components/video-preview';
import { errorMessage } from '@/hooks/use-load';
import { rpc, supabase } from '@/lib/supabase';
import { uploadVideo } from '@/lib/upload-video';
import { type PickedVideo, type UploadHandle, VIDEO_BUCKET } from '@/lib/video-common';

const MAX_BYTES = 2 * 1024 * 1024 * 1024; // Matches the storage bucket limit.

function formatSize(bytes: number | null) {
  if (!bytes) return '';
  return bytes > 1e9 ? `${(bytes / 1e9).toFixed(2)} GB` : `${Math.round(bytes / 1e6)} MB`;
}

/**
 * Pick the final video and upload it, original quality, then mark it delivered.
 * With `replacing`, the new file takes the place of the video already delivered (allowed
 * until the restaurant reviews it) and the old file is deleted. With `withNote`, the creator
 * adds a note for the restaurant, e.g. what they couldn't change ("Deliver what I can").
 */
export function VideoUpload({
  collabId,
  onDelivered,
  replacing = false,
  withNote = false,
}: {
  collabId: string;
  onDelivered: () => void;
  replacing?: boolean;
  withNote?: boolean;
}) {
  const [note, setNote] = useState('');
  const [video, setVideo] = useState<PickedVideo | null>(null);
  // The disclosure reminder was already acknowledged on the first delivery.
  const [disclosed, setDisclosed] = useState(replacing);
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
      const args = {
        collab: collabId,
        path,
        original_file_name: video.fileName,
        file_size_bytes: video.size,
        file_mime_type: video.mimeType,
      };
      if (replacing) {
        const oldPath: string | null = await rpc('replace_video', args);
        // The database already points at the new file; removing the old one is cleanup,
        // so a failure here isn't shown to the creator.
        if (oldPath) await supabase.storage.from(VIDEO_BUCKET).remove([oldPath]);
      } else {
        await rpc('submit_video', withNote ? { ...args, note: note.trim() || null } : args);
      }
      setVideo(null);
      setProgress(null);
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
      <ThemedText type="smallBold">
        {replacing ? 'Replace your video' : 'Deliver your video'}
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {replacing
          ? 'Until the restaurant reviews it, you can swap in a different file. It replaces the one you uploaded.'
          : 'Upload the final, full-quality file. The restaurant can approve it or ask for one revision.'}
      </ThemedText>

      {video ? (
        <>
          <ThemedText type="small">
            {video.fileName} {formatSize(video.size)}
          </ThemedText>
          <LocalVideoPreview key={video.uri} uri={video.uri} />
        </>
      ) : null}

      {!uploading ? (
        <Button
          label={
            video ? 'Choose a different video' : replacing ? 'Choose a new video' : 'Choose video'
          }
          variant="secondary"
          onPress={pick}
        />
      ) : null}

      {video && !replacing ? (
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

      {withNote && !replacing ? (
        <TextField
          label="Note for the restaurant"
          placeholder="What you couldn't change, and why"
          multiline
          maxLength={1000}
          value={note}
          onChangeText={setNote}
        />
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
        <Button
          label={replacing ? 'Upload and replace' : 'Upload and deliver'}
          disabled={!video || !disclosed}
          onPress={upload}
        />
      )}
      {message ? <Message>{message}</Message> : null}
    </Card>
  );
}
