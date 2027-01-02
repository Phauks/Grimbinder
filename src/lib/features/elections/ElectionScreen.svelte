<script lang="ts">
	import { tableFeatures } from '#lib/core/data/ruleset/features.ts';
	import type { Snippet } from 'svelte';
	import type { TableView } from '#lib/core/elections/game.ts';
	import { tracksOf, type ElectionRules } from '#lib/core/elections/rules.ts';
	import { SeatPicks } from '#lib/features/table-game/seat-picks.svelte.ts';
	import TableGameScreen from '#lib/features/table-game/TableGameScreen.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import type { SeatMark } from '#lib/ui/seating/SeatRing.svelte';
	import ElectionHistory from './ElectionHistory.svelte';
	import ElectionTracks from './ElectionTracks.svelte';
	import { cardName, partnerMark, roundName, sideOfCard } from './election-words.ts';

	/**
	 * An election game's screen, on the one game screen (TableGameScreen): the seats round the
	 * ring, each marked with its office, its vote and its quest card played, with the tracks in
	 * the middle (Trevor, 2026-12-18, picked "A: on the board"). A phone's ring has no room for
	 * the tracks, so their counts are in its middle and the tracks under the turn. A tap on a
	 * seat nominates it or is the answer the turn asks for. Whoever runs the game (the room, or
	 * this device passed round) gives it the table's view and the turn, so a player's phone and a
	 * shared device see one screen.
	 */
	interface Props {
		rules: ElectionRules;
		table: TableView;
		/** What this device's player does now, or the shared device's gate; it offers its seats. */
		turn: Snippet<[SeatPicks]>;
		/** This device's own seat, on each player's own device. */
		own?: number;
	}

	let { rules, table, turn: yourTurn, own }: Props = $props();

	const picks = new SeatPicks();

	function marksOf(seat: number): SeatMark[] {
		const marks: SeatMark[] = [];
		if (table.phase === 'over') return marks;
		if (seat === table.leader) marks.push({ text: rules.election.words.leader, kind: 'now' });
		if (table.nominated.includes(seat))
			marks.push({
				text: table.phase === 'vote' ? `${partnerMark(rules)}?` : partnerMark(rules),
				kind: 'now'
			});
		if (table.termLimited.includes(seat))
			marks.push({ text: t('elections.mark.lastTerm'), kind: 'off' });
		// The seats still to vote or play are the ringed ones, so only those done are marked.
		if (table.phase === 'vote' && table.voted[seat])
			marks.push({ text: t('elections.mark.voted'), kind: 'done' });
		if (table.phase === 'quest' && table.played[seat])
			marks.push({ text: t('elections.mark.played'), kind: 'done' });
		return marks;
	}
</script>

{#snippet counts()}
	<div class="counts" data-testid="election-counts">
		{#each tracksOf(rules) as track (track.card)}
			<span class="count" data-side={sideOfCard(rules, track.card)}
				>{t('elections.count', {
					name: cardName(rules, track.card),
					filled: table.enacted[track.card] ?? 0,
					length: track.length
				})}</span
			>
		{/each}
		<span class="count"
			>{t('elections.count', {
				name: rules.election.words.failShort,
				filled: table.failed,
				length: rules.election.failLimit
			})}</span
		>
	</div>
{/snippet}

{#snippet history()}<ElectionHistory {rules} {table} />{/snippet}

<TableGameScreen
	testid="election"
	features={tableFeatures(rules)}
	name={rules.name}
	status={roundName(rules, table)}
	phase={table.phase}
	seats={table.names.map((name, seat) => ({
		name,
		dead: table.dead[seat],
		marks: marksOf(seat),
		acting: table.waitingOn.includes(seat),
		own: seat === own,
		...picks.seat(seat)
	}))}
	onseat={picks.offered.length ? (seat) => picks.toggle(seat) : undefined}
	views={[{ value: 'history', label: t('elections.history'), icon: 'history', content: history }]}
>
	{#snippet centre(wide)}
		{#if wide}
			<div class="tracks" class:two={!!rules.election.policies}>
				<ElectionTracks {rules} {table} players={table.names.length} />
			</div>
		{:else}{@render counts()}{/if}
	{/snippet}
	{#snippet turn(wide)}
		{@render yourTurn(picks)}
		{#if !wide}<ElectionTracks {rules} {table} players={table.names.length} />{/if}
	{/snippet}
</TableGameScreen>

<style>
	.tracks {
		width: 100%;
		max-width: 34rem;
	}
	/* Two rows of slots and their names, no taller than the seats over and under leave. */
	.tracks.two {
		max-width: clamp(14rem, calc((var(--centre-height) - 5.75rem) * 2), 34rem);
	}
	/* In a phone's ring: one under another, as small as the words. */
	.counts {
		display: grid;
		gap: var(--space-1);
	}
	.count {
		padding: var(--space-1) var(--space-2);
		border-radius: var(--radius-full);
		background: var(--surface-raised);
		box-shadow: var(--button-ring);
		font-size: 0.9rem;
		text-align: center;
		white-space: nowrap;
	}
	.count[data-side='good'] {
		background: var(--good);
		forced-color-adjust: none;
		color: var(--on-good);
	}
	.count[data-side='evil'] {
		background: var(--evil);
		forced-color-adjust: none;
		color: var(--on-evil);
	}
</style>
