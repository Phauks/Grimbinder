<script lang="ts">
	import type { InsiderTableView } from '#lib/core/word-games/insider-party.ts';
	import type { RoundClock } from '#lib/core/word-games/table.ts';
	import TableGameScreen from '#lib/features/table-game/TableGameScreen.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import type { RingSeat, SeatMark } from '#lib/ui/seating/SeatRing.svelte';
	import type { Snippet } from 'svelte';
	import TableClock from './TableClock.svelte';

	/**
	 * Insider on the one game screen (TableGameScreen), for one phone passed round and for each
	 * player's own device: the players sit round the table with the clock in the middle, the
	 * Master, the finder and, at the end, the Insider marked on their seats. How each turn is
	 * taken is the device's own (`turn`).
	 */
	interface Props {
		table: InsiderTableView;
		clock: RoundClock;
		/** The seats to stand out. */
		acting: readonly number[];
		/** The middle while the cards are dealt. */
		card: Snippet;
		turn: Snippet<[wide: boolean]>;
		/** Tapping a seat the table offers picks it. */
		onseat?: (seat: number) => void;
		picked?: number | null;
		/** The seat that can't be picked: this device's own. */
		spared?: number;
		ontimeup: () => void;
		/** Run or pause the clock, on the device that may. */
		onrun?: (run: boolean) => void;
	}

	let { table, clock, acting, card, turn, onseat, picked, spared, ontimeup, onrun }: Props =
		$props();

	const name = (seat: number | undefined) =>
		seat === undefined ? '' : (table.players[seat] ?? '');

	function marksOf(seat: number): SeatMark[] {
		const marks: SeatMark[] = [];
		if (seat === table.master && table.phase !== 'deal')
			marks.push({ text: t('word-games.role.master') });
		if (table.phase === 'deal' && table.seen.includes(seat))
			marks.push({ text: t('word-games.mark.seen'), kind: 'done' });
		if (seat === table.guesser) marks.push({ text: t('word-games.foundIt'), kind: 'done' });
		if (seat === table.end?.insider)
			marks.push({ text: t('word-games.role.insider'), kind: 'now' });
		return marks;
	}
	const seats = $derived<RingSeat[]>(
		table.players.map((name, seat) => ({
			name,
			marks: marksOf(seat),
			acting: acting.includes(seat),
			...(onseat
				? { picked: seat === picked, disabled: seat === spared || !table.offered.includes(seat) }
				: {})
		}))
	);
</script>

{#snippet centre()}
	{#if table.phase === 'deal'}{@render card()}
	{:else if table.phase === 'ask'}
		<TableClock {clock} {ontimeup} {onrun} testid="insider-clock" />
	{:else if table.end}
		<p class="who" data-testid="insider-outcome">
			{t(`word-games.insiderOutcome.${table.end.outcome}`, {
				insider: name(table.end.insider),
				guesser: name(table.guesser),
				word: table.end.word
			})}
		</p>
	{/if}
{/snippet}

<TableGameScreen
	testid="insider"
	name={t('word-games.insider')}
	status={[
		table.category ?? t('word-games.ownWords'),
		t('word-games.masterIs', { name: name(table.master) })
	].join(' · ')}
	phase={table.phase}
	{seats}
	{onseat}
	{centre}
	{turn}
/>
