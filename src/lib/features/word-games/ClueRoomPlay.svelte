<script lang="ts">
	import type {
		ClueAction,
		ClueSeatView,
		ClueTableView
	} from '#lib/core/word-games/clues-party.ts';
	import { called, restOf, roleOf, type WordRules } from '#lib/core/word-games/rules.ts';
	import { tidyLine } from '#lib/core/word-games/strokes.ts';
	import type { PartyRoom } from '#lib/features/room/party-room.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import { whenChanged } from '#lib/ui/when-changed.svelte.ts';
	import { wanted } from './clue-text.ts';
	import ClueCard from './ClueCard.svelte';
	import ClueResult from './ClueResult.svelte';
	import ClueTable from './ClueTable.svelte';
	import DealTurn from './DealTurn.svelte';
	import DrawingPad from './DrawingPad.svelte';
	import GuessTurn from './GuessTurn.svelte';
	import MasterWrites from './MasterWrites.svelte';
	import MyCard from './MyCard.svelte';
	import OwnVoteTurn from './OwnVoteTurn.svelte';
	import RoomFoot from './RoomFoot.svelte';
	import SecretCard from './SecretCard.svelte';

	/**
	 * A secret word game on each player's own device (Trevor, 2026-12-18: "Design for multiple
	 * options"): each looks at their own card; clues are said aloud round the table or on a call
	 * and passed on by whoever said theirs, or drawn while the others watch the line grow;
	 * everyone still in votes from their own device; and a player voted for types their guess, or
	 * taps it on the word grid. A computer has your card beside the table; a phone keeps it behind
	 * a button. The room sends this device its own card only (core/party). The host's device
	 * starts each round, and can go on without someone who left.
	 */
	interface Props {
		rules: WordRules;
		room: PartyRoom<ClueTableView, ClueSeatView>;
		table: ClueTableView;
	}

	let { rules, room, table }: Props = $props();
	/** How often the line being drawn is sent for the others to watch. */
	const LIVE_EVERY = 350;

	const mine = $derived(room.mine);
	const name = (seat: number | undefined) =>
		seat === undefined ? '' : (table.players[seat] ?? '');
	const act = (action: ClueAction) => room.act(action);
	const draws = $derived(rules.clues.by === 'draw');
	const once = $derived(rules.vote.until === 'once');
	const myTurn = $derived(!!mine && table.now?.seat === mine.seat);
	const writes = $derived(!!mine && mine.seat === table.master);
	const voting = $derived(table.phase === 'vote' && !!mine && table.left.includes(mine.seat));
	const caught = $derived(!!mine && mine.seat === table.out?.seat);
	/** The caught player's own device, before they guess on the word grid. */
	const tapping = $derived(!!table.grid && table.phase === 'guess' && caught);

	let line = $state<number[]>([]);
	/** The seat tapped, before the vote is sent. */
	let chosen = $state<number>();
	/** The word tapped, before it is guessed. */
	let word = $state<string>();
	whenChanged(
		() => table.phase,
		() => (chosen = word = undefined)
	);
	// A line stays on its artist's own drawing until the room has it.
	whenChanged(
		() => table.strokes.length,
		() => (line = [])
	);

	/** The drawing as a watcher sees it, the line being drawn last. */
	const watched = $derived(
		table.now && table.line.length
			? [...table.strokes, { seat: table.now.seat, points: table.line }]
			: table.strokes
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

{#snippet dealt()}
	{#if mine?.card}
		<SecretCard><ClueCard {rules} card={mine.card} category={mine.card.category} /></SecretCard>
	{/if}
{/snippet}
<!-- The category is already under the game's name. -->
{#snippet myCard(wide: boolean)}
	{#if mine?.card}
		<MyCard {wide} testid="{rules.id}-my-card"><ClueCard {rules} card={mine.card} /></MyCard>
	{/if}
{/snippet}

<ClueTable
	{rules}
	{table}
	waiting={room.waiting}
	card={mine?.card ? dealt : undefined}
	onseat={voting ? (seat) => (chosen = seat) : undefined}
	picked={chosen ?? mine?.vote}
	spared={mine?.seat}
	onword={tapping ? (tapped) => (word = tapped) : undefined}
	{word}
>
	{#snippet pad()}
		{#if myTurn && mine}
			<DrawingPad strokes={table.strokes} drawer={mine.seat} bind:line onlive={live} />
		{:else}
			<DrawingPad strokes={watched} />
		{/if}
	{/snippet}

	{#snippet turn(wide)}
		{#if !mine}<p class="lead">{t('one-night.watching')}</p>{/if}

		{#if table.phase === 'word'}
			{#if writes}
				<p class="lead">{t('word-games.youWrite', { role: rules.word.master?.one ?? '' })}</p>
				<MasterWrites
					label={t('word-games.writtenDeal')}
					onwrite={(category, word) => act({ type: 'word', category, word })}
					testid={rules.id}
				/>
			{:else}
				<p class="who">{t('word-games.writing', { name: name(table.master) })}</p>
			{/if}
		{:else if table.phase === 'deal'}
			<DealTurn
				looked={table.seen.length}
				players={table.left.length}
				seen={mine?.card && mine.seen}
				onseen={() => act({ type: 'seen' })}
				testid={rules.id}
			/>
		{:else if table.phase === 'clues' && draws}
			<div class="now">
				<p class="who" data-testid="{rules.id}-turn">
					{myTurn
						? t('word-games.yourTurn')
						: t('word-games.isDrawing', { name: name(table.now?.seat) })}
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
		{:else if table.phase === 'clues'}
			<p class="lead">
				{myTurn ? t('word-games.sayClue') : once ? t('word-games.clues') : t('word-games.cluesIn')}
			</p>
			{#if mine}
				{@render myCard(wide)}
				<div class="actions">
					<Button variant="accent" disabled={!myTurn} onclick={() => act({ type: 'said' })}
						>{t('word-games.saidIt')}</Button
					>
				</div>
			{/if}
		{:else if table.phase === 'vote'}
			<p class="lead" data-testid="votes-in">
				{t('one-night.votesIn', { count: table.voted, total: table.left.length })}
			</p>
			{#if voting}
				<OwnVoteTurn
					players={table.players}
					question={once ? t('word-games.whoIs', { role: wanted(rules) }) : t('word-games.whoOut')}
					vote={mine?.vote}
					{chosen}
					onvote={(seat) => act({ type: 'vote', seat })}
				/>
			{/if}
		{:else if tapping}
			<p class="who">{t('word-games.tapWord')}</p>
			<div class="actions">
				<Button
					variant="accent"
					disabled={!word}
					onclick={() => word && act({ type: 'guess', word })}>{t('word-games.guess')}</Button
				>
			</div>
		{:else if table.phase === 'guess' && table.out}
			<GuessTurn
				name={name(table.out.seat)}
				mine={caught}
				said={table.guess}
				word={table.word}
				marks={mine?.marks ?? false}
				ask={!once
					? t('word-games.outOwnGuess', { many: restOf(rules).many })
					: draws
						? t('word-games.nameIt')
						: t('word-games.lastGuess')}
				meanwhile={t('word-games.guessing', {
					name: name(table.out.seat),
					role: called(roleOf(rules, table.out.role))
				})}
				onguess={(word) => act({ type: 'guess', word })}
				onmark={(right) => act({ type: 'mark', right })}
				testid={rules.id}
			/>
		{:else}
			<ClueResult {rules} {table} />
			{#if table.phase === 'out' && mine}
				<div class="actions">
					<Button variant="accent" onclick={() => act({ type: 'on', at: table.turn })}
						>{t('word-games.nextClueRound')}</Button
					>
				</div>
			{/if}
		{/if}
		<RoomFoot
			{room}
			done={table.phase === 'done'}
			won={!!table.end?.winners.length}
			testid={rules.id}
		/>
	{/snippet}
</ClueTable>

<style>
	.now {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
	}
</style>
