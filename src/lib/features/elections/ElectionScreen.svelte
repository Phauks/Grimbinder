<script lang="ts">
	import { tableFeatures } from '#lib/core/data/ruleset/features.ts';
	import type { Snippet } from 'svelte';
	import type { LogEntry, TableView } from '#lib/core/elections/game.ts';
	import type { ElectionRules } from '#lib/core/elections/rules.ts';
	import { SeatPicks } from '#lib/features/table-game/seat-picks.svelte.ts';
	import TableGameScreen from '#lib/features/table-game/TableGameScreen.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import CardPile from '#lib/ui/cards/CardPile.svelte';
	import PictureCard from '#lib/ui/cards/PictureCard.svelte';
	import { rootRem } from '#lib/ui/layout/beside.ts';
	import type { SeatMark } from '#lib/ui/seating/SeatRing.svelte';
	import ElectionBoards from './ElectionBoards.svelte';
	import ElectionHistory from './ElectionHistory.svelte';
	import { pictureOf } from './election-pictures.ts';
	import ElectionTracks from './ElectionTracks.svelte';
	import { partnerMark, roundName } from './election-words.ts';
	import FailTrack from './FailTrack.svelte';
	import { pilesParts, SMALL_PILE, tracksParts, tracksSize } from './tracks-size.ts';

	/**
	 * An election game's screen, on the one game screen (TableGameScreen), played with cards and
	 * boards (Trevor, 2027-01-02, picked "A: players round the table"): the seats round the ring,
	 * each with its office under its name and its vote at its corner, face down until everyone has
	 * voted; the boards and piles in the middle, or the boards under a phone's ring; and this
	 * device's cards along the foot. A press on a seat nominates it or is the answer the foot asks
	 * for. Whoever runs the game (the room, or this device passed round) gives it the table's view
	 * and the foot, so a player's own device and a shared one see one screen.
	 */
	interface Props {
		rules: ElectionRules;
		table: TableView;
		/** What this device's player does now, or the shared device's gate; it offers its seats. */
		foot: Snippet<[SeatPicks]>;
		/** This device's own seat, on each player's own device: the foot of the ring. */
		own?: number;
	}

	let { rules, table, foot, own }: Props = $props();

	const picks = new SeatPicks();
	const words = $derived(rules.election.words);
	const players = $derived(table.names.length);
	const size = $derived(tracksSize(rules, table.quests.length));
	const back = $derived(pictureOf(rules, 'back'));

	// A phone on its side has no height for the boards beside its cards: they top the History.
	const LOW = 30;
	let height = $state(0);
	const low = $derived(height > 0 && height < LOW * rootRem());

	// The ring, turned so this device's player is at its foot.
	const first = $derived(
		own === undefined ? 0 : (own - Math.floor(players / 2) + players) % players
	);
	const order = $derived(table.names.map((_, at) => (first + at) % players));

	function marksOf(seat: number): SeatMark[] {
		const marks: SeatMark[] = [];
		if (table.phase === 'over') return marks;
		if (seat === table.leader)
			marks.push({ text: words.leader, kind: 'now', picture: pictureOf(rules, 'leader') });
		if (table.nominated.includes(seat)) {
			// Only asked for until the table has voted.
			const asked = table.phase === 'vote';
			marks.push({
				text: asked ? `${partnerMark(rules)}?` : partnerMark(rules),
				kind: asked ? 'asked' : 'now',
				picture: pictureOf(rules, 'partner')
			});
		}
		if (table.termLimited.includes(seat))
			marks.push({ text: t('elections.mark.lastTerm'), kind: 'off' });
		return marks;
	}

	/** The last votes, turned up together, which stay by the seats until the next are asked for. */
	const shown = $derived(
		table.log.findLast(
			(entry): entry is LogEntry & { kind: 'election' } => entry.kind === 'election'
		)?.votes
	);
	/** What lies by a seat: a card face down, or its vote turned up. */
	function laidBy(seat: number): 'down' | 'yes' | 'no' | undefined {
		if (table.phase === 'over') return undefined;
		if (table.phase === 'vote') return table.voted[seat] ? 'down' : undefined;
		if (table.phase === 'quest' && table.played[seat]) return 'down';
		const vote = shown?.[seat];
		return typeof vote === 'boolean' ? (vote ? 'yes' : 'no') : undefined;
	}
