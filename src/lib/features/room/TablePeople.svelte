<script lang="ts">
	import { gameCallOf } from '#lib/features/voice/game-call.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { roomHost } from './host.svelte.ts';
	import WaitingSection from '#lib/features/waiting-room/WaitingSection.svelte';
	import PeopleList, { type Person } from './PeopleList.svelte';

	/**
	 * The people in a party game's room, in the pane's Players view, as a Storyteller's game has
	 * them (Trevor, 2026-12-22: "make all game screens children like storyteller"): the players by
	 * seat, then whoever only watches. The room's call names them on every device, so a game
	 * passes nothing.
	 */
	const gameCall = gameCallOf();
	const call = $derived(gameCall?.call);
	const hosting = $derived(!!gameCall?.holdsSwitches);

	const people = $derived.by((): Person[] => {
		if (!call) return [];
		const { names, seats, pictures } = call;
		const order = (id: string) => (seats[id] === undefined ? Infinity : Number(seats[id]));
		return Object.entries(names)
			.sort(([a, one], [b, two]) => {
				const [x, y] = [order(a), order(b)];
				return x === y ? one.localeCompare(two) : x < y ? -1 : 1;
			})
			.map(([id, name]) => ({
				id,
				name,
				picture: pictures[id],
				...(seats[id] === undefined
					? { role: t('room.players.spectator') }
					: { seat: Number(seats[id]) + 1 }),
				...(hosting ? { phone: roomHost().isHere(id) ? 'here' : 'away' } : {})
			}));
	});
</script>

{#if hosting}<WaitingSection />{/if}
<PeopleList
	{people}
	me={call?.you}
	{hosting}
	blockText={t('room.players.removeSeated')}
	testid="table"
/>
