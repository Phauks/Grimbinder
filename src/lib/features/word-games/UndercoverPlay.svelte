<script lang="ts">
	import { resolve } from '$app/paths';
	import {
		cardOf,
		clueGiven,
		clueTurn,
		mrWhiteGuessed,
		nextClueRound,
		nextRound,
		nextToSee,
		seen,
		stillIn,
		voted
	} from '#lib/core/word-games/undercover.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import TableGameScreen from '#lib/features/table-game/TableGameScreen.svelte';
	import Page from '#lib/ui/layout/Page.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import type { RingSeat, SeatMark } from '#lib/ui/seating/SeatRing.svelte';
	import PassTurn from './PassTurn.svelte';
	import SeatVoteTurn from './SeatVoteTurn.svelte';
	import SecretCard from './SecretCard.svelte';
	import { undercover } from './undercover-game.svelte.ts';
	import UndercoverSetup from './UndercoverSetup.svelte';

	/**
	 * Undercover on one phone passed round the table: each player holds to see their word (never
	 * told which word it is), the clues go round everyone still in, the table votes one player
	 * out and the phone shows their role, until the Civilians or the Undercover side has won.
	 * Mr. White, voted out, says a guess at the Civilians' word aloud before it is shown. The
	 * players sit round the table (TableGameScreen), those out marked in place, and a tap on a
	 * seat votes.
	 */
	const game = $derived(undercover.game);
	const round = $derived(game?.round);
	const name = (seat: number) => game?.players[seat] ?? '';
	let wordShown = $state(false);

	const seeing = $derived(game ? nextToSee(game) : undefined);
	const card = $derived(game && seeing !== undefined ? cardOf(game, seeing) : undefined);
	const order = $derived(game ? stillIn(game) : []);
	const clue = $derived(game ? clueTurn(game) : undefined);
	const lastOut = $derived(round?.voted ?? undefined);
	/** The seat the table voted for, `null` for no one, before it is out. */
	let vote = $state<number | null>();

	/** What each seat shows: who has seen their card, said their clue or is out, then the roles. */
	function marksOf(seat: number): SeatMark[] {
		if (!round) return [];
		if (round.phase === 'deal')
			return seat < round.dealt ? [{ text: t('word-games.mark.seen'), kind: 'done' }] : [];
		if (round.phase === 'done') {
			const role = round.roles[seat];
			if (role === 'undercover') return [{ text: t('word-games.undercover'), kind: 'now' }];
			return role === 'mr-white' ? [{ text: t('word-games.mrWhite'), kind: 'now' }] : [];
		}
		if (round.out.includes(seat)) return [{ text: t('word-games.out'), kind: 'off' }];
		return round.phase === 'clues' && order.indexOf(seat) < round.clues
			? [{ text: t('word-games.said'), kind: 'done' }]
			: [];
	}
	const seats = $derived<RingSeat[]>(
		(game?.players ?? []).map((player, seat) => ({
			name: player,
			marks: marksOf(seat),
			acting: seat === (seeing ?? (round?.phase === 'clues' ? clue : undefined)),
			picked: round?.phase === 'vote' ? vote === seat : undefined,
			disabled: round?.phase === 'vote' && round.out.includes(seat)
		}))
	);

	function cast(seat: number | null) {
		if (game) undercover.set(voted(game, seat));
		vote = undefined;
	}
	function guessed(right: boolean) {
		if (game) undercover.set(mrWhiteGuessed(game, right));
		wordShown = false;
	}
	function again() {
		if (!game) return;
		wordShown = false;
		undercover.set(nextRound(game));
	}
</script>

{#if !game || !round}
	<Page title={t('word-games.undercover')} gameMenu><UndercoverSetup /></Page>
{:else}
	<TableGameScreen
		testid="undercover"
		name={t('word-games.undercover')}
		status={[
			round.category ?? t('word-games.ownWords'),
			t('word-games.clueRound', { round: round.clueRound }),
			t('word-games.stillIn', { count: order.length })
		].join(' · ')}
		phase={round.phase}
		{seats}
		onseat={round.phase === 'vote' ? (seat) => (vote = seat) : undefined}
	>
		{#snippet centre()}
			{#if round.phase === 'deal' && seeing !== undefined && card}
				<SecretCard label={t('word-games.holdToSee', { name: name(seeing) })}>
					{#if card.word === undefined}
						<span class="kind">{t('word-games.youAre')}</span>
						<strong>{t('word-games.mrWhite')}</strong>
					{:else}
						<span class="kind">{t('word-games.yourWord')}</span>
						<strong>{card.word}</strong>
					{/if}
				</SecretCard>
			{:else if round.phase === 'clues' && clue !== undefined}
				<p class="lead">{t('word-games.givingClue')}</p>
				<p class="who" data-testid="undercover-now"><PlayerBadge name={name(clue)} /></p>
			{:else if round.phase === 'guess' && lastOut !== undefined}
				<p class="who">{t('word-games.wasRole.mr-white', { name: name(lastOut) })}</p>
			{:else if round.phase === 'out'}
				<p class="who" data-testid="undercover-out">
					{lastOut === undefined
						? t('word-games.noOneOut')
						: t(`word-games.wasRole.${round.roles[lastOut]}`, { name: name(lastOut) })}
				</p>
			{:else if round.phase === 'done' && round.winner}
				<p class="who" data-testid="undercover-winner">
					{t(`word-games.winner.${round.winner}`)}
				</p>
			{/if}
		{/snippet}

		{#snippet turn()}
			{#if round.phase === 'deal' && seeing !== undefined}
				<PassTurn
					name={name(seeing)}
					last={seeing === game.players.length - 1}
					onseen={() => undercover.set(seen(game))}
				/>
			{:else if round.phase === 'clues'}
				<p class="lead">{t('word-games.cluesIn')}</p>
				<div class="actions">
					<Button variant="accent" onclick={() => undercover.set(clueGiven(game))}
						>{round.clues === order.length - 1
							? t('word-games.toVoteOut')
							: t('word-games.nextPlayer')}</Button
					>
				</div>
			{:else if round.phase === 'vote'}
				<SeatVoteTurn bind:vote revealLabel={t('word-games.voteOut')} onvote={cast} />
			{:else if round.phase === 'guess' && lastOut !== undefined}
				<p class="lead">{t('word-games.mrWhiteGuess', { name: name(lastOut) })}</p>
				<!-- The word's line is kept in place, so nothing moves when it shows. -->
				<p class="word" data-testid="undercover-word">
					{wordShown ? t('word-games.theWordWas', { word: round.civilianWord }) : ''}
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
			{:else if round.phase === 'out'}
				<div class="actions">
					<Button variant="accent" onclick={() => undercover.set(nextClueRound(game))}
						>{t('word-games.nextClueRound')}</Button
					>
				</div>
			{:else if round.phase === 'done'}
				<p class="lead">
					{t('word-games.words2', {
						civilian: round.civilianWord,
						undercover: round.undercoverWord
					})}
				</p>
				<div class="actions two">
					<Button icon="add" href={resolve('/new')}>{t('word-games.newGame')}</Button>
					<Button variant="accent" onclick={again}>{t('word-games.nextRound')}</Button>
				</div>
			{/if}
		{/snippet}
	</TableGameScreen>
{/if}

<style>
	.word {
		margin: 0;
		min-height: 1lh;
		font-size: 1.4rem;
	}
</style>
