/**
 * Packing and unpacking design content.
 *
 * A design is a tree of elements with a lot of repetition. Stored as separate
 * nodes, every autosave would write thousands of paths, and some backends drop
 * values the editor relies on (`undefined`, empty lists). So it is stored as one
 * string instead: JSON, gzipped, base64. That is roughly ten times smaller.
 */
const PREFIX = "gz1:";

async function toBytes(stream: ReadableStream<Uint8Array>): Promise<Uint8Array> {
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

function base64(bytes: Uint8Array): string {
  let text = "";
  // In chunks: String.fromCharCode with hundreds of thousands of arguments overflows.
  for (let i = 0; i < bytes.length; i += 0x8000) {
    text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(text);
}

export async function packPages(value: unknown): Promise<string> {
  const json = new Blob([JSON.stringify(value)]);
  const gz = json.stream().pipeThrough(new CompressionStream("gzip"));
  return PREFIX + base64(await toBytes(gz));
}

export async function unpackPages<T>(text: string): Promise<T> {
  if (!text.startsWith(PREFIX)) return JSON.parse(text) as T;
  const raw = atob(text.slice(PREFIX.length));
  const bytes = Uint8Array.from(raw, (c) => c.charCodeAt(0));
  const json = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
  return JSON.parse(new TextDecoder().decode(await toBytes(json))) as T;
}
