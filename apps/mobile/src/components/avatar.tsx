import { Image } from 'expo-image';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import Svg, { Circle, ClipPath, Defs, Ellipse, G, Line, Path, Rect } from 'react-native-svg';

import { AvatarCropper } from '@/components/avatar-cropper';
import { Button } from '@/components/button';
import { LoadView } from '@/components/load-view';
import { Message } from '@/components/message';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { errorMessage, unwrap, useLoad } from '@/hooks/use-load';
import {
  AVATAR_BACKGROUNDS,
  AVATAR_FOREGROUNDS,
  AVATAR_PIXELS,
  type AvatarInfo,
  avatarUrl,
  cropAvatar,
  type PickedPhoto,
  pickAvatar,
  setAvatar,
} from '@/lib/avatar';
import { supabase } from '@/lib/supabase';

export type AvatarKind = 'creator' | 'restaurant';

/**
 * Someone's profile picture: their photo, or a generic one in their own random colors
 * (a person for creators, a restaurant building for restaurants).
 */
export function Avatar({
  info,
  kind,
  size = 48,
  name,
}: {
  info: AvatarInfo | null | undefined;
  kind: AvatarKind;
  size?: number;
  /** For screen readers: "Photo of …". */
  name?: string;
}) {
  const label = name ? `${kind === 'restaurant' ? 'Picture' : 'Photo'} of ${name}` : undefined;
  if (info?.avatar_path) {
    return (
      <Image
        source={{ uri: avatarUrl(info.avatar_path) }}
        style={{ width: size, height: size, borderRadius: size / 2 }}
        contentFit="cover"
        transition={150}
        accessibilityLabel={label}
      />
    );
  }
  const bg = AVATAR_BACKGROUNDS[info?.avatar_bg ?? 8] ?? AVATAR_BACKGROUNDS[8];
  const fg = AVATAR_FOREGROUNDS[info?.avatar_fg ?? 0] ?? AVATAR_FOREGROUNDS[0];
  return (
    <View accessible={!!label} accessibilityLabel={label} accessibilityRole="image">
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Circle cx={50} cy={50} r={50} fill={bg} />
        {kind === 'restaurant' ? <Building color={fg} /> : <Person color={fg} />}
      </Svg>
    </View>
  );
}

/** A head and shoulders, cut off by the circle's edge. */
function Person({ color }: { color: string }) {
  return (
    <>
      <Defs>
        <ClipPath id="avatar-circle">
          <Circle cx={50} cy={50} r={50} />
        </ClipPath>
      </Defs>
      <Circle cx={50} cy={39} r={17} fill={color} />
      <G clipPath="url(#avatar-circle)">
        <Ellipse cx={50} cy={95} rx={33} ry={29} fill={color} />
      </G>
    </>
  );
}

/** A small restaurant in outline: a fork-and-spoon sign over a roof, door and windows. */
function Building({ color }: { color: string }) {
  const stroke = { stroke: color, strokeWidth: 3, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
  return (
    <G fill="none" {...stroke}>
      {/* Sign with a fork and spoon, on a short post. */}
      <Rect x={38} y={14} width={24} height={19} rx={2} />
      <Line x1={45} y1={18} x2={45} y2={29} />
      <Path d="M42 18 V22 a3 3 0 0 0 6 0 V18" />
      <Ellipse cx={55} cy={21} rx={2.6} ry={3.6} />
      <Line x1={55} y1={24.6} x2={55} y2={29} />
      <Line x1={50} y1={33} x2={50} y2={39} />
      {/* Roof and awning. */}
      <Path d="M20 50 L27 39 H73 L80 50 Z" />
      <Path d="M40 50 v3 a3.3 3.3 0 0 0 6.6 0 a3.3 3.3 0 0 0 6.6 0 a3.3 3.3 0 0 0 6.6 0 v-3" />
      {/* Walls, door and arched windows. */}
      <Path d="M24 50 V76 H76 V50" />
      <Rect x={44} y={60} width={12} height={16} />
      <Path d="M29 70 V63 a4.5 4.5 0 0 1 9 0 V70 Z" />
      <Path d="M62 70 V63 a4.5 4.5 0 0 1 9 0 V70 Z" />
      <Line x1={17} y1={76} x2={83} y2={76} />
    </G>
  );
}

/**
 * The user's own picture with buttons to upload, change or remove a photo. Changes save
 * straight away.
 */
export function AvatarPicker({ userId, kind }: { userId: string; kind: AvatarKind }) {
  const { state, reload } = useLoad(async () => {
    return unwrap(
      await supabase
        .from('profiles')
        .select('avatar_path, avatar_bg, avatar_fg')
        .eq('id', userId)
        .single(),
    ) as AvatarInfo;
  }, [userId]);

  return (
    <LoadView state={state}>
      {(info) => <PickerBody userId={userId} kind={kind} info={info} onChanged={reload} />}
    </LoadView>
  );
}

function PickerBody({
  userId,
  kind,
  info,
  onChanged,
}: {
  userId: string;
  kind: AvatarKind;
  info: AvatarInfo;
  onChanged: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  // A photo picked and waiting in the cropper.
  const [cropping, setCropping] = useState<PickedPhoto | null>(null);

  async function choose() {
    setMessage(null);
    try {
      const photo = await pickAvatar();
      if (photo) setCropping(photo);
    } catch (error) {
      setMessage(errorMessage(error));
    }
  }

  async function upload(rect: Parameters<typeof cropAvatar>[1]) {
    if (!cropping) return;
    try {
      const photo = await cropAvatar(cropping, rect);
      setCropping(null);
      setBusy(true);
      await setAvatar(userId, info.avatar_path, photo);
      onChanged();
    } catch (error) {
      setCropping(null);
      setMessage(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setMessage(null);
    setBusy(true);
    try {
      await setAvatar(userId, info.avatar_path, null);
      onChanged();
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.picker}>
      <View style={styles.row}>
        <View>
          <Avatar info={info} kind={kind} size={88} />
          {busy ? (
            <View style={styles.busy}>
              <ActivityIndicator color="#fff" />
            </View>
          ) : null}
        </View>
        <View style={styles.buttons}>
          <Button
            label={info.avatar_path ? 'Change photo' : 'Upload a photo'}
            variant="secondary"
            disabled={busy}
            onPress={choose}
          />
          {info.avatar_path ? (
            <Button label="Remove photo" variant="secondary" disabled={busy} onPress={remove} />
          ) : null}
        </View>
      </View>
      <ThemedText type="small" themeColor="textSecondary">
        Optional. Make yourself stand out! Without one, you get a generic profile picture.
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        Square photos work best, at least {AVATAR_PIXELS} × {AVATAR_PIXELS} pixels (JPG or PNG,
        under 5 MB). You can move and zoom it to fit the circle after picking it.
      </ThemedText>
      {message ? <Message>{message}</Message> : null}
      {cropping ? (
        <AvatarCropper
          key={cropping.uri}
          photo={cropping}
          onCancel={() => setCropping(null)}
          onDone={upload}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  picker: {
    gap: Spacing.two,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  buttons: {
    flex: 1,
    gap: Spacing.two,
  },
  busy: {
    ...StyleSheet.absoluteFill,
    borderRadius: 999,
    backgroundColor: 'rgba(0,0,0,0.4)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
