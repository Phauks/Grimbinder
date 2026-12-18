<script lang="ts">
	import { resolve } from '$app/paths';
	import { PLAYER_INKS } from '#lib/core/scratch/scratch.ts';
	import {
		artists,
		cardOf,
		drawTurn,
		lineDrawn,
		named,
		nextRound,
		nextToSee,
		pointed,
		roundPoints,
		seen,
		winners,
		wordWritten
	} from '#lib/core/word-games/fake-artist.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import DrawingPad from './DrawingPad.svelte';
	import { fakeArtist } from './fake-artist-game.svelte.ts';
	import PassThePhone from './PassThePhone.svelte';
	import PointsTable from './PointsTable.svelte';
	import TableVote from './TableVote.svelte';
	import WordGameScreen from './WordGameScreen.svelte';

	/**
	 * A Fake Artist Goes to New York on one device passed round the table (Trevor, 2026-12-18:
	 * "Both, one device first"): a Question Master, if there is one, writes the word out of
	 * sight; each artist holds to see their card; each draws one line a turn on the shared
	 * drawing, in their own ink; the table points aloud and the device records it; a caught
	 * Fake Artist names the drawing aloud before the word is shown. Points carry over until
	 * someone has 5.
	 */
	const game = $derived(fakeArtist.game);
	const round = $derived(game?.round);
	const name = (seat: number) => game?.players[seat] ?? '';
	const ink = (seat: number) => `var(--scratch-player-${(seat % PLAYER_INKS.length) + 1})`;

	let category = $state('');
	let word = $state('');
	let line = $state<number[]>([]);
	let wordShown = $state(false);

	const seeing = $derived(game ? nextToSee(game) : undefined);
	const card = $derived(game && seeing !== undefined ? cardOf(game, seeing) : undefined);
	const turn = $derived(game ? drawTurn(game) : undefined);
	const added = $derived(game?.round.phase === 'done' ? roundPoints(game) : []);
	const won = $derived(game ? winners(game) : []);
	const order = $derived(game ? artists(game) : []);

	function write() {
		if (!game) return;
		fakeArtist.set(wordWritten(game, category, word));
		category = '';
		word = '';
	}
	function drawn() {
		if (!game) return;
		fakeArtist.set(lineDrawn(game, line));
		line = [];
	}
	function again() {
		if (!game) return;
		wordShown = false;
		fakeArtist.set(nextRound(game));
	}
</script>

