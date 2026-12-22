<script lang="ts">
	import { resolve } from '$app/paths';
	import { freshImposter, imposterTableView } from '#lib/core/word-games/imposter-party.ts';
	import {
		cardOf,
		clueGiven,
		clueTurn,
		lastGuess,
		nextRound,
		nextToSee,
		seen,
		voted
	} from '#lib/core/word-games/imposter.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import { imposter } from './imposter-game.svelte.ts';
	import ImposterTable from './ImposterTable.svelte';
	import PassTurn from './PassTurn.svelte';
	import SeatVoteTurn from './SeatVoteTurn.svelte';
	import SecretCard from './SecretCard.svelte';
	import WordCard from './WordCard.svelte';

	/**
	 * Imposter on one phone passed round the table (Trevor, 2026-12-17: "Each phone, plus pass
	 * one round"): each player holds to see their own card, then the clues go round in turn, the
	 * table votes aloud and the phone records it, and a caught Imposter guesses the word aloud
	 * before it is shown. The points carry over from round to round.
	 */
	const game = $derived(imposter.game);
	const round = $derived(game?.round);
	const name = (seat: number) => game?.players[seat] ?? '';
	let wordShown = $state(false);
	/** The seat the table voted for, `null` for no one, before it is revealed. */
	let vote = $state<number | null>();

	const seeing = $derived(game ? nextToSee(game) : undefined);
	const secret = $derived(game && seeing !== undefined ? cardOf(game, seeing) : undefined);
	const acting = $derived(seeing ?? (game ? clueTurn(game)?.seat : undefined));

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

{#if game && round}
	<ImposterTable
		table={imposterTableView(freshImposter(game))}
		waiting={acting === undefined ? [] : [acting]}
		onseat={round.phase === 'vote' ? (seat) => (vote = seat) : undefined}
		picked={vote}
	>
		{#snippet card()}
			{#if seeing !== undefined && secret}
				<SecretCard name={name(seeing)}>
					{#if secret.imposter}
						<WordCard odd={t('word-games.imposter')} category={secret.category} />
					{:else}
						<WordCard word={secret.word} />
					{/if}
				</SecretCard>
			{/if}
		{/snippet}

		{#snippet turn()}
			{#if round.phase === 'deal' && seeing !== undefined}
				<PassTurn
					name={name(seeing)}
					last={seeing === game.players.length - 1}
					onseen={() => imposter.set(seen(game))}
				/>
			{:else if round.phase === 'clues'}
				<p class="lead">{t('word-games.clues')}</p>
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
				<p class="lead">{t('word-games.guessAloud', { name: name(round.imposter) })}</p>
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
	</ImposterTable>
{/if}

<style>
	.word {
		margin: 0;
		min-height: 1lh;
		font-size: 1.4rem;
	}
</style>
