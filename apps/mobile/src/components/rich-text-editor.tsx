import { type ComponentRef, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button } from '@/components/button';
import { Message } from '@/components/message';
import { RichText } from '@/components/rich-text';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { isWebUrl } from '@/lib/links';
import { type Edit, insertLink, type Selection, toggleLines, wrapSelection } from '@/lib/rich-text';

type Tool = {
  label: string;
  /** Read by screen readers. */
  name: string;
  style?: object;
  run: (text: string, sel: Selection) => Edit;
};

const TOOLS: Tool[] = [
  { label: 'H1', name: 'Big heading', run: (t, s) => toggleLines(t, s, 'h1') },
  { label: 'H2', name: 'Small heading', run: (t, s) => toggleLines(t, s, 'h2') },
  {
    label: 'B',
    name: 'Bold',
    style: { fontWeight: '700' },
    run: (t, s) => wrapSelection(t, s, '**'),
  },
  {
    label: 'I',
    name: 'Italic',
    style: { fontStyle: 'italic' },
    run: (t, s) => wrapSelection(t, s, '*'),
  },
  {
    label: 'U',
    name: 'Underline',
    style: { textDecorationLine: 'underline' },
    run: (t, s) => wrapSelection(t, s, '++'),
  },
  {
    label: 'Highlight',
    name: 'Highlight',
    style: { backgroundColor: '#FFE58A', color: '#1B1B1B' },
    run: (t, s) => wrapSelection(t, s, '=='),
  },
  { label: '• List', name: 'Bulleted list', run: (t, s) => toggleLines(t, s, 'bullet') },
];

/**
 * A text box with a formatting toolbar: headings, bullet points, bold, italic, underline,
 * highlight and links. Select some text and tap a button, or tap a button and type.
 * Preview shows it the way the other person will see it.
 */
export function RichTextEditor({
  value,
  onChange,
  placeholder,
  maxLength,
}: {
  value: string;
  onChange: (text: string) => void;
  placeholder?: string;
  maxLength?: number;
}) {
  const theme = useTheme();
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const [sel, setSel] = useState<Selection>({ start: value.length, end: value.length });
  // Set right after a toolbar edit so the cursor lands in the right place, then released.
  const [forcedSel, setForcedSel] = useState<Selection | undefined>(undefined);
  const [preview, setPreview] = useState(false);
  const [linkUrl, setLinkUrl] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  function apply(edit: Edit) {
    if (maxLength && edit.text.length > maxLength) {
      setMessage(`That would go over the ${maxLength.toLocaleString('en-US')} character limit.`);
      return;
    }
    setMessage(null);
    onChange(edit.text);
    setSel(edit.selection);
    setForcedSel(edit.selection);
    setTimeout(() => input.current?.focus(), 0);
  }

  function addLink() {
    const raw = (linkUrl ?? '').trim();
    const url = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    if (!raw || !isWebUrl(url)) {
      setMessage('Enter a web address, like https://example.com');
      return;
    }
    setLinkUrl(null);
    apply(insertLink(value, sel, url));
  }

  return (
    <View style={styles.wrap}>
      <View style={styles.toolbar}>
        {TOOLS.map((tool) => (
          <ToolButton
            key={tool.name}
            label={tool.label}
            name={tool.name}
            labelStyle={tool.style}
            disabled={preview}
            onPress={() => apply(tool.run(value, sel))}
          />
        ))}
        <ToolButton
          label="Link"
          name="Add a link"
          labelStyle={{ color: theme.accent, textDecorationLine: 'underline' }}
          disabled={preview}
          onPress={() => setLinkUrl((u) => (u === null ? '' : null))}
        />
        <ToolButton
          label={preview ? 'Edit' : 'Preview'}
          name={preview ? 'Back to editing' : 'Preview'}
          active={preview}
          onPress={() => setPreview((p) => !p)}
        />
      </View>

      {linkUrl !== null && !preview ? (
        <View style={styles.linkRow}>
          <TextField
            placeholder="https://example.com"
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            value={linkUrl}
            onChangeText={setLinkUrl}
            onSubmitEditing={addLink}
            autoFocus
          />
          <ThemedText type="small" themeColor="textSecondary">
            The selected text becomes the link. With nothing selected, you can type the link text
            after.
          </ThemedText>
          <View style={styles.linkButtons}>
            <View style={styles.flex}>
              <Button label="Add link" onPress={addLink} />
            </View>
            <View style={styles.flex}>
              <Button label="Cancel" variant="secondary" onPress={() => setLinkUrl(null)} />
            </View>
          </View>
        </View>
      ) : null}

      {preview ? (
        <View style={[styles.box, styles.previewBox, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
          {value.trim() ? (
            <RichText text={value} />
          ) : (
            <ThemedText type="small" themeColor="textSecondary">
              Nothing written yet.
            </ThemedText>
          )}
        </View>
      ) : (
        <TextInput
          ref={input}
          multiline
          value={value}
          onChangeText={(text) => {
            setMessage(null);
            onChange(text);
          }}
          selection={forcedSel}
          onSelectionChange={(e) => {
            setSel(e.nativeEvent.selection);
            setForcedSel(undefined);
          }}
          placeholder={placeholder}
          placeholderTextColor={theme.textSecondary}
          maxLength={maxLength}
          style={[styles.box, { color: theme.text, backgroundColor: theme.backgroundElement, borderColor: theme.border }]}
        />
      )}

      {message ? <Message>{message}</Message> : null}
      {maxLength ? (
        <ThemedText type="small" themeColor="textSecondary">
          {value.length.toLocaleString('en-US')} / {maxLength.toLocaleString('en-US')} characters
        </ThemedText>
      ) : null}
    </View>
  );
}

function ToolButton({
  label,
  name,
  labelStyle,
  active,
  disabled,
  onPress,
}: {
  label: string;
  name: string;
  labelStyle?: object;
  active?: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={name}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.tool,
        { backgroundColor: active ? theme.text : theme.backgroundElement },
        (pressed || disabled) && styles.dimmed,
      ]}>
      <Text
        style={[styles.toolLabel, { color: active ? theme.background : theme.text }, labelStyle]}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: Spacing.two,
  },
  toolbar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.one,
  },
  tool: {
    minWidth: 40,
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.two + Spacing.one,
    borderRadius: Spacing.two,
    alignItems: 'center',
  },
  toolLabel: {
    fontSize: 14,
    paddingHorizontal: 2,
  },
  dimmed: {
    opacity: 0.5,
  },
  box: {
    minHeight: 160,
    borderWidth: 2,
    paddingVertical: Spacing.two + Spacing.one,
    paddingHorizontal: Spacing.three,
    borderRadius: Spacing.three,
    fontSize: 16,
    textAlignVertical: 'top',
  },
  previewBox: {
    minHeight: 160,
  },
  linkRow: {
    gap: Spacing.two,
  },
  linkButtons: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  flex: {
    flex: 1,
  },
});
