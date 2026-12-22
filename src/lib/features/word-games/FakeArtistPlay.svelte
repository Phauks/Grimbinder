<script lang="ts">
	import { resolve } from '$app/paths';
	import { fakeArtistTableView, fresh } from '#lib/core/word-games/fake-artist-party.ts';
	import {
		artists,
		cardOf,
		drawTurn,
		lineDrawn,
		named,
		nextRound,
		nextToSee,
		pointed,
		seen,
		wordWritten
	} from '#lib/core/word-games/fake-artist.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import DrawingPad from './DrawingPad.svelte';
	import { fakeArtist } from './fake-artist-game.svelte.ts';
	import FakeArtistOutcome from './FakeArtistOutcome.svelte';
	import FakeArtistTable from './FakeArtistTable.svelte';
	import MasterWrites from './MasterWrites.svelte';
	import PassTurn from './PassTurn.svelte';
	import SeatVoteTurn from './SeatVoteTurn.svelte';
	import SecretCard from './SecretCard.svelte';
	import WordCard from './WordCard.svelte';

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

	let line = $state<number[]>([]);
	let wordShown = $state(false);
	/** Who the table pointed at, `null` for no one, before it is revealed. */
	let vote = $state<number | null>();

	const seeing = $derived(game ? nextToSee(game) : undefined);
	const card = $derived(game && seeing !== undefined ? cardOf(game, seeing) : undefined);
	const drawer = $derived(game ? drawTurn(game)?.seat : undefined);
	const waiting = $derived.by(() => {
		if (!round) return [];
		const seat = { word: round.master, deal: seeing, draw: drawer, guess: round.fake };
		const now = round.phase === 'vote' || round.phase === 'done' ? undefined : seat[round.phase];
		return now === undefined ? [] : [now];
	});

	function drawn() {
		if (!game) return;
		fakeArtist.set(lineDrawn(game, line));
		line = [];
	}
	function reveal(seat: number | null) {
		if (game) fakeArtist.set(pointed(game, seat));
		vote = undefined;
	}
	function again() {
		if (!game) return;
		wordShown = false;
		fakeArtist.set(nextRound(game));
	}
</script>

{#if game && round}
	{@const table = fakeArtistTableView(fresh(game))}
	<FakeArtistTable
		{table}
		{waiting}
		onseat={round.phase === 'vote' ? (seat) => (vote = seat) : undefined}
		picked={vote}
		spared={[round.master]}
	>
		{#snippet pad()}
			{#if drawer !== undefined}<DrawingPad strokes={round.strokes} {drawer} bind:line />
			{:else}<DrawingPad strokes={round.strokes} />{/if}
		{/snippet}
		{#snippet centre()}
			{#if seeing !== undefined && card}
				<SecretCard name={name(seeing)}>
					<WordCard
						odd={card.fake ? t('word-games.fakeArtist') : undefined}
						word={card.fake ? undefined : card.word}
						category={card.category}
					/>
				</SecretCard>
			{:else if round.master !== undefined}
				<p class="lead">{t('word-games.questionMaster')}</p>
				<p class="who"><PlayerBadge name={name(round.master)} /></p>
			{/if}
		{/snippet}
		{#snippet turn()}
			{#if round.phase === 'word' && round.master !== undefined}
				<p class="lead">{t('word-games.passTo')}</p>
				<p class="who"><PlayerBadge name={name(round.master)} /></p>
				<p class="lead">{t('word-games.masterTurn', { name: name(round.master) })}</p>
				<MasterWrites
					label={t('word-games.written')}
					onwrite={(category, word) => fakeArtist.set(wordWritten(game, category, word))}
				/>
			{:else if round.phase === 'deal' && seeing !== undefined}
				<PassTurn
					name={name(seeing)}
					last={round.dealt === artists(game).length - 1}
					lastLabel={t('word-games.seenDraw')}
					onseen={() => fakeArtist.set(seen(game))}
				/>
			{:else if round.phase === 'draw' && drawer !== undefined}
				<p class="who" data-testid="fake-artist-turn">
					{t('word-games.isDrawing', { name: name(drawer) })}
				</p>
				<p class="lead">{t('word-games.oneLine')}</p>
				<div class="actions two">
					<Button icon="undo" disabled={!line.length} onclick={() => (line = [])}
						>{t('word-games.redraw')}</Button
					>
					<Button variant="accent" disabled={!line.length} onclick={drawn}
						>{t('word-games.lineDone')}</Button
					>
				</div>
			{:else if round.phase === 'vote'}
				<p class="who">{t('word-games.pointQuestion')}</p>
				<SeatVoteTurn bind:vote revealLabel={t('word-games.revealFake')} onvote={reveal} />
			{:else if round.phase === 'guess'}
				<p class="who">{t('word-games.caughtFake', { name: name(round.fake) })}</p>
				<p class="lead">{t('word-games.nameTheDrawing', { name: name(round.fake) })}</p>
				<!-- The word's line is kept in place, so nothing moves when it shows. -->
				<p class="word" data-testid="fake-artist-word-shown">
					{wordShown ? t('word-games.theWordWas', { word: round.word }) : ''}
				</p>
				<div class="actions" class:two={wordShown}>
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
			{:else if table.end}
				<FakeArtistOutcome {table} />
				<div class="actions two">
					<Button icon="add" href={resolve('/new')}>{t('word-games.newGame')}</Button>
					<Button variant="accent" disabled={table.end.winners.length > 0} onclick={again}
						>{t('word-games.nextRound')}</Button
					>
				</div>
			{/if}
		{/snippet}
	</FakeArtistTable>
{/if}

<style>
	.word {
		margin: 0;
		min-height: 1lh;
		font-size: 1.4rem;
	}
</style>
