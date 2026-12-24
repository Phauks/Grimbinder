<script lang="ts">
	import type { SeatId } from '#lib/core/model/index.ts';
	import { withoutStoryteller } from '#lib/features/voice/call-faces.ts';
	import { gameCallOf } from '#lib/features/voice/game-call.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { roomHost } from './host.svelte.ts';
	import WaitingSection from '#lib/features/waiting-room/WaitingSection.svelte';
	import PeopleList, { type Person } from './PeopleList.svelte';

	/**
	 * The people in a party game's room, in the pane's Players view, as a Storyteller's game has
	 * them (Trevor, 2026-12-22: "make all game screens children like storyteller"): the players by
	 * seat, then whoever only watches. The room's call names them on every device, so a game
	 * passes nothing but its `seating`, where its seats have ids rather than places round the
	 * table (a game the app runs).
	 */
	let { seating }: { seating?: readonly SeatId[] } = $props();

	const gameCall = gameCallOf();
	const call = $derived(gameCall?.call);
	const hosting = $derived(!!gameCall?.holdsSwitches);

	const people = $derived.by((): Person[] => {
		if (!call) return [];
		const { seats, pictures } = call;
		const names = withoutStoryteller(call.names);
		/** Their place round the table; none for whoever only watches. */
		const placeOf = (id: string): number | undefined => {
			const seat = seats[id];
			if (seat === undefined) return undefined;
			const place = seating ? seating.indexOf(seat as SeatId) : Number(seat);
			return place < 0 ? undefined : place;
		};
		return Object.entries(names)
			.map(([id, name]) => ({ id, name, place: placeOf(id) }))
			.sort((a, b) => {
				const [x, y] = [a.place ?? Infinity, b.place ?? Infinity];
				return x === y ? a.name.localeCompare(b.name) : x < y ? -1 : 1;
			})
			.map(({ id, name, place }) => ({
				id,
				name,
				picture: pictures[id],
				...(place === undefined ? { role: t('room.players.spectator') } : { seat: place + 1 }),
				...(hosting ? { phone: roomHost().isHere(id) ? 'here' : 'away' } : {})
			}));
	});
</script>

{#if hosting}<WaitingSection />{/if}
<PeopleList
	{people}
	me={call?.you}
	{hosting}
	putOutNote={t('room.players.removeSeated')}
	testid="table"
/>
