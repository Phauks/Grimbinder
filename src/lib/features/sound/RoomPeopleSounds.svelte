<script lang="ts">
	import { untrack } from 'svelte';
	import { peopleMoved } from '#lib/core/sound/soundboard.ts';
	import { votesHeard } from '#lib/core/sound/vote-sounds.ts';
	import type { NominationVote } from '#lib/core/sync/room-nomination-vote.ts';
	import { roomHost } from '#lib/features/room/host.svelte.ts';
	import { momentSound } from './moment-sounds.svelte.ts';
	import { soundboard } from './soundboard.svelte.ts';

	/**
	 * Tells the room, by sound, that someone joined or left it, or voted on a nomination (a sound
	 * designer's list, 2026-12-22), while the Storyteller has the board or the room's own screen open.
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

	let voteBefore: NominationVote | undefined;
	$effect(() => {
		const vote = roomHost().nominationVote;
		const { raised, counted } = votesHeard(voteBefore, vote);
		voteBefore = vote;
		untrack(() => {
			const own = raised.length > 0 && momentSound('youVote');
			const voters = roomHost().members.filter((m) => m.seatId && raised.includes(m.seatId));
			if (own && voters.length)
				soundboard.play(own, 'youVote', { members: voters.map((m) => m.memberId) });
			const all = counted && momentSound('playerVotes');
			if (all) soundboard.play(all, 'playerVotes');
		});
	});
</script>
