<script lang="ts">
	import type { FakeArtistTableView } from '#lib/core/word-games/fake-artist-party.ts';
	import TableGameScreen from '#lib/features/table-game/TableGameScreen.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import type { RingSeat, SeatMark } from '#lib/ui/seating/SeatRing.svelte';
	import type { Snippet } from 'svelte';
	import ArtistInks from './ArtistInks.svelte';
	import PointsTable from './PointsTable.svelte';

	/**
	 * A Fake Artist Goes to New York on the one game screen (Trevor, 2026-12-22: "make all game
	 * screens children like storyteller"), for one device passed round and for each player's own:
	 * the players round the table with the drawing in the middle. A phone gives the drawing the
	 * whole width while someone draws or names it, and its seats come back to point at. How each
	 * turn is taken is the device's own (`turn`).
	 */
	interface Props {
		table: FakeArtistTableView;
		/** The seats the game waits for. */
		waiting: readonly number[];
		/** The drawing, to draw on or to look at. */
		pad: Snippet;
		/** The middle before there is a drawing: a card, or who is writing the word. */
		centre: Snippet;
		turn: Snippet<[wide: boolean]>;
		/** Tapping a seat points at it. */
		onseat?: (seat: number) => void;
		/** The seat pointed at, while pointing. */
		picked?: number | null;
		/** Seats that can't be pointed at. */
		spared?: readonly (number | undefined)[];
	}

	let { table, waiting, pad, centre, turn, onseat, picked, spared = [] }: Props = $props();

	const drawn = $derived(table.strokes.length);
	const before = $derived(table.phase === 'word' || table.phase === 'deal');
	const large = $derived(table.phase === 'draw' || table.phase === 'guess');
	const added = $derived(table.end?.added ?? []);

	function marksOf(seat: number): SeatMark[] {
		const marks: SeatMark[] = [];
		if (seat === table.master) marks.push({ text: t('word-games.questionMaster') });
		if (seat === table.fake) marks.push({ text: t('word-games.fakeArtist'), kind: 'now' });
		const order = table.artists.indexOf(seat);
		if (table.phase === 'draw' && order >= 0 && order < drawn % table.artists.length)
			marks.push({ text: t('word-games.stateDrew'), kind: 'done' });
		if (added[seat]) marks.push({ text: `+${added[seat]}` });
		return marks;
	}
	const seats = $derived<RingSeat[]>(
		table.players.map((name, seat) => ({
			name,
			marks: marksOf(seat),
			acting: waiting.includes(seat),
			...(onseat ? { picked: seat === picked, disabled: spared.includes(seat) } : {})
		}))
	);
</script>

{#snippet inks(list: boolean)}
	<ArtistInks
		players={table.players}
		artists={table.artists}
		{drawn}
		drawing={table.phase === 'draw'}
		{list}
	/>
{/snippet}
{#snippet middle()}
	{#if before}{@render centre()}{:else}<div class="pad">{@render pad()}</div>{/if}
{/snippet}
{#snippet stage()}
	{@render pad()}
	{@render inks(false)}
{/snippet}
{#snippet points()}
	<PointsTable players={table.players} points={table.points} {added} testid="fake-artist-points" />
{/snippet}

{#snippet turnOrInks(wide: boolean)}
	<!-- Whose line is whose, where the drawing in the middle has no room to say so. -->
	{#if !wide && table.phase === 'vote'}{@render inks(false)}{/if}
	{@render turn(wide)}
	{#if wide && !before && table.phase !== 'done'}{@render inks(true)}{/if}
{/snippet}

<TableGameScreen
	testid="fake-artist"
	name={t('word-games.fake-artist')}
	status={[
		...(table.category ? [table.category] : []),
		t('word-games.lap', { lap: table.turn?.lap ?? (drawn ? table.laps : 1), laps: table.laps })
	].join(' · ')}
	phase={table.phase}
	{seats}
	{onseat}
	centre={middle}
	stage={large ? stage : undefined}
	turn={turnOrInks}
	views={[{ value: 'points', label: t('word-games.points'), icon: 'achievement', content: points }]}
/>

<style>
	/* As large as the seats round it leave: the ring's height counts too. */
	.pad {
		width: min(100%, 62dvh);
	}
</style>
