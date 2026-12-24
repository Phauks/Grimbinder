/**
 * How a device finds out that its connection to a room died without closing, as when a phone
 * sleeps or changes from Wi-Fi to mobile data: it asks, and the room answers without waking
 * (worker/room-sockets.ts). Until it knows, it shows an old room and misses what is sent.
 */

/** What a device sends to ask, and what comes back: these exact words, matched as text. */
export const ROOM_PING = '{"type":"ping"}';
export const ROOM_PONG = '{"type":"pong"}';

/** Asked this often while the app is on the screen, which also measures the round trip. */
export const PING_EVERY_MS = 10_000;
/** Asked after this long without a word from the room, on the screen or not. */
export const PING_AFTER_MS = 20_000;
/** A connection with no word this long after asking is dead. */
export const PONG_WITHIN_MS = 5_000;
