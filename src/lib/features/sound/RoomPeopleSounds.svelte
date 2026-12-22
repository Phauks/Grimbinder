<script lang="ts">
	import { untrack } from 'svelte';
	import { peopleMoved } from '#lib/core/sound/soundboard.ts';
	import { roomHost } from '#lib/features/room/host.svelte.ts';
	import { momentSound } from './moment-sounds.svelte.ts';
	import { soundboard } from './soundboard.svelte.ts';

	/**
	 * Tells the room, by sound, that someone joined or left it (a sound designer's list,
	 * 2026-12-22), while the Storyteller has the board or the room's own screen open.
	 */

	/** Everyone with a name in the room, once it says whose phones are connected. */
	const people = $derived.by(() => {
		const host = roomHost();
		return host.present
			? host.members
					.filter((m) => m.name && (host.isHere(m.memberId) || host.away.includes(m.memberId)))
					.map((m) => m.memberId)
			: undefined;
	});

	let before: string[] | undefined;
	$effect(() => {
		const moved = before && people && peopleMoved(before, people);
		before = people;
		const sound = moved && momentSound(moved);
		// People come and go at any time, so theirs never cuts off a moment of the game.
		if (sound) untrack(() => soundboard.play(sound, moved, { after: true }));
	});
</script>
