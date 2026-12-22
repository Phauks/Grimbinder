<script lang="ts">
	import { resolve } from '$app/paths';
	import {
		cardOf,
		clueGiven,
		clueTurn,
		lastGuess,
		nextRound,
		nextToSee,
		roundPoints,
		seen,
		voted
	} from '#lib/core/word-games/imposter.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import TableGameScreen from '#lib/features/table-game/TableGameScreen.svelte';
	import Page from '#lib/ui/layout/Page.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import type { RingSeat, SeatMark } from '#lib/ui/seating/SeatRing.svelte';
	import { imposter } from './imposter-game.svelte.ts';
	import PassTurn from './PassTurn.svelte';
	import PointsTable from './PointsTable.svelte';
	import SeatVoteTurn from './SeatVoteTurn.svelte';
	import SecretCard from './SecretCard.svelte';
	import ImposterSetup from './ImposterSetup.svelte';
	import WordGrid from './WordGrid.svelte';

	/**
	 * Imposter on one phone passed round the table (Trevor, 2026-12-17: "Each phone, plus pass
	 * one round"): each player holds to see their own card, then the clues go round in turn, the
	 * table votes aloud and the phone records it, and a caught Imposter guesses the word aloud
	 * before it is shown. The points carry over from round to round. The players sit round the
	 * table (TableGameScreen), each seat marked as the clues go round, and the vote is a tap on one.
	 */
	const game = $derived(imposter.game);
	const round = $derived(game?.round);
	const name = (seat: number) => game?.players[seat] ?? '';
	let wordShown = $state(false);
	/** The seat the table voted for, `null` for no one, before it is revealed. */
	let vote = $state<number | null>();

	const seeing = $derived(game ? nextToSee(game) : undefined);
	const card = $derived(game && seeing !== undefined ? cardOf(game, seeing) : undefined);
	const clue = $derived(game ? clueTurn(game) : undefined);
	const added = $derived(game?.round.phase === 'done' ? roundPoints(game) : []);

	/** What each seat shows: who has seen their card or said their clue, whose turn, the points. */
	function marksOf(seat: number): SeatMark[] {
		if (!game || !round) return [];
		if (round.phase === 'deal')
			return seat < round.dealt ? [{ text: t('word-games.mark.seen'), kind: 'done' }] : [];
		if (clue) {
			const count = game.players.length;
			const said = (seat - round.first + count) % count < round.clues % count;
			return said ? [{ text: t('word-games.said'), kind: 'done' }] : [];
		}
		if (round.phase === 'guess' || round.phase === 'done')
			return [
				...(seat === round.imposter
					? [{ text: t('word-games.imposter'), kind: 'now' as const }]
					: []),
				...(added[seat] ? [{ text: `+${added[seat]}` }] : [])
			];
		return [];
	}
	const acting = $derived(seeing ?? clue?.seat);
	const seats = $derived<RingSeat[]>(
		(game?.players ?? []).map((name, seat) => ({
			name,
			marks: marksOf(seat),
			acting: seat === acting,
			picked: round?.phase === 'vote' ? vote === seat : undefined
		}))
	);

	function cast(seat: number | null) {
		if (game) imposter.set(voted(game, seat));
		vote = undefined;
	}
	function guessed(right: boolean) {
		if (game) imposter.set(lastGuess(game, right));
	}
	function again() {
		if (!game) return;
		wordShown = false;
		imposter.set(nextRound(game));
	}
</script>