{#snippet inks()}
	<ol class="inks" aria-label={t('word-games.players')}>
		{#each order as seat (seat)}
			<li data-now={turn?.seat === seat || undefined}>
				<span class="ink" style:background={ink(seat)}></span>{name(seat)}
			</li>
		{/each}
	</ol>
{/snippet}

{#if !game || !round}
	<NoneState text={t('word-games.noGame', { game: t('word-games.fake-artist') })} />
	<div class="actions">
		<Button variant="accent" icon="add" href={resolve('/new')}>{t('word-games.newGame')}</Button>
	</div>
{:else}
	<WordGameScreen
		testid="fake-artist"
		phase={round.phase}
		pills={[
			...(round.category ? [round.category] : []),
			...(round.master !== undefined
				? [`${t('word-games.questionMaster')}: ${name(round.master)}`]
				: []),
			turn
				? t('word-games.lap', { lap: turn.lap, laps: game.laps })
				: t('word-games.lap', { lap: round.phase === 'deal' ? 1 : game.laps, laps: game.laps })
		]}
	>
		{#if round.phase === 'word' && round.master !== undefined}
			<p class="lead">{t('word-games.passTo')}</p>
			<p class="who"><PlayerBadge name={name(round.master)} /></p>
			<p class="lead">{t('word-games.masterTurn', { name: name(round.master) })}</p>
			<TextField
				label={t('word-games.category')}
				value={category}
				maxlength={40}
				oninput={(v) => (category = v)}
				testid="fake-artist-category"
			/>
			<TextField
				label={t('word-games.secretWord')}
				value={word}
				maxlength={40}
				oninput={(v) => (word = v)}
				testid="fake-artist-word"
			/>
			<div class="actions">
				<Button variant="accent" disabled={!word.trim()} onclick={write}
					>{t('word-games.written')}</Button
				>
			</div>
		{:else if round.phase === 'deal' && seeing !== undefined && card}
			<PassThePhone
				name={name(seeing)}
				last={round.dealt === order.length - 1}
				lastLabel={t('word-games.seenDraw')}
				onseen={() => fakeArtist.set(seen(game))}
			>
				{#if card.fake}
					<span class="kind">{t('word-games.youAre')}</span>
					<strong>{t('word-games.fakeArtist')}</strong>
				{:else}
					<span class="kind">{t('word-games.yourWord')}</span>
					<strong>{card.word}</strong>
				{/if}
				{#if card.category}<span class="kind">{card.category}</span>{/if}
			</PassThePhone>
		{:else if round.phase === 'draw' && turn}
			<p class="lead">{t('word-games.oneLine')}</p>
			<DrawingPad strokes={round.strokes} drawer={turn.seat} bind:line />
			{@render inks()}
			<div class="actions two">
				<Button icon="undo" disabled={!line.length} onclick={() => (line = [])}
					>{t('word-games.redraw')}</Button
				>
				<Button variant="accent" disabled={!line.length} onclick={drawn}
					>{t('word-games.lineDone')}</Button
				>
			</div>
		{:else if round.phase === 'vote'}
			<DrawingPad strokes={round.strokes} />
			<TableVote
				players={order.map((seat) => ({ seat, name: name(seat) }))}
				revealLabel={t('word-games.revealFake')}
				question={t('word-games.pointQuestion')}
				onvote={(seat) => fakeArtist.set(pointed(game, seat))}
			/>
		{:else if round.phase === 'guess'}
			<DrawingPad strokes={round.strokes} />
			<p class="who">{t('word-games.caughtFake', { name: name(round.fake) })}</p>
			<p class="lead">{t('word-games.nameTheDrawing', { name: name(round.fake) })}</p>
			<!-- The word's line is kept in place, so nothing moves when it shows. -->
			<p class="word" data-testid="fake-artist-word-shown">
				{wordShown ? t('word-games.theWordWas', { word: round.word }) : ''}
			</p>
			<div class="actions two">
				{#if wordShown}
					<Button onclick={() => fakeArtist.set(named(game, false))}
						>{t('word-games.guessWrong')}</Button
					>
					<Button variant="accent" onclick={() => fakeArtist.set(named(game, true))}
						>{t('word-games.guessRight')}</Button
					>
				{:else}
					<Button variant="accent" onclick={() => (wordShown = true)}
						>{t('word-games.showWord')}</Button
					>
				{/if}
			</div>
		{:else if round.phase === 'done' && round.outcome}
			<p class="who" data-testid="fake-artist-outcome">
				{t(`word-games.fakeOutcome.${round.outcome}`, { name: name(round.fake) })}
			</p>
			<p class="lead">{t('word-games.theWordWas', { word: round.word })}</p>
			{#if won.length}
				<p class="who" data-testid="fake-artist-winners">
					{t('word-games.wins', { names: won.map(name).join(t('word-games.and')) })}
				</p>
			{/if}
			<PointsTable
				players={game.players}
				points={game.points}
				{added}
				testid="fake-artist-points"
			/>
			<div class="actions two">
				<Button icon="add" href={resolve('/new')}>{t('word-games.newGame')}</Button>
				<Button variant="accent" disabled={won.length > 0} onclick={again}
					>{t('word-games.nextRound')}</Button
				>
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
	.inks {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1) var(--space-3);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.inks li {
		display: flex;
		align-items: center;
		gap: var(--space-1);
		padding: var(--space-1) var(--space-2);
		border-radius: var(--radius-full);
		color: var(--on-surface-muted);
	}
	.inks li[data-now] {
		color: var(--on-surface);
		box-shadow: var(--button-ring);
	}
	.ink {
		width: 0.9em;
		height: 0.9em;
		border-radius: var(--radius-full);
	}
</style>
