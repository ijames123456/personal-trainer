import { MAX_BYTES } from "./limits";
import { readInBodyText, refused } from "./read";
import type { ImportResult } from "./types";

/**
 * Decodes bytes, refusing anything that is not UTF-8. Without `fatal` a wrong
 * encoding turns into U+FFFD characters and the headers just stop matching.
 * @param bytes - the file content.
 * @returns the text, or undefined when it is not valid UTF-8.
 */
function decodeUtf8(bytes: ArrayBuffer): string | undefined {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return undefined;
  }
}

/**
 * Reads a picked file in the browser. Nothing is uploaded or stored.
 * @param file - the file from the file input.
 * @param now - current time in epoch milliseconds.
 * @returns the import result; it never rejects.
 */
export async function readInBodyFile(file: File, now: number): Promise<ImportResult> {
  // The size is known without reading, so a huge file never reaches memory.
  if (file.size > MAX_BYTES) return refused([{ code: "too_large" }]);
  let bytes: ArrayBuffer;
  try {
    bytes = await file.arrayBuffer();
  } catch {
    return refused([{ code: "read_failed" }]);
  }
  const text = decodeUtf8(bytes);
  return text === undefined ? refused([{ code: "not_utf8" }]) : readInBodyText(text, now);
}
