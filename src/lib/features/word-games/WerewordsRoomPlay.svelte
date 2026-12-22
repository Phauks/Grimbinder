<script lang="ts">
	import type {
		WerewordsAction,
		WerewordsSeatView,
		WerewordsTableView
	} from '#lib/core/word-games/werewords-party.ts';
	import type { PartyRoom } from '#lib/features/room/party-room.svelte.ts';
	import { roomClock } from '#lib/features/room/room-clock.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { whenChanged } from '#lib/ui/when-changed.svelte.ts';
	import DealTurn from './DealTurn.svelte';
	import MyCard from './MyCard.svelte';
	import OwnVoteTurn from './OwnVoteTurn.svelte';
	import RoomFoot from './RoomFoot.svelte';
	import SecretCard from './SecretCard.svelte';
	import WerewordsBoard from './WerewordsBoard.svelte';
	import WerewordsCard from './WerewordsCard.svelte';
	import WerewordsTable from './WerewordsTable.svelte';

	/**
	 * Werewords on each player's own device (Trevor, 2026-12-18: "Design for multiple
	 * options"): the questions are asked aloud, round the table or on a call, the Mayor answers
	 * from the board on their device, and each answer shows on everyone's. The werewolves, or
	 * the whole table, then vote from their own devices.
	 */
	interface Props {
		room: PartyRoom<WerewordsTableView, WerewordsSeatView>;
		table: WerewordsTableView;
	}

	let { room, table }: Props = $props();

	const mine = $derived(room.mine);
	const act = (action: WerewordsAction) => room.act(action);
	const mayor = $derived(!!mine && mine.seat === table.mayor);
	const voting = $derived(
		!!mine &&
			(table.phase === 'werewolf' ||
				(table.phase === 'seer' && !!table.werewolves?.includes(mine.seat)))
	);

	/** The seat tapped, before the vote is sent. */
	let chosen = $state<number>();
	whenChanged(
		() => table.phase,
		() => (chosen = undefined)
	);
</script>

{#snippet card()}
	{#if mine}
		<SecretCard><WerewordsCard card={mine.card} players={table.players} /></SecretCard>
	{/if}
{/snippet}

<WerewordsTable
	{table}
	clock={roomClock(table.clock, room.received)}
	hunt={table.hunt && roomClock(table.hunt, room.received)}
	acting={table.phase === 'deal' || table.phase === 'seer' ? room.waiting : []}
	{card}
	onseat={voting ? (seat) => (chosen = seat) : undefined}
	picked={chosen ?? mine?.vote}
	spared={mine?.seat}
	ontimeup={() => (mine ? act({ type: 'time' }) : room.hostAct({ type: 'time' }))}
	onrun={room.hosting ? (run) => room.hostAct({ type: 'clock', run }) : undefined}
>
	{#snippet turn(wide)}
		{#if !mine}<p class="lead">{t('one-night.watching')}</p>{/if}

		{#if table.phase === 'deal'}
			<DealTurn
				looked={table.seen.length}
				players={table.players.length}
				seen={mine?.seen}
				onseen={() => act({ type: 'seen' })}
				testid="werewords"
			/>
		{:else if table.phase === 'ask'}
			<!-- The Mayor's last answer, its line kept so nothing moves when the first one comes. -->
			<p class="last who" data-testid="werewords-last">
				{table.last ? t(`word-games.answer.${table.last}`) : ''}
			</p>
			{#if !mayor}
				<p class="lead">
					{t('word-games.askMayor', { name: table.players[table.mayor] ?? '' })}
				</p>
			{/if}
			{#if mine}
				<MyCard {wide} testid="werewords-my-card">
					<WerewordsCard card={mine.card} players={table.players} />
				</MyCard>
			{/if}
			{#if mayor}
				<WerewordsBoard
					left={table.answers}
					onanswer={(answer) => act({ type: 'answer', answer })}
					oncorrect={() => act({ type: 'correct' })}
				/>
			{/if}
		{:else if table.phase === 'seer' || table.phase === 'werewolf'}
			{#if table.phase === 'seer'}
				<p class="lead">{t('word-games.wordFound', { word: table.word ?? '' })}</p>
			{/if}
			<p class="lead" data-testid="votes-in">
				{t('one-night.votesIn', { count: table.cast, total: table.voters })}
			</p>
			{#if voting}
				<OwnVoteTurn
					players={table.players}
					question={table.phase === 'seer'
						? t('word-games.seerQuestion')
						: t('word-games.werewolfQuestion')}
					vote={mine?.vote}
					{chosen}
					onvote={(seat) => act({ type: 'vote', seat })}
				/>
			{/if}
		{:else}
			<p class="lead">{t('word-games.theWordWas', { word: table.word ?? '' })}</p>
		{/if}
		<RoomFoot {room} done={table.phase === 'done'} testid="werewords" />
	{/snippet}
</WerewordsTable>

<style>
	.last {
		min-height: 1lh;
	}
</style>
