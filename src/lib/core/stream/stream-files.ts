/**
 * Where the recordings' bucket keeps which rooms streamed an account (worker/stream-notes.ts):
 * an empty file for each, deleted after 30 days or with the account. Only the server reads it.
 */
export const streamedPrefix = (account: string) =>
	`stream/accounts/${encodeURIComponent(account)}/`;
export const streamedKey = (account: string, room: string) => `${streamedPrefix(account)}${room}`;
