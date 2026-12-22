<script lang="ts">
	import { resolve } from '$app/paths';
	import { freshUndercover, undercoverTableView } from '#lib/core/word-games/undercover-party.ts';
	import { sameWord } from '#lib/core/word-games/table.ts';
	import {
		cardOf,
		clueGiven,
		clueTurn,
		mrWhiteGuessed,
		nextClueRound,
		nextRound,
		nextToSee,
		seen,
		voted
	} from '#lib/core/word-games/undercover.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import GuessTurn from './GuessTurn.svelte';
	import PassTurn from './PassTurn.svelte';
	import SeatVoteTurn from './SeatVoteTurn.svelte';
	import SecretCard from './SecretCard.svelte';
	import { undercover } from './undercover-game.svelte.ts';
	import UndercoverResult from './UndercoverResult.svelte';
	import UndercoverTable from './UndercoverTable.svelte';
	import WordCard from './WordCard.svelte';

	/**
	 * Undercover on one phone passed round the table: each player holds to see their word (never
	 * told which word it is), the clues go round everyone still in, the table votes one player
	 * out and the phone shows their role, until the Civilians or the Undercover side has won.
	 * Mr. White, voted out, types a guess and the phone judges it, so a wrong one never shows
	 * the Civilians' word to a table still playing.
	 */
	const game = $derived(undercover.game);
	const round = $derived(game?.round);
	const name = (seat: number) => game?.players[seat] ?? '';
	/** Mr. White's guess, while the vote's result shows. */
	let guess = $state<string>();
	/** The seat the table voted for, `null` for no one, before it is out. */
	let vote = $state<number | null>();

	const seeing = $derived(game ? nextToSee(game) : undefined);
	const secret = $derived(game && seeing !== undefined ? cardOf(game, seeing) : undefined);
	const acting = $derived(seeing ?? (game ? clueTurn(game) : undefined));
	const table = $derived(
		game ? undercoverTableView({ ...freshUndercover(game), guess }) : undefined
	);

	function cast(seat: number | null) {
		if (game) undercover.set(voted(game, seat));
		vote = undefined;
	}
	function guessed(word: string) {
		if (!game) return;
		guess = word.trim();
		undercover.set(mrWhiteGuessed(game, sameWord(word, game.round.civilianWord)));
	}
	function onward() {
		if (game) undercover.set(nextClueRound(game));
		guess = undefined;
	}
	function again() {
		if (game) undercover.set(nextRound(game));
		guess = undefined;
	}
</script>

{#if game && round && table}
	<UndercoverTable
		{table}
		waiting={acting === undefined ? [] : [acting]}
		onseat={round.phase === 'vote' ? (seat) => (vote = seat) : undefined}
		picked={vote}
	>
		{#snippet card()}
			{#if seeing !== undefined && secret}
				<SecretCard name={name(seeing)}>
					<WordCard
						odd={secret.word === undefined ? t('word-games.mrWhite') : undefined}
						word={secret.word}
					/>
				</SecretCard>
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
						>{round.clues === table.left.length - 1
							? t('word-games.toVoteOut')
							: t('word-games.nextPlayer')}</Button
					>
				</div>
			{:else if round.phase === 'vote'}
				<SeatVoteTurn bind:vote revealLabel={t('word-games.voteOut')} onvote={cast} />
			{:else if round.phase === 'guess' && table.out}
				{@const mrWhite = name(table.out.seat)}
				<GuessTurn
					name={mrWhite}
					mine
					ask={t('word-games.mrWhiteGuess', { name: mrWhite })}
					onguess={guessed}
					testid="undercover"
				/>
			{:else}
				<UndercoverResult {table} />
				{#if round.phase === 'out'}
					<div class="actions">
						<Button variant="accent" onclick={onward}>{t('word-games.nextClueRound')}</Button>
					</div>
				{:else}
					<div class="actions two">
						<Button icon="add" href={resolve('/new')}>{t('word-games.newGame')}</Button>
						<Button variant="accent" onclick={again}>{t('word-games.nextRound')}</Button>
					</div>
				{/if}
			{/if}
		{/snippet}
	</UndercoverTable>
{/if}
