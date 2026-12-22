<script lang="ts">
	import {
		type FakeArtistAction,
		type FakeArtistSeatView,
		type FakeArtistTableView
	} from '#lib/core/word-games/fake-artist-party.ts';
	import { tidyLine } from '#lib/core/word-games/fake-artist.ts';
	import SeatVote from '#lib/features/one-night/SeatVote.svelte';
	import type { PartyRoom } from '#lib/features/room/party-room.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import ArtistCard from './ArtistCard.svelte';
	import ArtistInks from './ArtistInks.svelte';
	import DrawingPad from './DrawingPad.svelte';
	import PointsTable from './PointsTable.svelte';
	import SecretCard from './SecretCard.svelte';
	import WordGameScreen from './WordGameScreen.svelte';

	/**
	 * A Fake Artist Goes to New York on each player's own device (Trevor, 2026-12-18: "Design
	 * for multiple options"): each looks at their own card, whoever's turn it is draws while the
	 * others watch the line grow, each points from their own device, and a caught Fake Artist
	 * types their guess. A computer has the drawing on the left with the artists and your card
	 * beside it; a phone has them under it. The room sends this device its own card only
	 * (core/party). The host's device starts each round, and can go on without someone who left.
	 */
	interface Props {
		room: PartyRoom<FakeArtistTableView, FakeArtistSeatView>;
		table: FakeArtistTableView;
	}

	let { room, table }: Props = $props();
	/** How often the line being drawn is sent for the others to watch. */
	const LIVE_EVERY = 350;

	const mine = $derived(room.mine);
	const card = $derived(mine?.card);
	const name = (seat: number | undefined) =>
		seat === undefined ? '' : (table.players[seat] ?? '');
	const act = (action: FakeArtistAction) => room.act(action);
	const myTurn = $derived(!!mine && table.turn?.seat === mine.seat);
	const heldUpBy = $derived(room.waiting.filter((seat) => seat !== mine?.seat));

	let category = $state('');
	let word = $state('');
	let guess = $state('');
	let line = $state<number[]>([]);
	let cardOpen = $state(false);

	/** The drawing as a watcher sees it, the line being drawn last. */
	const watched = $derived(
		table.turn && table.line.length
			? [...table.strokes, { seat: table.turn.seat, points: table.line }]
			: table.strokes
	);

	// A line stays on its artist's own drawing until the room has it.
	const drawn = $derived(table.strokes.length);
	$effect.pre(() => {
		void drawn;
		line = [];
	});

	let next: number[] | undefined;
	let timer: ReturnType<typeof setTimeout> | undefined;
	function send() {
		timer = undefined;
		if (!next) return;
		act({ type: 'drawing', points: next });
		next = undefined;
		timer = setTimeout(send, LIVE_EVERY);
	}
	/** Sends the line so far, at most every `LIVE_EVERY`. */
	function live(points: readonly number[]) {
		next = tidyLine(points);
		if (!timer) send();
	}
	function stopLive() {
		clearTimeout(timer);
		timer = next = undefined;
	}
	$effect(() => stopLive);

	function redraw() {
		line = [];
		stopLive();
		act({ type: 'drawing', points: [] });
	}
	function done() {
		stopLive();
		act({ type: 'line', points: tidyLine(line) });
	}
	function write() {
		act({ type: 'word', category, word });
		category = word = '';
	}
	function say() {
		act({ type: 'guess', word: guess });
		guess = '';
	}
</script>

