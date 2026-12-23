/**
 * What the Storyteller's device offers its open room beside the game, kept in step by effects:
 * the character art it shows (Trevor, 2026-12-17: offered to phones, art/room-offer.ts), the
 * sound packs the game's moments play (Trevor, 2026-12-22, sound/room-offer.svelte.ts) and the
 * Workshop items the game uses (core/sync/room-needs.ts), so phones can ask their players. The
 * nomination clock its board shows goes up too (core/sync/room-clock.ts), for the shared look.
 */
import type { Game } from '#lib/core/model/index.ts';
import type { RoomNeed } from '#lib/core/sync/room-needs.ts';
import type { ClientMessage } from '#lib/core/sync/room-protocol.ts';
import { characterArt } from '#lib/features/art/art-packs.svelte.ts';
import { offerArt } from '#lib/features/art/room-offer.ts';
import { gameRules } from '#lib/features/modes/game-rules.svelte.ts';
import { nominationClocks } from '#lib/features/nomination-clock/nomination-clocks.svelte.ts';
import { uploadClock } from '#lib/features/nomination-clock/room-clock.svelte.ts';
import { offerSounds, roomSoundPacks } from '#lib/features/sound/room-offer.svelte.ts';
import { workshopItemOf } from '#lib/features/workshop/workshop-library.svelte.ts';
import { readStored } from '#lib/ui/stored.ts';
import { STORAGE_KEY, type StoredRoom } from './host-storage.ts';
import { roomNeedsOf, usedItems } from './room-needs-host.ts';

/**
 * Starts the effects (call it inside an effect root). `code` is the open room this device
 * hosts, or undefined while there is none; `send` passes a message on; `showClock` is told the
 * checksum of the board's clock once the room has it. Returns what sends the Workshop items
 * again, for a new connection.
 */
export function followOffers(
	game: () => Pick<Game, 'gameId' | 'rules' | 'script'>,
	code: () => string | undefined,
	send: (message: ClientMessage) => boolean,
	showClock: (uploaded: { code: string; hash: string } | undefined) => void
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
		const packs = roomSoundPacks().map((pack) => ({
			pack,
			listed: workshopItemOf('sound-pack', pack.id) !== undefined
		}));
		const open = room();
		if (!open) return;
		void offerSounds(open.code, open.key, packs, (named) =>
			send({ type: 'sound-packs', packs: named })
		);
	});
	$effect(() => {
		const clock = nominationClocks.active;
		const open = room();
		if (!clock || !open) return showClock(undefined);
		let current = true;
		void uploadClock(open.code, open.key, clock).then((hash) => {
			if (current && hash) showClock({ code: open.code, hash });
		});
		return () => (current = false);
	});
	$effect(() => {
		void gameRules.version;
		const open = game();
		const used = usedItems(open, open.script);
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
