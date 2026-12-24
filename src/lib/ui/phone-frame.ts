/**
 * A phone frame on the Test room page (features/test-room) is its own device: the page names
 * each frame's window with this prefix, and everything stored through stored.ts is kept under
 * that name, so each frame joins a room as its own player. Anywhere else keys are as given.
 */
export const PHONE_FRAME_PREFIX = 'grimbinder-phone-';
