<script lang="ts">
	import type { UndercoverTableView } from '#lib/core/word-games/undercover-party.ts';
	import TableGameScreen from '#lib/features/table-game/TableGameScreen.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import type { RingSeat, SeatMark } from '#lib/ui/seating/SeatRing.svelte';
	import type { Snippet } from 'svelte';

	/**
	 * Undercover on the one game screen (TableGameScreen), for one phone passed round and for
	 * each player's own device: the players sit round the table, those out marked in place, and
	 * the vote is a tap on a seat still in. How each turn is taken is the device's own (`turn`).
	 */
	interface Props {
		table: UndercoverTableView;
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
	}

	let { table, waiting, card, turn, onseat, picked, spared }: Props = $props();

	const name = (seat: number) => table.players[seat] ?? '';

	/** What each seat shows: who has seen their card, said their clue or is out, then the roles. */
	function marksOf(seat: number): SeatMark[] {
		if (table.phase === 'deal')
			return table.seen.includes(seat) ? [{ text: t('word-games.mark.seen'), kind: 'done' }] : [];
		if (table.end) {
			const role = table.end.roles[seat];
			if (role === 'undercover') return [{ text: t('word-games.undercover'), kind: 'now' }];
			return role === 'mr-white' ? [{ text: t('word-games.mrWhite'), kind: 'now' }] : [];
		}
		if (!table.left.includes(seat)) return [{ text: t('word-games.out'), kind: 'off' }];
		return table.said.includes(seat) ? [{ text: t('word-games.said'), kind: 'done' }] : [];
	}
	const seats = $derived<RingSeat[]>(
		table.players.map((name, seat) => ({
			name,
			marks: marksOf(seat),
			// Everyone votes at once, so no seat stands out then.
			acting: table.phase !== 'vote' && waiting.includes(seat),
			...(onseat
				? { picked: seat === picked, disabled: seat === spared || !table.left.includes(seat) }
				: {})
		}))
	);
</script>

{#snippet centre()}
	{#if table.phase === 'deal'}{@render card()}
	{:else if table.turn !== undefined}
		<p class="lead">{t('word-games.givingClue')}</p>
		<p class="who" data-testid="undercover-now"><PlayerBadge name={name(table.turn)} /></p>
	{:else if table.end}
		<p class="who" data-testid="undercover-winner">{t(`word-games.winner.${table.end.winner}`)}</p>
	{:else if table.out !== undefined}
		<p class="who" data-testid="undercover-out">
			{table.out
				? t(`word-games.wasRole.${table.out.role}`, { name: name(table.out.seat) })
				: t('word-games.noOneOut')}
		</p>
	{/if}
{/snippet}

<TableGameScreen
	testid="undercover"
	name={t('word-games.undercover')}
	status={[
		table.category ?? t('word-games.ownWords'),
		t('word-games.clueRound', { round: table.clueRound }),
		t('word-games.stillIn', { count: table.left.length })
	].join(' · ')}
	phase={table.phase}
	{seats}
	{onseat}
	{centre}
	{turn}
/>
