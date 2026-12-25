/** Sending and opening a chat's cards (cards-protocol.ts), loaded when one is sent or opened. */
import { goto } from '$app/navigation';
import { resolve } from '$app/paths';
import { scriptOpenHref } from '#lib/features/friends/friend-links.ts';
import { storytellerGames } from '#lib/features/game/storyteller-games.ts';
import { searchableScripts } from '#lib/features/modes/script-choices.svelte.ts';
import { STORAGE_KEY, type StoredRoom } from '#lib/features/room/host-storage.ts';
import { roomJoinPath } from '#lib/features/room/join-link.ts';
import { lastingHash } from '#lib/features/scripts/share-codes.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { readStored } from '#lib/ui/stored.ts';
import type { NewCard, OpenedCard } from '#lib/core/protocol/messages/cards-protocol.ts';

/** An invite to the game this device is storytelling; undefined when it has no room. */
export async function inviteCard(): Promise<NewCard | undefined> {
	const code = readStored<StoredRoom>(STORAGE_KEY)?.code;
	if (!code) return undefined;
	const { all, ended } = await storytellerGames();
	const newest = all.filter((game) => !ended[game.gameId]).sort((a, b) => b.savedAt - a.savedAt)[0];
	return { kind: 'invite', target: code, title: newest?.scriptName || t('messages.card.game') };
}

/** The script picked in ScriptChooser, by its choice. */
export async function scriptCard(choice: string): Promise<NewCard | undefined> {
	const script = searchableScripts().find((option) => option.value === choice);
	if (!script?.json || !script.source) return undefined;
	const target = await lastingHash({ json: script.json, source: script.source });
	return { kind: 'script', target, title: script.label };
}

/** Goes where a card leads; false when its game has ended. */
export async function followCard(card: OpenedCard): Promise<boolean> {
	if ('closed' in card) return false;
	const { kind, target } = card;
	await goto(
		kind === 'script'
			? scriptOpenHref(target)
			: kind === 'invite'
				? roomJoinPath(target)
				: resolve('/workshop/[id]', { id: target })
	);
	return true;
}