{#snippet drawing()}
	{#if myTurn && mine}
		<DrawingPad strokes={table.strokes} drawer={mine.seat} bind:line onlive={live} />
	{:else}
		<DrawingPad strokes={watched} />
	{/if}
{/snippet}

<!-- The card where a computer has room for it; a phone keeps it behind a button. -->
{#snippet myCard()}
	{#if card}
		<div class="mine" data-testid="fake-artist-my-card">
			<span class="lead">{t('word-games.yourCard')}</span>
			<p class="line"><ArtistCard card={{ ...card, category: undefined }} /></p>
		</div>
	{/if}
{/snippet}

<WordGameScreen
	testid="fake-artist"
	phase={table.phase}
	pills={[
		...(table.category ? [table.category] : []),
		...(table.master !== undefined
			? [`${t('word-games.questionMaster')}: ${name(table.master)}`]
			: []),
		t('word-games.lap', {
			lap: table.turn?.lap ?? (table.strokes.length ? table.laps : 1),
			laps: table.laps
		})
	]}
>
	{#if !mine}<p class="lead">{t('one-night.watching')}</p>{/if}

	{#if table.phase === 'word'}
		{#if mine?.master}
			<p class="lead">{t('word-games.youWrite')}</p>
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
					>{t('word-games.writtenDeal')}</Button
				>
			</div>
		{:else}
			<p class="who">{t('word-games.writing', { name: name(table.master) })}</p>
		{/if}
	{:else if table.phase === 'deal'}
		{#if card && !mine?.master}
			<div class="deal">
				<SecretCard label={t('word-games.holdYourCard')}><ArtistCard {card} /></SecretCard>
			</div>
		{/if}
		<p class="lead" data-testid="fake-artist-seen">
			{t('word-games.haveLooked', { ready: table.seen, count: table.artists.length })}
		</p>
		{#if mine && !mine.master}
			<div class="actions">
				<Button variant="accent" disabled={mine.seen} onclick={() => act({ type: 'seen' })}
					>{t('word-games.seenMine')}</Button
				>
			</div>
		{/if}
	{:else}
		<div class="board">
			<div class="columns">
				<div class="drawing">{@render drawing()}</div>
				<div class="side">
					{#if table.phase === 'draw'}
						<div class="turn">
							<p class="who" data-testid="fake-artist-turn">
								{myTurn
									? t('word-games.yourTurn')
									: t('word-games.isDrawing', { name: name(table.turn?.seat) })}
							</p>
							{#if card}
								<span class="peek"
									><Button variant="quiet" onclick={() => (cardOpen = true)}
										>{t('word-games.yourCard')}</Button
									></span
								>
							{/if}
						</div>
						<ArtistInks players={table.players} artists={table.artists} {drawn} />
						{@render myCard()}
						{#if myTurn}
							<div class="actions two">
								<Button icon="undo" disabled={!line.length} onclick={redraw}
									>{t('word-games.redraw')}</Button
								>
								<Button variant="accent" disabled={!line.length} onclick={done}
									>{t('word-games.lineDone')}</Button
								>
							</div>
						{/if}
					{:else if table.phase === 'vote'}
						<p class="lead" data-testid="votes-in">
							{t('one-night.votesIn', { count: table.voted, total: table.artists.length })}
						</p>
						{#if mine && !mine.master}
							<SeatVote
								players={table.players}
								seat={mine.seat}
								vote={mine.vote}
								spared={table.master}
								question={t('word-games.whoIsFake')}
								onvote={(seat) => act({ type: 'vote', seat })}
							/>
						{/if}
					{:else if table.phase === 'guess'}
						{#if table.guess !== undefined}
							<p class="who" data-testid="fake-artist-guess">
								{t('word-games.guessed', {
									name: name(table.fake),
									guess: table.guess,
									word: table.word ?? ''
								})}
							</p>
							{#if mine?.marks}
								<div class="actions two">
									<Button onclick={() => act({ type: 'mark', right: false })}
										>{t('word-games.guessWrong')}</Button
									>
									<Button variant="accent" onclick={() => act({ type: 'mark', right: true })}
										>{t('word-games.guessRight')}</Button
									>
								</div>
							{/if}
						{:else if mine && mine.seat === table.fake}
							<p class="who">{t('word-games.nameIt')}</p>
							<TextField
								label={t('word-games.yourGuess')}
								value={guess}
								maxlength={40}
								oninput={(v) => (guess = v)}
								testid="fake-artist-my-guess"
							/>
							<div class="actions">
								<Button variant="accent" disabled={!guess.trim()} onclick={say}
									>{t('word-games.guess')}</Button
								>
							</div>
						{:else}
							<p class="who">{t('word-games.naming', { name: name(table.fake) })}</p>
						{/if}
					{:else if table.end}
						<p class="who" data-testid="fake-artist-outcome">
							{t(`word-games.fakeOutcome.${table.end.outcome}`, { name: name(table.fake) })}
						</p>
						<p class="lead">{t('word-games.theWordWas', { word: table.word ?? '' })}</p>
						{#if table.end.winners.length}
							<p class="who" data-testid="fake-artist-winners">
								{t('word-games.wins', {
									names: table.end.winners.map(name).join(t('word-games.and'))
								})}
							</p>
						{/if}
						<PointsTable
							players={table.players}
							points={table.end.points}
							added={table.end.added}
							testid="fake-artist-points"
						/>
						{#if room.hosting}
							<div class="actions two">
								<Button icon="add" onclick={() => room.newGame()}>{t('word-games.newGame')}</Button>
								<Button
									variant="accent"
									disabled={table.end.winners.length > 0}
									onclick={() => room.hostAct({ type: 'next' })}>{t('word-games.nextRound')}</Button
								>
							</div>
						{:else if !table.end.winners.length}
							<p class="lead">{t('word-games.waitingRound')}</p>
						{/if}
					{/if}
				</div>
			</div>
		</div>
	{/if}

	<!-- The host's way past someone who has left; kept in place, off when no one else is awaited. -->
	{#if room.hosting && table.phase !== 'done'}
		<div class="go-on">
			<Button
				variant="quiet"
				disabled={!heldUpBy.length}
				onclick={() => room.hostAct({ type: 'skip' })}
				data-testid="fake-artist-go-on">{t('word-games.goOn')}</Button
			>
		</div>
	{/if}
</WordGameScreen>

{#if card}
	<Dialog bind:open={cardOpen} title={t('word-games.yourCard')}>
		<p class="line"><ArtistCard card={{ ...card, category: undefined }} /></p>
	</Dialog>
{/if}

<style>
	.board {
		container: drawing-table / inline-size;
	}
	.columns {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
	}
	.side {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
	}
	.turn {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
	}
	.mine {
		display: none;
	}
	/* The category is already a pill at the top. */
	.line {
		display: grid;
		margin: 0;
	}
	.line :global(strong) {
		font-size: 1.5rem;
	}
	.deal {
		display: grid;
		place-items: center;
		min-height: 40dvh;
	}
	.go-on {
		display: flex;
		justify-content: end;
	}
	@container drawing-table (min-width: 48rem) {
		.columns {
			display: grid;
			grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
			align-items: start;
			gap: var(--space-4);
		}
		.mine {
			display: block;
		}
		.peek {
			display: none;
		}
	}
</style>
