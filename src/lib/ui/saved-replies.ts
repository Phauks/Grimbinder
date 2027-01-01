/**
 * The Storyteller's saved replies (plan M233, Trevor picked it 2026-12-31): short answers kept
 * with the preferences, so they follow a signed-in account, over the field of every private chat
 * the Storyteller has (features/voice/chat/SavedReplies.svelte).
 */

/** As many as fit over the field of a phone's chat, with a few to scroll to. */
export const MAX_SAVED_REPLIES = 12;
/** A reply is a line, not a message (`MAX_CHAT_TEXT`). */
export const MAX_SAVED_REPLY = 100;

/** The replies worth keeping: trimmed, none empty, each once, up to the most there may be. */
export function cleanSavedReplies(replies: readonly string[]): string[] {
	const kept = replies.map((words) => words.trim().slice(0, MAX_SAVED_REPLY).trimEnd());
	return [...new Set(kept.filter(Boolean))].slice(0, MAX_SAVED_REPLIES);
}

/** The saved list, or null while the Storyteller hasn't made one of their own. */
export function parseSavedReplies(raw: unknown): string[] | null {
	if (!Array.isArray(raw)) return null;
	return cleanSavedReplies(raw.filter((words): words is string => typeof words === 'string'));
}

/**
 * The field once `reply` is pressed: in place of nothing or of another saved reply, and after
 * anything the Storyteller typed, which is never lost.
 */
export function withSavedReply(field: string, reply: string, saved: readonly string[]): string {
	const typed = field.trim();
	return !typed || saved.includes(typed) ? reply : `${typed} ${reply}`;
}
