<script lang="ts">
	import type { ImposterTableView } from '#lib/core/word-games/imposter-party.ts';
	import TableGameScreen from '#lib/features/table-game/TableGameScreen.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import type { RingSeat, SeatMark } from '#lib/ui/seating/SeatRing.svelte';
	import type { Snippet } from 'svelte';
	import PointsTable from './PointsTable.svelte';
	import WordGrid from './WordGrid.svelte';

	/**
	 * Imposter on the one game screen (TableGameScreen), for one phone passed round and for each
	 * player's own device: the players sit round the table, each seat marked as the cards are
	 * seen and the clues go round, and the vote is a tap on one. A word grid is open to the whole
	 * table, as on the table itself; only the word is secret. How each turn is taken is the
	 * device's own (`turn`).
	 */
	interface Props {
		table: ImposterTableView;
		/** The seats the game waits for. */
		waiting: readonly number[];
		/** The middle while the cards are dealt. */
		card: Snippet;
		turn: Snippet<[wide: boolean]>;
		/** Tapping a seat votes for it. */
		onseat?: (seat: number) => void;
		/** The seat voted for, while voting. */
		picked?: number | null;
		/** The seat that can't be voted for: this device's own. */
		spared?: number;
		/** Tapping a word of the grid guesses it. */
		onword?: (word: string) => void;
		word?: string;
	}

	let { table, waiting, card, turn, onseat, picked, spared, onword, word }: Props = $props();

	const name = (seat: number | undefined) =>
		seat === undefined ? '' : (table.players[seat] ?? '');
	const added = $derived(table.end?.added ?? []);
	const gridOpen = $derived(!!table.grid && (table.phase === 'clues' || table.phase === 'guess'));

	/** What each seat shows: who has seen their card or said their clue, the Imposter, points. */
	function marksOf(seat: number): SeatMark[] {
		const marks: SeatMark[] = [];
		if (table.phase === 'deal' && table.seen.includes(seat))
			marks.push({ text: t('word-games.mark.seen'), kind: 'done' });
		if (table.said.includes(seat)) marks.push({ text: t('word-games.said'), kind: 'done' });
		if (seat === table.imposter) marks.push({ text: t('word-games.imposter'), kind: 'now' });
		if (added[seat]) marks.push({ text: `+${added[seat]}` });
		return marks;
	}
	const seats = $derived<RingSeat[]>(
		table.players.map((name, seat) => ({
			name,
			marks: marksOf(seat),
			// Everyone votes at once, so no seat stands out then.
			acting: table.phase !== 'vote' && waiting.includes(seat),
			...(onseat ? { picked: seat === picked, disabled: seat === spared } : {})
		}))
	);
</script>

{#snippet wordGrid(large: boolean)}
	{#if table.grid}
		<WordGrid
			words={table.grid}
			label={t('word-games.gridLabel')}
			placed
			{large}
			onpick={onword}
			picked={word}
			testid="imposter-grid"
		/>
	{/if}
{/snippet}
<!-- Who gives a clue, or who was caught: in the middle, or beside it when a grid is there. -->
{#snippet now()}
	{#if table.turn}
		<p class="lead">{t('word-games.givingClue')}</p>
		<p class="who" data-testid="imposter-now"><PlayerBadge name={name(table.turn.seat)} /></p>
	{:else if table.phase === 'guess'}
		<p class="who">{t('word-games.caught', { name: name(table.imposter) })}</p>
	{/if}
{/snippet}
{#snippet centre(wide: boolean)}
	{#if table.phase === 'deal'}{@render card()}
	{:else if wide && gridOpen}{@render wordGrid(true)}
	{:else if table.end}
		<p class="who" data-testid="imposter-outcome">
			{t(`word-games.outcome.${table.end.outcome}`, { name: name(table.imposter) })}
		</p>
	{:else}{@render now()}{/if}
{/snippet}
{#snippet turnAndGrid(wide: boolean)}
	{#if gridOpen}
		{#if wide}{@render now()}{:else}{@render wordGrid(false)}{/if}
	{/if}
	{@render turn(wide)}
{/snippet}
{#snippet points()}
	<PointsTable players={table.players} points={table.points} {added} testid="imposter-points" />
{/snippet}

<TableGameScreen
	testid="imposter"
	name={t('word-games.imposter')}
	status={[
		table.category ?? t('word-games.ownWords'),
		t('word-games.round', {
			round: table.turn?.round ?? (table.phase === 'deal' ? 1 : table.rounds),
			rounds: table.rounds
		})
	].join(' · ')}
	phase={table.phase}
	{seats}
	{onseat}
	{centre}
	turn={turnAndGrid}
	views={[{ value: 'points', label: t('word-games.points'), icon: 'achievement', content: points }]}
/>
