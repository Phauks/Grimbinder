<script lang="ts">
	import type {
		ImposterAction,
		ImposterSeatView,
		ImposterTableView
	} from '#lib/core/word-games/imposter-party.ts';
	import type { PartyRoom } from '#lib/features/room/party-room.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import DealTurn from './DealTurn.svelte';
	import GuessTurn from './GuessTurn.svelte';
	import ImposterTable from './ImposterTable.svelte';
	import MyCard from './MyCard.svelte';
	import OwnVoteTurn from './OwnVoteTurn.svelte';
	import RoomFoot from './RoomFoot.svelte';
	import SecretCard from './SecretCard.svelte';
	import WordCard from './WordCard.svelte';
	import { whenChanged } from '#lib/ui/when-changed.svelte.ts';

	/**
	 * Imposter on each player's own device (Trevor, 2026-12-18: "Design for multiple options"):
	 * each looks at their own card, the clues are said aloud round the table or on a call and
	 * passed on by whoever said theirs, each votes from their own device, and a caught Imposter
	 * types their guess, or taps it on the word grid. The room sends this device its own card
	 * only (core/party).
	 */
	interface Props {
		room: PartyRoom<ImposterTableView, ImposterSeatView>;
		table: ImposterTableView;
	}

	let { room, table }: Props = $props();

	const mine = $derived(room.mine);
	const name = (seat: number | undefined) =>
		seat === undefined ? '' : (table.players[seat] ?? '');
	const act = (action: ImposterAction) => room.act(action);
	const myTurn = $derived(!!mine && table.turn?.seat === mine.seat);
	const voting = $derived(table.phase === 'vote' && !!mine);
	/** The caught Imposter's own device, before they guess on the word grid. */
	const tapping = $derived(
		!!table.grid && table.phase === 'guess' && !!mine && mine.seat === table.imposter
	);

	/** The seat tapped, before the vote is sent. */
	let chosen = $state<number>();
	/** The word tapped, before it is guessed. */
	let word = $state<string>();
	whenChanged(
		() => table.phase,
		() => (chosen = word = undefined)
	);
</script>

{#snippet face(category?: string)}
	{#if mine}
		<WordCard
			odd={mine.card.imposter ? t('word-games.imposter') : undefined}
			word={mine.card.word}
			{category}
		/>
	{/if}
{/snippet}

<ImposterTable
	{table}
	waiting={room.waiting}
	onseat={voting ? (seat) => (chosen = seat) : undefined}
	picked={chosen ?? mine?.vote}
	spared={mine?.seat}
	onword={tapping ? (tapped) => (word = tapped) : undefined}
	{word}
>
	{#snippet card()}
		{#if mine}<SecretCard>{@render face(mine.card.category)}</SecretCard>{/if}
	{/snippet}

	{#snippet turn(wide)}
		{#if !mine}<p class="lead">{t('one-night.watching')}</p>{/if}

		{#if table.phase === 'deal'}
			<DealTurn
				looked={table.seen.length}
				players={table.players.length}
				seen={mine?.seen}
				onseen={() => act({ type: 'seen' })}
				testid="imposter"
			/>
		{:else if table.phase === 'clues'}
			<p class="lead">{myTurn ? t('word-games.sayClue') : t('word-games.clues')}</p>
			{#if mine}
				<MyCard {wide} testid="imposter-my-card">{@render face()}</MyCard>
				<div class="actions">
					<Button variant="accent" disabled={!myTurn} onclick={() => act({ type: 'said' })}
						>{t('word-games.saidIt')}</Button
					>
				</div>
			{/if}
		{:else if table.phase === 'vote'}
			<p class="lead" data-testid="votes-in">
				{t('one-night.votesIn', { count: table.voted, total: table.players.length })}
			</p>
			{#if mine}
				<OwnVoteTurn
					players={table.players}
					question={t('word-games.isImposter')}
					vote={mine.vote}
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
		{:else if table.phase === 'guess'}
			<GuessTurn
				name={name(table.imposter)}
				mine={!!mine && mine.seat === table.imposter}
				said={table.guess}
				word={table.word}
				marks={mine?.marks ?? false}
				ask={t('word-games.lastGuess')}
				meanwhile={t('word-games.guessing', { name: name(table.imposter) })}
				onguess={(word) => act({ type: 'guess', word })}
				onmark={(right) => act({ type: 'mark', right })}
				testid="imposter"
			/>
		{:else if table.guess !== undefined}
			<p class="lead">
				{t('word-games.guessed', {
					name: name(table.imposter),
					guess: table.guess,
					word: table.word ?? ''
				})}
			</p>
		{:else}
			<p class="lead">{t('word-games.theWordWas', { word: table.word ?? '' })}</p>
		{/if}
		<RoomFoot {room} done={table.phase === 'done'} testid="imposter" />
	{/snippet}
</ImposterTable>