{#if !game || !round}
	<Page title={t('word-games.imposter')} gameMenu><ImposterSetup /></Page>
{:else}
	<TableGameScreen
		testid="imposter"
		name={t('word-games.imposter')}
		status={[
			round.category ?? t('word-games.ownWords'),
			t('word-games.round', {
				round: clue?.round ?? (round.phase === 'deal' ? 1 : game.rounds),
				rounds: game.rounds
			})
		].join(' · ')}
		phase={round.phase}
		{seats}
		onseat={round.phase === 'vote' ? (seat) => (vote = seat) : undefined}
		views={[
			{ value: 'points', label: t('word-games.points'), icon: 'achievement', content: points }
		]}
	>
		{#snippet centre(wide)}
			{#if round.phase === 'deal' && seeing !== undefined && card}
				<!-- The next player's is a new card, so it is never still held. -->
				{#key seeing}
					<SecretCard label={t('word-games.holdToSee', { name: name(seeing) })}>
						{#if card.imposter}
							<span class="kind">{t('word-games.youAre')}</span>
							<strong>{t('word-games.imposter')}</strong>
							{#if card.category}<span class="kind">{card.category}</span>{/if}
						{:else}
							<span class="kind">{t('word-games.yourWord')}</span>
							<strong>{card.word}</strong>
						{/if}
					</SecretCard>
				{/key}
			{:else if wide && round.grid && (round.phase === 'clues' || round.phase === 'guess')}
				{@render wordGrid(true)}
			{:else if round.phase === 'clues' && clue}
				{@render now(clue.seat)}
			{:else if round.phase === 'guess'}
				{@render caught()}
			{:else if round.phase === 'done' && round.outcome}
				<p class="who" data-testid="imposter-outcome">
					{t(`word-games.outcome.${round.outcome}`, { name: name(round.imposter) })}
				</p>
			{/if}
		{/snippet}

		{#snippet turn(wide)}
			{#if round.phase === 'deal' && seeing !== undefined}
				<PassTurn
					name={name(seeing)}
					last={seeing === game.players.length - 1}
					onseen={() => imposter.set(seen(game))}
				/>
			{:else if round.phase === 'clues' && clue}
				<p class="lead">{t('word-games.clues')}</p>
				{#if wide && round.grid}{@render now(clue.seat)}{/if}
				{#if !wide}{@render wordGrid(false)}{/if}
				<div class="actions">
					<Button variant="accent" onclick={() => imposter.set(clueGiven(game))}
						>{round.clues === game.players.length * game.rounds - 1
							? t('word-games.toVote')
							: t('word-games.nextPlayer')}</Button
					>
				</div>
			{:else if round.phase === 'vote'}
				<SeatVoteTurn bind:vote revealLabel={t('word-games.reveal')} onvote={cast} />
			{:else if round.phase === 'guess'}
				{#if wide && round.grid}{@render caught()}{/if}
				<p class="lead">{t('word-games.guessAloud', { name: name(round.imposter) })}</p>
				{#if !wide}{@render wordGrid(false)}{/if}
				<!-- The word's line is kept in place, so nothing moves when it shows. -->
				<p class="word" data-testid="imposter-word">
					{wordShown ? t('word-games.theWordWas', { word: round.word }) : ''}
				</p>
				<div class="actions" class:two={wordShown}>
					{#if wordShown}
						<Button onclick={() => guessed(false)}>{t('word-games.guessWrong')}</Button>
						<Button variant="accent" onclick={() => guessed(true)}
							>{t('word-games.guessRight')}</Button
						>
					{:else}
						<Button variant="accent" onclick={() => (wordShown = true)}
							>{t('word-games.showWord')}</Button
						>
					{/if}
				</div>
			{:else if round.phase === 'done'}
				<p class="lead">{t('word-games.theWordWas', { word: round.word })}</p>
				<div class="actions two">
					<Button icon="add" href={resolve('/new')}>{t('word-games.newGame')}</Button>
					<Button variant="accent" onclick={again}>{t('word-games.nextRound')}</Button>
				</div>
			{/if}
		{/snippet}
	</TableGameScreen>

	<!-- Word grid: open to the whole table, as on the table itself; only the word is secret. -->
	{#snippet wordGrid(large: boolean)}
		{#if round.grid}
			<WordGrid
				words={round.grid}
				label={t('word-games.gridLabel')}
				placed
				{large}
				testid="imposter-grid"
			/>
		{/if}
	{/snippet}
	{#snippet now(seat: number)}
		<p class="lead">{t('word-games.givingClue')}</p>
		<p class="who" data-testid="imposter-now"><PlayerBadge name={name(seat)} /></p>
	{/snippet}
	{#snippet caught()}
		<p class="who">{t('word-games.caught', { name: name(round.imposter) })}</p>
	{/snippet}
	{#snippet points()}
		<PointsTable players={game.players} points={game.points} {added} testid="imposter-points" />
	{/snippet}
{/if}

<style>
	.word {
		margin: 0;
		min-height: 1lh;
		font-size: 1.4rem;
	}
</style>
