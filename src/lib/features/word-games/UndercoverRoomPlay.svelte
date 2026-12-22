<script lang="ts">
	import type {
		UndercoverAction,
		UndercoverSeatView,
		UndercoverTableView
	} from '#lib/core/word-games/undercover-party.ts';
	import type { PartyRoom } from '#lib/features/room/party-room.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import { whenChanged } from '#lib/ui/when-changed.svelte.ts';
	import DealTurn from './DealTurn.svelte';
	import GuessTurn from './GuessTurn.svelte';
	import MyCard from './MyCard.svelte';
	import OwnVoteTurn from './OwnVoteTurn.svelte';
	import RoomFoot from './RoomFoot.svelte';
	import SecretCard from './SecretCard.svelte';
	import UndercoverResult from './UndercoverResult.svelte';
	import UndercoverTable from './UndercoverTable.svelte';
	import WordCard from './WordCard.svelte';

	/**
	 * Undercover on each player's own device (Trevor, 2026-12-18: "Design for multiple
	 * options"): each looks at their own word, the clues are said aloud round the table or on a
	 * call, everyone still in votes from their own device, and Mr. White, voted out, types a
	 * guess the room judges. Those out go on watching.
	 */
	interface Props {
		room: PartyRoom<UndercoverTableView, UndercoverSeatView>;
		table: UndercoverTableView;
	}

	let { room, table }: Props = $props();

	const mine = $derived(room.mine);
	const act = (action: UndercoverAction) => room.act(action);
	const inPlay = $derived(!!mine && table.left.includes(mine.seat));
	const myTurn = $derived(!!mine && table.turn === mine.seat);

	/** The seat tapped, before the vote is sent. */
	let chosen = $state<number>();
	whenChanged(
		() => table.phase,
		() => (chosen = undefined)
	);
</script>

{#snippet face()}
	{#if mine}
		<WordCard odd={mine.card.word ? undefined : t('word-games.mrWhite')} word={mine.card.word} />
	{/if}
{/snippet}

<UndercoverTable
	{table}
	waiting={room.waiting}
	onseat={table.phase === 'vote' && inPlay ? (seat) => (chosen = seat) : undefined}
	picked={chosen ?? mine?.vote}
	spared={mine?.seat}
>
	{#snippet card()}
		{#if mine}<SecretCard>{@render face()}</SecretCard>{/if}
	{/snippet}

	{#snippet turn(wide)}
		{#if !mine}<p class="lead">{t('one-night.watching')}</p>{/if}

		{#if table.phase === 'deal'}
			<DealTurn
				looked={table.seen.length}
				players={table.players.length}
				seen={mine?.seen}
				onseen={() => act({ type: 'seen' })}
				testid="undercover"
			/>
		{:else if table.phase === 'clues'}
			<p class="lead">{myTurn ? t('word-games.sayClue') : t('word-games.cluesIn')}</p>
			{#if mine}
				<MyCard {wide} testid="undercover-my-card">{@render face()}</MyCard>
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
			{#if inPlay}
				<OwnVoteTurn
					players={table.players}
					question={t('word-games.whoOut')}
					vote={mine?.vote}
					{chosen}
					onvote={(seat) => act({ type: 'vote', seat })}
				/>
			{/if}
		{:else if table.phase === 'guess' && table.out}
			{@const name = table.players[table.out.seat] ?? ''}
			<GuessTurn
				{name}
				mine={mine?.seat === table.out.seat}
				ask={t('word-games.mrWhiteOwnGuess')}
				meanwhile={t('word-games.mrWhiteGuessing', { name })}
				onguess={(word) => act({ type: 'guess', word })}
				testid="undercover"
			/>
		{:else}
			<UndercoverResult {table} />
			{#if table.phase === 'out' && mine}
				<div class="actions">
					<Button variant="accent" onclick={() => act({ type: 'on', at: table.clueRound })}
						>{t('word-games.nextClueRound')}</Button
					>
				</div>
			{/if}
		{/if}
		<RoomFoot {room} done={table.phase === 'done'} testid="undercover" />
	{/snippet}
</UndercoverTable>
