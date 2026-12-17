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
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import ClueTurns from './ClueTurns.svelte';
	import { imposter } from './imposter-game.svelte.ts';
	import PassThePhone from './PassThePhone.svelte';
	import TableVote from './TableVote.svelte';
	import WordGameScreen from './WordGameScreen.svelte';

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

	const seeing = $derived(game ? nextToSee(game) : undefined);
	const card = $derived(game && seeing !== undefined ? cardOf(game, seeing) : undefined);
	const turn = $derived(game ? clueTurn(game) : undefined);
	const added = $derived(game?.round.phase === 'done' ? roundPoints(game) : []);
	function guessed(right: boolean) {
		if (game) imposter.set(lastGuess(game, right));
	}
	function again() {
		if (!game) return;
		wordShown = false;
		imposter.set(nextRound(game));
	}
</script>

<!-- Word grid: open to the whole table, as on the table itself; only the word is secret. -->
{#snippet wordGrid()}
	{#if round?.grid}
		<ol class="grid" aria-label={t('word-games.gridLabel')} data-testid="imposter-grid">
			{#each round.grid as word, i (i)}
				<li>
					<span class="n">{'ABCD'[i % 4]}{Math.floor(i / 4) + 1}</span>{word}
				</li>
			{/each}
		</ol>
	{/if}
{/snippet}

{#if !game || !round}
	<NoneState text={t('word-games.noGame', { game: t('word-games.imposter') })} />
	<div class="actions">
		<Button variant="accent" icon="add" href={resolve('/new')}>{t('word-games.newGame')}</Button>
	</div>
{:else}
	<WordGameScreen
		testid="imposter"
		phase={round.phase}
		pills={[
			round.category ?? t('word-games.ownWords'),
			t('word-games.round', {
				round: turn?.round ?? (round.phase === 'deal' ? 1 : game.rounds),
				rounds: game.rounds
			})
		]}
	>
		{#if round.phase === 'deal' && seeing !== undefined && card}
			<PassThePhone
				name={name(seeing)}
				last={seeing === game.players.length - 1}
				onseen={() => imposter.set(seen(game))}
			>
				{#if card.imposter}
					<span class="kind">{t('word-games.youAre')}</span>
					<strong>{t('word-games.imposter')}</strong>
					{#if card.category}<span class="kind">{card.category}</span>{/if}
				{:else}
					<span class="kind">{t('word-games.yourWord')}</span>
					<strong>{card.word}</strong>
				{/if}
			</PassThePhone>
		{:else if round.phase === 'clues' && turn}
			<p class="lead">{t('word-games.clues')}</p>
			{@render wordGrid()}
			<ClueTurns
				turns={game.players.map((_, i) => {
					const at = round.clues % game.players.length;
					return {
						name: game.players[(round.first + i) % game.players.length],
						state: i < at ? 'said' : i === at ? 'now' : 'next'
					};
				})}
			/>
			<div class="actions">
				<Button variant="accent" onclick={() => imposter.set(clueGiven(game))}
					>{round.clues === game.players.length * game.rounds - 1
						? t('word-games.toVote')
						: t('word-games.nextPlayer')}</Button
				>
			</div>
		{:else if round.phase === 'vote'}
			<TableVote
				players={game.players.map((p, seat) => ({ seat, name: p }))}
				revealLabel={t('word-games.reveal')}
				onvote={(seat) => imposter.set(voted(game, seat))}
			/>
		{:else if round.phase === 'guess'}
			<p class="who">{t('word-games.caught', { name: name(round.imposter) })}</p>
			<p class="lead">{t('word-games.guessAloud', { name: name(round.imposter) })}</p>
			{@render wordGrid()}
			<!-- The word's line is kept in place, so nothing moves when it shows. -->
			<p class="word" data-testid="imposter-word">
				{wordShown ? t('word-games.theWordWas', { word: round.word }) : ''}
			</p>
			<div class="actions two">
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
		{:else if round.phase === 'done' && round.outcome}
			<p class="who" data-testid="imposter-outcome">
				{t(`word-games.outcome.${round.outcome}`, { name: name(round.imposter) })}
			</p>
			<p class="lead">{t('word-games.theWordWas', { word: round.word })}</p>
			<table class="score" data-testid="imposter-points">
				<caption>{t('word-games.points')}</caption>
				<tbody>
					{#each game.players as player, seat (seat)}
						<tr>
							<td><PlayerBadge name={player} /></td>
							<td class="add">{added[seat] ? `+${added[seat]}` : ''}</td>
							<td class="total">{game.points[seat]}</td>
						</tr>
					{/each}
				</tbody>
			</table>
			<div class="actions two">
				<Button icon="add" href={resolve('/new')}>{t('word-games.newGame')}</Button>
				<Button variant="accent" onclick={again}>{t('word-games.nextRound')}</Button>
			</div>
		{/if}
	</WordGameScreen>
{/if}

<style>
	.actions {
		display: grid;
	}
	.word {
		margin: 0;
		min-height: 1lh;
		font-size: 1.4rem;
	}
	.grid {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(4, 1fr);
		gap: var(--space-1);
	}
	.grid li {
		display: grid;
		padding: var(--space-1);
		border-radius: var(--radius-md);
		background: var(--surface-raised);
		font-size: 0.85rem;
		overflow-wrap: anywhere;
	}
	.grid .n {
		font-size: 0.7rem;
	}
	.n {
		color: var(--on-surface-muted);
	}
	.score {
		border-collapse: collapse;
		font-size: 1.2rem;
	}
	.score caption {
		text-align: start;
		color: var(--on-surface-muted);
		padding-bottom: var(--space-1);
	}
	.score td {
		padding: var(--space-1) var(--space-2);
	}
	.score .add {
		color: var(--accent);
		text-align: end;
	}
	.score .total {
		text-align: end;
		font-variant-numeric: tabular-nums;
	}
</style>
