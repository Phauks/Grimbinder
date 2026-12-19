/**
 * What the Storyteller's device offers its open room beside the game, kept in step by effects:
 * the character art it shows (Trevor, 2026-12-17: offered to phones, art/room-offer.ts) and the
 * Workshop items the game uses (core/sync/room-needs.ts), so phones can ask their players.
 */
import type { Script } from '#lib/core/data/index.ts';
import type { GameId } from '#lib/core/model/index.ts';
import type { RoomNeed } from '#lib/core/sync/room-needs.ts';
import type { ClientMessage } from '#lib/core/sync/room-protocol.ts';
import { characterArt } from '#lib/features/art/art-packs.svelte.ts';
import { offerArt } from '#lib/features/art/room-offer.ts';
import { gameRules } from '#lib/features/modes/game-rules.svelte.ts';
import { workshopItemOf } from '#lib/features/workshop/workshop-library.svelte.ts';
import { readStored } from '#lib/ui/stored.ts';
import { STORAGE_KEY, type StoredRoom } from './host-storage.ts';
import { roomNeedsOf, usedItems } from './room-needs-host.ts';

/**
 * Starts the effects (call it inside an effect root). `code` is the open room this device
 * hosts, or undefined while there is none; `send` passes a message on. Returns what sends the
 * Workshop items again, for a new connection.
 */
export function followOffers(
	game: () => { gameId: GameId; script: Script },
	code: () => string | undefined,
	send: (message: ClientMessage) => boolean
): () => void {
	let needs: RoomNeed[] | undefined;
	/** The room this device hosts while it is open, with its key. */
	const room = () => {
		const open = code();
		const stored = readStored<StoredRoom>(STORAGE_KEY);
		return open && stored?.code === open ? stored : undefined;
	};
	$effect(() => {
		const pack = characterArt.active;
		const open = room();
		if (!open) return;
		const listed = pack !== undefined && workshopItemOf('art-pack', pack.id) !== undefined;
		void offerArt(open.code, open.key, pack, listed, (art) => send({ type: 'art', art }));
	});
	$effect(() => {
		void gameRules.version;
		const { gameId, script } = game();
		const used = usedItems(gameId, script);
		if (!room()) return;
		void roomNeedsOf(used).then((named) => {
			if (JSON.stringify(named) === JSON.stringify(needs ?? [])) return;
			needs = named;
			send({ type: 'needs', needs });
		});
	});
	return () => {
		if (needs) send({ type: 'needs', needs });
	};
}
