/**
 * Data-channel message encoding / decoding helpers.
 * All messages are JSON-encoded UTF-8 strings sent over LiveKit data channels.
 */

const encoder = new TextEncoder();
const decoder = new TextDecoder();

/** Encode a payload object to Uint8Array for publishData(). */
export function encode<T>(payload: T): Uint8Array {
  return encoder.encode(JSON.stringify(payload));
}

/** Decode a Uint8Array back to a typed payload. */
export function decode<T>(data: Uint8Array): T {
  return JSON.parse(decoder.decode(data)) as T;
}
