/**
 * Text that was too long when the limits came in (Trevor, 2026-12-26) and waits for its area's
 * turn: text-length.test.ts fails on anything that isn't here, and on anything here that is
 * short now. These lists only shrink; never add to them.
 */

/** Messages under a setting or a switch, or in a confirmation. */
export const LONG_IN_SLOTS_TODO: readonly string[] = [];

/** Every other message. */
export const LONG_MESSAGES_TODO: readonly string[] = [];

/** Text written outside the messages: how many long ones each file has. */
export const LONG_IN_FILES_TODO: Readonly<Record<string, number>> = {};
