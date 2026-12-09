// Reads a picked file's contents in the browser (the picker returns a blob: or data: URL).

export async function readFileBytes(uri: string): Promise<ArrayBuffer> {
  const response = await fetch(uri);
  return response.arrayBuffer();
}
