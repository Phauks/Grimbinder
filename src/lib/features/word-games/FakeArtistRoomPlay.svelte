<script lang="ts">
	import {
		type FakeArtistAction,
		type FakeArtistSeatView,
		type FakeArtistTableView
	} from '#lib/core/word-games/fake-artist-party.ts';
	import { tidyLine } from '#lib/core/word-games/fake-artist.ts';
	import type { PartyRoom } from '#lib/features/room/party-room.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import DrawingPad from './DrawingPad.svelte';
	import FakeArtistOutcome from './FakeArtistOutcome.svelte';
	import FakeArtistTable from './FakeArtistTable.svelte';
	import DealTurn from './DealTurn.svelte';
	import GuessTurn from './GuessTurn.svelte';
	import MasterWrites from './MasterWrites.svelte';
	import MyCard from './MyCard.svelte';
	import OwnVoteTurn from './OwnVoteTurn.svelte';
	import RoomFoot from './RoomFoot.svelte';
	import SecretCard from './SecretCard.svelte';
	import WordCard from './WordCard.svelte';
	import { whenChanged } from '#lib/ui/when-changed.svelte.ts';

	/**
	 * A Fake Artist Goes to New York on each player's own device (Trevor, 2026-12-18: "Design
	 * for multiple options"): each looks at their own card, whoever's turn it is draws while the
	 * others watch the line grow, each points from their own device, and a caught Fake Artist
	 * types their guess. A computer has your card beside the table; a phone keeps it behind a
	 * button. The room sends this device its own card only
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

	let line = $state<number[]>([]);
	/** The seat tapped, before the vote is sent. */
	let chosen = $state<number>();
	const pointing = $derived(table.phase === 'vote' && !!mine && !mine.master);

	/** The drawing as a watcher sees it, the line being drawn last. */
	const watched = $derived(
		table.turn && table.line.length
			? [...table.strokes, { seat: table.turn.seat, points: table.line }]
			: table.strokes
	);

	// A line stays on its artist's own drawing until the room has it.
	whenChanged(
		() => table.strokes.length,
		() => (line = [])
	);
	whenChanged(
		() => table.phase,
		() => (chosen = undefined)
	);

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
</script>

{#snippet face(category?: string)}
	<WordCard
		odd={card?.fake ? t('word-games.fakeArtist') : undefined}
		word={card?.word}
		{category}
	/>
{/snippet}
<!-- The category is already under the game's name. -->
{#snippet myCard(wide: boolean)}
	{#if card}<MyCard {wide} testid="fake-artist-my-card">{@render face()}</MyCard>{/if}
{/snippet}

<FakeArtistTable
	{table}
	waiting={room.waiting}
	onseat={pointing ? (seat) => (chosen = seat) : undefined}
	picked={chosen ?? mine?.vote}
	spared={[mine?.seat, table.master]}
>
	{#snippet pad()}
		{#if myTurn && mine}
			<DrawingPad strokes={table.strokes} drawer={mine.seat} bind:line onlive={live} />
		{:else}
			<DrawingPad strokes={watched} />
		{/if}
	{/snippet}

	{#snippet centre()}
		{#if table.phase === 'deal' && card && !mine?.master}
			<SecretCard>{@render face(card.category)}</SecretCard>
		{:else if table.phase === 'word' && !mine?.master}
			<p class="who">{t('word-games.writing', { name: name(table.master) })}</p>
		{:else if table.master !== undefined}
			<p class="lead">{t('word-games.questionMaster')}</p>
			<p class="who"><PlayerBadge name={name(table.master)} /></p>
		{/if}
	{/snippet}

	{#snippet turn(wide)}
		{#if !mine}<p class="lead">{t('one-night.watching')}</p>{/if}

		{#if table.phase === 'word'}
			{#if mine?.master}
				<p class="lead">{t('word-games.youWrite')}</p>
				<MasterWrites
					label={t('word-games.writtenDeal')}
					onwrite={(category, word) => act({ type: 'word', category, word })}
				/>
			{/if}
		{:else if table.phase === 'deal'}
			<DealTurn
				looked={table.seen}
				players={table.artists.length}
				seen={mine && !mine.master ? mine.seen : undefined}
				onseen={() => act({ type: 'seen' })}
				testid="fake-artist"
			/>
		{:else if table.phase === 'draw'}
			<div class="now">
				<p class="who" data-testid="fake-artist-turn">
					{myTurn
						? t('word-games.yourTurn')
						: t('word-games.isDrawing', { name: name(table.turn?.seat) })}
				</p>
				{#if !wide}{@render myCard(false)}{/if}
			</div>
			{#if wide}{@render myCard(true)}{/if}
			<div class="actions two">
				<Button icon="undo" disabled={!myTurn || !line.length} onclick={redraw}
					>{t('word-games.redraw')}</Button
				>
				<Button variant="accent" disabled={!myTurn || !line.length} onclick={done}
					>{t('word-games.lineDone')}</Button
				>
			</div>
		{:else if table.phase === 'vote'}
			<p class="lead" data-testid="votes-in">
				{t('one-night.votesIn', { count: table.voted, total: table.artists.length })}
			</p>
			{#if pointing}
				<OwnVoteTurn
					players={table.players}
					question={t('word-games.whoIsFake')}
					vote={mine?.vote}
					{chosen}
					onvote={(seat) => act({ type: 'vote', seat })}
				/>
			{/if}
		{:else if table.phase === 'guess'}
			<GuessTurn
				name={name(table.fake)}
				mine={!!mine && mine.seat === table.fake}
				said={table.guess}
				word={table.word}
				marks={mine?.marks ?? false}
				ask={t('word-games.nameIt')}
				meanwhile={t('word-games.naming', { name: name(table.fake) })}
				onguess={(word) => act({ type: 'guess', word })}
				onmark={(right) => act({ type: 'mark', right })}
				testid="fake-artist"
			/>
		{:else if table.end}
			<FakeArtistOutcome {table} />
		{/if}
		<RoomFoot
			{room}
			done={table.phase === 'done'}
			won={!!table.end?.winners.length}
			testid="fake-artist"
		/>
	{/snippet}
</FakeArtistTable>

<style>
	.now {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
	}
</style>
