/**
 * What the + beside a chat's field sends (Trevor picked the mockup, 2026-12-22): a script, an
 * invite to your live game, or a Workshop item, shown as a card with Open or Join. A card is a
 * line whose text is its name. Where it leads stays on the server until someone in the chat
 * opens it, so a room's code is in no list of messages, and a long script only goes out once.
 */
import type { ChatCard } from '#lib/core/sync/chat-lines.ts';
import { normaliseRoomCode } from '#lib/core/sync/room-code.ts';
import { isItemId } from '#lib/core/workshop/item-id.ts';
import {
	isLastingHash,
	MAX_SCRIPT_HASH,
	MAX_SCRIPT_NAME
} from '#lib/core/protocol/friends/friend-scripts-protocol.ts';
import { INVITE_TTL_MS } from '#lib/core/protocol/friends/friends-protocol.ts';

/** What a card leads to: a script's lasting share hash, a room's code, or a Workshop item's id. */
export interface CardTarget {
	kind: ChatCard;
	target: string;
}

/** A card to send, with its name. */
export interface NewCard extends CardTarget {
	title: string;
}

/** `open-card`'s answer; `closed`: the room it invites to is gone. */
export type OpenedCard = CardTarget | { closed: true };

/** The largest request that may carry a card; the rest are words. */
export const MAX_CARD_REQUEST = MAX_SCRIPT_HASH + 8192;

/** Whether an invite sent at `at` is too old to join, as one on Friends is. */
export const inviteOver = (at: number, now: number): boolean => at <= now - INVITE_TTL_MS;

const TARGETS: Record<ChatCard, (target: string) => string | undefined> = {
	script: (hash) => (isLastingHash(hash) ? hash : undefined),
	invite: (code) => normaliseRoomCode(code) ?? undefined,
	workshop: (id) => (isItemId(id) ? id : undefined)
};

/** A card from a request body, its name on one line and cut short; undefined when it isn't one. */
export function readCard(value: unknown): NewCard | undefined {
	if (typeof value !== 'object' || value === null) return undefined;
	const { kind, target, title } = value as Record<string, unknown>;
	if (typeof kind !== 'string' || !Object.hasOwn(TARGETS, kind)) return undefined;
	if (typeof target !== 'string' || typeof title !== 'string') return undefined;
	const to = TARGETS[kind as ChatCard](target);
	const name = title.replace(/\s+/g, ' ').trim().slice(0, MAX_SCRIPT_NAME).trim();
	return to && name ? { kind: kind as ChatCard, target: to, title: name } : undefined;
}
