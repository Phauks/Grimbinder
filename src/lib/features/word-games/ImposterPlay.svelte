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
	import ChoiceGroup from '#lib/ui/primitives/ChoiceGroup.svelte';
	import HoldToSee from '#lib/ui/primitives/HoldToSee.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import { imposter } from './imposter-game.svelte.ts';

	/**
	 * Imposter on one phone passed round the table (Trevor, 2026-12-17: "Each phone, plus pass
	 * one round"): each player holds to see their own card, then the clues go round in turn, the
	 * table votes aloud and the phone records it, and a caught Imposter guesses the word aloud
	 * before it is shown. The points carry over from round to round.
	 */
	const game = $derived(imposter.game);
	const round = $derived(game?.round);
	const name = (seat: number) => game?.players[seat] ?? '';
	const NO_ONE = 'no-one';
	let vote = $state('');
	let wordShown = $state(false);

	const seeing = $derived(game ? nextToSee(game) : undefined);
	const card = $derived(game && seeing !== undefined ? cardOf(game, seeing) : undefined);
	const turn = $derived(game ? clueTurn(game) : undefined);
	const added = $derived(game?.round.phase === 'done' ? roundPoints(game) : []);
	const voteOptions = $derived([
		...(game?.players.map((p, seat) => ({ value: String(seat), label: p })) ?? []),
		{ value: NO_ONE, label: t('word-games.noOne') }
	]);

	function reveal() {
		if (!game || !vote) return;
		imposter.set(voted(game, vote === NO_ONE ? null : Number(vote)));
	}
	function guessed(right: boolean) {
		if (game) imposter.set(lastGuess(game, right));
	}
	function again() {
		if (!game) return;
		vote = '';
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
	<NoneState text={t('word-games.noGame')} />
	<div class="actions">
		<Button variant="accent" icon="add" href={resolve('/new')}>{t('word-games.newGame')}</Button>
	</div>
{:else}
	<div class="play" data-testid="imposter" data-phase={round.phase}>
		<div class="pills">
			<span class="pill">{round.category ?? t('word-games.ownWords')}</span>
			<span class="pill"
				>{t('word-games.round', {
					round: turn?.round ?? (round.phase === 'deal' ? 1 : game.rounds),
					rounds: game.rounds
				})}</span
			>
		</div>

		{#if round.phase === 'deal' && seeing !== undefined && card}
			<p class="lead">{t('word-games.passTo')}</p>
			<p class="who"><PlayerBadge name={name(seeing)} /></p>
			<div class="card">
				{#key seeing}
					<HoldToSee
						label={t('word-games.holdToSee', { name: name(seeing) })}
						testid="imposter-card"
					>
						<!-- In the token's own round face, so seeing it moves nothing. -->
						<span class="secret" data-testid="imposter-secret">
							{#if card.imposter}
								<span class="kind">{t('word-games.youAre')}</span>
								<strong>{t('word-games.imposter')}</strong>
								{#if card.category}<span class="kind">{card.category}</span>{/if}
							{:else}
								<span class="kind">{t('word-games.yourWord')}</span>
								<strong>{card.word}</strong>
							{/if}
						</span>
					</HoldToSee>
				{/key}
			</div>
			<div class="actions">
				<Button variant="accent" onclick={() => imposter.set(seen(game))}
					>{seeing === game.players.length - 1
						? t('word-games.seenLast')
						: t('word-games.seen')}</Button
				>
			</div>
		{:else if round.phase === 'clues' && turn}
			<p class="lead">{t('word-games.clues')}</p>
			{@render wordGrid()}
			<ol class="turns" data-testid="imposter-turns">
				{#each game.players, i (i)}
					{@const seat = (round.first + i) % game.players.length}
					{@const at = round.clues % game.players.length}
					<li class:done={i < at} class:now={i === at}>
						<span class="n">{i + 1}</span>
						<span><PlayerBadge name={game.players[seat]} /></span>
						<span class="state"
							>{i < at ? t('word-games.said') : i === at ? t('word-games.now') : ''}</span
						>
					</li>
				{/each}
			</ol>
			<div class="actions">
				<Button variant="accent" onclick={() => imposter.set(clueGiven(game))}
					>{round.clues === game.players.length * game.rounds - 1
						? t('word-games.toVote')
						: t('word-games.nextPlayer')}</Button
				>
			</div>
		{:else if round.phase === 'vote'}
			<p class="lead">{t('word-games.voteQuestion')}</p>
			<ChoiceGroup
				label={t('word-games.voteQuestion')}
				hideLabel
				value={vote}
				options={voteOptions}
				onChange={(v) => (vote = v)}
			/>
			<div class="actions">
				<Button variant="accent" disabled={!vote} onclick={reveal}>{t('word-games.reveal')}</Button>
			</div>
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
	</div>
{/if}

<style>
	.play {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		min-height: 70dvh;
	}
	.pills {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}
	.pill {
		padding: var(--space-1) var(--space-3);
		border-radius: var(--radius-full);
		background: var(--surface-raised);
		box-shadow: var(--button-ring);
		font-size: 0.9rem;
	}
	.lead {
		margin: 0;
		font-size: 1.1rem;
		color: var(--on-surface-muted);
	}
	.who {
		margin: 0;
		font-size: 1.6rem;
	}
	.word {
		margin: 0;
		min-height: 1lh;
		font-size: 1.4rem;
	}
	.card {
		flex: 1;
		display: grid;
		place-items: center;
		min-height: 40dvh;
	}
	.secret {
		display: grid;
		place-items: center;
		box-sizing: border-box;
		width: calc(10 * var(--u));
		height: calc(10 * var(--u));
		padding: var(--space-3);
		border-radius: 50%;
		background: var(--token-face);
		color: var(--on-token);
		text-align: center;
		overflow-wrap: anywhere;
	}
	.secret strong {
		font-size: 1.5rem;
		line-height: 1.1;
	}
	.kind {
		font-size: 0.85rem;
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
	.turns {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--space-2);
		font-size: 1.3rem;
	}
	.turns li {
		display: grid;
		grid-template-columns: 2rem 1fr auto;
		align-items: center;
		gap: var(--space-2);
		padding: var(--space-2) var(--space-3);
		border-radius: var(--radius-md);
		background: var(--surface-raised);
	}
	.turns li.done {
		opacity: 0.6;
	}
	.turns li.now {
		box-shadow: inset 0 0 0 0.15rem var(--accent);
	}
	.n,
	.state {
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
	.actions {
		display: grid;
		margin-top: auto;
	}
	.actions.two {
		grid-template-columns: 1fr 1fr;
		gap: var(--space-2);
	}
</style>
