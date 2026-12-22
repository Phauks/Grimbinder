<script lang="ts">
	import type { WerewordsTableView } from '#lib/core/word-games/werewords-party.ts';
	import type { RoundClock } from '#lib/core/word-games/table.ts';
	import TableGameScreen from '#lib/features/table-game/TableGameScreen.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import type { RingSeat, SeatMark } from '#lib/ui/seating/SeatRing.svelte';
	import type { Snippet } from 'svelte';
	import TableClock from './TableClock.svelte';

	/**
	 * Werewords on the one game screen (TableGameScreen), for one phone passed round and for
	 * each player's own device: the players sit round the table with the clock in the middle,
	 * the Mayor marked, and the werewolves and the Seer once they show themselves. How each
	 * turn is taken is the device's own (`turn`).
	 */
	interface Props {
		table: WerewordsTableView;
		clock: RoundClock;
		/** The werewolves' clock, once the word is found. */
		hunt?: RoundClock;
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

	let { table, clock, hunt, acting, card, turn, onseat, picked, spared, ontimeup, onrun }: Props =
		$props();

	const name = (seat: number | undefined) =>
		seat === undefined ? '' : (table.players[seat] ?? '');

	function marksOf(seat: number): SeatMark[] {
		const marks: SeatMark[] = [];
		if (seat === table.mayor && table.phase !== 'deal' && !table.end)
			marks.push({ text: t('word-games.mayor') });
		if (table.phase === 'deal' && table.seen.includes(seat))
			marks.push({ text: t('word-games.mark.seen'), kind: 'done' });
		if (seat === table.end?.seer) marks.push({ text: t('word-games.role.seer'), kind: 'now' });
		if (table.werewolves?.includes(seat))
			marks.push({ text: t('word-games.role.werewolf'), kind: 'now' });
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
		<TableClock {clock} {ontimeup} {onrun} testid="werewords-clock" />
	{:else if table.phase === 'seer' && hunt}
		<TableClock clock={hunt} ontimeup={() => {}} testid="werewords-hunt" />
	{:else if table.phase === 'werewolf'}
		<p class="who">
			{table.ranOut === 'answers' ? t('word-games.answersOut') : t('word-games.timeUp')}
		</p>
	{:else if table.end}
		<p class="who" data-testid="werewords-outcome">
			{table.end.named === undefined
				? t(
						table.end.outcome === 'missed'
							? 'word-games.werewordsNoOne.missed'
							: 'word-games.werewordsNoOne.escaped'
					)
				: t(`word-games.werewordsOutcome.${table.end.outcome}`, { name: name(table.end.named) })}
		</p>
	{/if}
{/snippet}
{#snippet turnAndPile(wide: boolean)}
	{#if table.phase === 'ask'}
		<p class="lead">
			{t('word-games.yesNoLeft')}
			<CountBadge count={table.answers.yesNo} testid="werewords-yes-no" />
		</p>
	{/if}
	{@render turn(wide)}
{/snippet}

<TableGameScreen
	testid="werewords"
	name={t('word-games.werewords')}
	status={[
		table.category ?? t('word-games.ownWords'),
		t('word-games.mayorIs', { name: name(table.mayor) })
	].join(' · ')}
	phase={table.phase}
	{seats}
	{onseat}
	{centre}
	turn={turnAndPile}
/>
