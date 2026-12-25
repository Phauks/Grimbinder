import { withoutReactionsOf, type ChatLine } from '#lib/core/sync/chat-lines.ts';

/**
 * `lines` without what the people in `blocked` wrote and how they reacted: someone you block
 * stays in the chats you share with others, and you don't see them there. The Worker leaves
 * them out of what it sends, and the app out of what arrives as it is written.
 */
export function withoutBlocked(
	lines: readonly ChatLine[],
	blocked: ReadonlySet<string>
): ChatLine[] {
	if (!blocked.size) return [...lines];
	return lines
		.filter((line) => !blocked.has(line.from))
		.map((line) => withoutReactionsOf(line, blocked));
}
