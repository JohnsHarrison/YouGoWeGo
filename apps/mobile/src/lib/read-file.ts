// Reads a picked file's contents on iOS/Android. See read-file.web.ts for the browser.

import { File } from 'expo-file-system';

export function readFileBytes(uri: string): Promise<ArrayBuffer> {
  return new File(uri).arrayBuffer();
}
