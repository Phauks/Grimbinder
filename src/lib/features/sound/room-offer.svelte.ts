/**
 * Puts the sound packs the game's moments play in this Storyteller's open room (Trevor,
 * 2026-12-22), so the devices there play the packs' own recordings: each pack's file goes up
 * once per room, then the room is told which it has (core/sync/room-sound-packs.ts).
 */
import { tick } from 'svelte';
import { sha256Hex } from '#lib/core/codes/hash.ts';
import { parsePackSoundId, soundPackText, type SoundPack } from '#lib/core/sound/sound-pack.ts';
import type { FileSource } from '#lib/core/sync/room-art.ts';
import type { SoundFor, TownSoundCommand } from '#lib/core/sync/room-sound.ts';
import {
	MAX_ROOM_SOUND_PACK_BYTES,
	MAX_ROOM_SOUND_PACKS,
	ownSoundFacts,
	packsPlayed,
	roomSoundPackPath,
	type RoomSoundPack
} from '#lib/core/sync/room-sound-packs.ts';
import { uploadRoomFile } from '#lib/features/room/room-file.ts';
import { preferences } from '#lib/ui/preferences.svelte.ts';
import { soundPacks } from './sound-packs.svelte.ts';

/** Packs no moment plays, but the Storyteller played from the pane's Sounds. */
let played = $state.raw<readonly string[]>([]);

/** The packs the room needs now: the moments' and music, then any played from the pane. */
export function roomSoundPacks(): SoundPack[] {
	const { momentSounds, ambienceOn, dayAmbience, nightAmbience } = preferences.current;
	const moments = packsPlayed(momentSounds, ambienceOn ? [dayAmbience, nightAmbience] : []);
	return [...moments, ...played.filter((id) => !moments.includes(id))]
		.flatMap((id) => soundPacks.packs.find((pack) => pack.id === id) ?? [])
		.slice(0, MAX_ROOM_SOUND_PACKS);
}

/** What the room was last told it has. */
let offered: { code: string; packs: readonly RoomSoundPack[] } | undefined;
let working: Promise<void> = Promise.resolve();

/**
 * Brings the room `code` to `packs`, one change after another. A pack not everyone
 * can get on the Workshop goes with the facts a player sees before trusting it. `send` passes
 * the room message on; it is false while the room isn't connected.
 */
export function offerSounds(
	code: string,
	key: string,
	packs: readonly { pack: SoundPack; source: FileSource }[],
	send: (packs: RoomSoundPack[]) => boolean
): Promise<void> {
	working = working.then(() => bring(code, key, packs, send)).catch(() => undefined);
	return working;
}

async function bring(
	code: string,
	key: string,
	packs: readonly { pack: SoundPack; source: FileSource }[],
	send: (packs: RoomSoundPack[]) => boolean
): Promise<void> {
	const had = offered?.code === code ? offered.packs : [];
	const files = await Promise.all(
		packs.map(async ({ pack, source }) => {
			const bytes = new TextEncoder().encode(soundPackText(pack));
			const named: RoomSoundPack = { hash: await sha256Hex(bytes), id: pack.id, name: pack.name };
			if (source !== 'workshop') {
				named.own = ownSoundFacts(pack, bytes.length);
				if (source === 'bought') named.own.paid = true;
			}
			return { named, bytes };
		})
	);
	const fits = files.filter(({ bytes }) => bytes.length <= MAX_ROOM_SOUND_PACK_BYTES);
	const inRoom = (pack: RoomSoundPack) => had.some((p) => p.hash === pack.hash);
	const there = fits.filter(({ named }) => inRoom(named)).map(({ named }) => named);
	const tell = () => {
		if (offered?.code === code && JSON.stringify(offered.packs) === JSON.stringify(there)) return;
		if (send([...there])) offered = { code, packs: [...there] };
	};
	// Each is named as soon as it is up: the room keeps no file it isn't told of for long.
	for (const { named, bytes } of fits) {
		if (inRoom(named)) continue;
		if (!(await uploadRoomFile(roomSoundPackPath(code, named.hash), key, bytes))) continue;
		there.push(named);
		tell();
	}
	tell();
}

/** How long a moment's sound waits for its pack to reach the room, and one from the pane. */
const MOMENT_WAIT_MS = 3000;
const PLAYED_WAIT_MS = 15_000;

type Send = (command: TownSoundCommand, who?: SoundFor) => boolean;

/**
 * `send`, but a pack's sound waits until the room has its pack, unless another sound is played
 * or stopped meanwhile. Anything else goes at once.
 */
export function whenOffered(send: Send): Send {
	let latest = 0;
	return (command, who) => {
		// A sound that waits for the one before (`after`) doesn't end it.
		const turn = command.command === 'play' && command.after ? latest : ++latest;
		const pack = command.command === 'play' ? parsePackSoundId(command.id)?.pack : undefined;
		// A nomination clock's sounds are in the clock, which the room has already.
		const there = pack === soundPacks.clock?.id || offered?.packs.some((p) => p.id === pack);
		if (!pack || command.command !== 'play' || there) return send(command, who);
		if (!roomSoundPacks().some((p) => p.id === pack)) played = [...played, pack];
		const most = command.moment ? MOMENT_WAIT_MS : PLAYED_WAIT_MS;
		void Promise.race([
			// The room's offer follows `played` in an effect.
			tick().then(() => working),
			new Promise((resolve) => setTimeout(resolve, most))
		]).then(() => {
			if (turn === latest) send(command, who);
		});
		return true;
	};
}