</script>

<svelte:window bind:innerHeight={height} />

{#snippet boards()}
	<div class="under" class:low data-testid="election-tracks">
		<div class="boards"><ElectionBoards {rules} {table} {players} /></div>
	</div>
{/snippet}

{#snippet history()}
	{#if low}{@render boards()}{/if}
	<ElectionHistory {rules} {table} />
{/snippet}

{#snippet corner(at: number, small: boolean)}
	{@const laid = laidBy(order[at] ?? at)}
	{#if laid === 'down'}
		<span data-testid="election-face-down"
			><PictureCard
				name={table.phase === 'vote' ? t('elections.mark.voted') : t('elections.mark.played')}
				picture={pictureOf(rules, 'back')}
				back
				unnamed
			/></span
		>
	{:else if laid}
		<span class="vote" data-vote={laid}
			><PictureCard name={words[laid]} picture={pictureOf(rules, laid)} unnamed={small} /></span
		>
	{/if}
{/snippet}

{#snippet hand()}{@render foot(picks)}{/snippet}

<TableGameScreen
	testid="election"
	features={tableFeatures(rules)}
	name={rules.name}
	status={roundName(rules, table)}
	phase={table.phase}
	seats={order.map((seat) => ({
		seat,
		number: seat + 1,
		name: table.names[seat] ?? '',
		dead: table.dead[seat],
		marks: marksOf(seat),
		acting: table.waitingOn.includes(seat),
		own: seat === own,
		...picks.seat(seat)
	}))}
	onseat={picks.offered.length ? (at) => picks.toggle(order[at] ?? at) : undefined}
	{corner}
	centreFit={(width, wide) =>
		wide && !low
			? tracksParts(size, width, rootRem())
			: pilesParts(!!rules.election.policies, rootRem())}
	under={low ? undefined : boards}
	{hand}
	turn={history}
	turnView={{ label: t('elections.history'), icon: 'history' }}
	views={[
		{
			value: 'history',
			label: t('elections.history'),
			icon: 'history',
			content: history,
			phoneOnly: true
		}
	]}
>
	{#snippet centre(wide)}
		{#if wide && !low}
			<div class="tracks"><ElectionTracks {rules} {table} {players} /></div>
		{:else}
			<div class="piles" style:--pile="{SMALL_PILE}rem">
				{#if rules.election.policies}<CardPile
						name={t('elections.draw')}
						count={table.deck}
						picture={back}
						testid="election-deck"
					/>{/if}
				<FailTrack {rules} {table} stacked />
				{#if rules.election.policies}<CardPile
						name={t('elections.discards')}
						count={table.discard}
						picture={back}
						testid="election-discards"
					/>{/if}
			</div>
		{/if}
	{/snippet}
</TableGameScreen>

<style>
	.tracks {
		width: var(--centre-fit);
	}
	/* In the middle of a phone's ring, its cards square to leave the names clear. */
	.piles {
		--card-shape: 1;

		display: grid;
		grid-auto-columns: auto;
		grid-auto-flow: column;
		align-items: center;
		justify-content: center;
		gap: 0.4rem;
	}
	.piles > :global(.pile) {
		width: var(--pile);
	}
	/* Under it, as wide as the screen; or over the History. */
	.under {
		container-type: inline-size;
	}
	.boards {
		--slot: min(calc((100cqi - 2 * var(--space-3)) / 6.6), 5.5rem);

		display: grid;
		justify-content: center;
		gap: var(--space-1);
		padding: 0 var(--space-3) var(--space-2);
	}
	/* A short phone's places are square, which leaves the seats their room. */
	@media (max-height: 46rem) {
		.under:not(.low) .boards {
			--card-shape: 1;
		}
	}
	/* Told apart at a glance from a vote for, whatever their pictures. */
	.vote[data-vote='no'] {
		filter: brightness(0.75);
	}
</style>
