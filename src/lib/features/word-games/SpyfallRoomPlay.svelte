<script lang="ts">
	import type {
		SpyfallAction,
		SpyfallSeatView,
		SpyfallTableView
	} from '#lib/core/word-games/spyfall-party.ts';
	import type { PartyRoom } from '#lib/features/room/party-room.svelte.ts';
	import { roomClock } from '#lib/features/room/room-clock.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import { whenChanged } from '#lib/ui/when-changed.svelte.ts';
	import DealTurn from './DealTurn.svelte';
	import MyCard from './MyCard.svelte';
	import RoomFoot from './RoomFoot.svelte';
	import SecretCard from './SecretCard.svelte';
	import SpyfallCard from './SpyfallCard.svelte';
	import SpyfallGuess from './SpyfallGuess.svelte';
	import SpyfallPlaces from './SpyfallPlaces.svelte';
	import SpyfallTable from './SpyfallTable.svelte';
	import YesNoTurn from './YesNoTurn.svelte';

	/**
	 * Spyfall on each player's own device (Trevor, 2026-12-18: "Design for multiple options"):
	 * the questions are asked aloud, round the table or on a call, and whoever asks taps who
	 * answered. Anyone may tap a seat to accuse it, which stops the room's clock for everyone's
	 * yes or no. The Spy's way to name the place is on their own card, out of others' sight.
	 */
	interface Props {
		room: PartyRoom<SpyfallTableView, SpyfallSeatView>;
		table: SpyfallTableView;
	}

	let { room, table }: Props = $props();

	const mine = $derived(room.mine);
	const name = (seat: number | undefined) =>
		seat === undefined ? '' : (table.players[seat] ?? '');
	const act = (action: SpyfallAction) => room.act(action);
	const asking = $derived(!!mine && table.asking === mine.seat);
	const vote = $derived(table.accusing);
	const finalMine = $derived(!!mine && !vote && table.finalTurn === mine.seat);
	/** This player may accuse now: once a round during the questions, or on their last turn. */
	const mayAccuse = $derived(
		!!mine && (finalMine || (table.phase === 'ask' && !table.accusers.includes(mine.seat)))
	);
	const tapping = $derived(mayAccuse || asking);

	/** The seat tapped, before it is asked or accused. */
	let chosen = $state<number>();
	whenChanged(
		() => `${table.phase} ${table.asking} ${table.finalTurn} ${vote?.seat}`,
		() => (chosen = undefined)
	);
</script>

{#snippet accuse()}
	<Button
		variant="accent"
		disabled={!mayAccuse || chosen === undefined}
		onclick={() => chosen !== undefined && act({ type: 'accuse', seat: chosen })}
		>{t('word-games.accuse')}</Button
	>
{/snippet}
{#snippet card()}
	{#if mine}<SecretCard><SpyfallCard card={mine.card} /></SecretCard>{/if}
{/snippet}

<SpyfallTable
	{table}
	clock={roomClock(table.clock, room.received)}
	waiting={room.waiting}
	accuser={vote?.by ?? table.finalTurn}
	{card}
	onseat={tapping ? (seat) => (chosen = seat) : undefined}
	can={(seat) => seat !== mine?.seat}
	picked={chosen}
	picking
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
				testid="spyfall"
			/>
		{:else if vote}
			<p class="who" data-testid="spyfall-accusing">
				{t('word-games.accuses', { name: name(vote.by), accused: name(vote.seat) })}
			</p>
			<p class="lead" data-testid="votes-in">
				{t('one-night.votesIn', { count: vote.cast, total: vote.voters })}
			</p>
			{#if mine && mine.seat !== vote.seat && mine.seat !== vote.by}
				<YesNoTurn
					question={t('word-games.agree')}
					vote={mine.vote}
					onvote={(yes) => act({ type: 'vote', seat: vote.seat, yes })}
				/>
			{/if}
		{:else if table.phase === 'ask'}
			<p class="lead" data-testid="spyfall-asking">
				{asking
					? t('word-games.askAnyone')
					: t(mayAccuse ? 'word-games.asksAccuse' : 'word-games.asks', {
							name: name(table.asking)
						})}
			</p>
			{#if mine}
				<MyCard {wide} testid="spyfall-my-card">
					<SpyfallCard card={mine.card} />
					{#if mine.card.spy}
						<Button onclick={() => act({ type: 'know' })}>{t('word-games.knowPlace')}</Button>
					{/if}
				</MyCard>
			{/if}
			{#if mine}
				<div class="actions" class:two={asking}>
					{@render accuse()}
					{#if asking}
						<Button
							variant="accent"
							disabled={chosen === undefined || !table.mayAsk.includes(chosen)}
							onclick={() => chosen !== undefined && act({ type: 'answered', seat: chosen })}
							>{t('word-games.theyAnswered')}</Button
						>
					{/if}
				</div>
			{/if}
			<!-- After the buttons, which stay in reach above it: they never lie over the places. -->
			{#if !wide}<SpyfallPlaces columns={3} />{/if}
		{:else if table.phase === 'guess'}
			{#if mine?.seat === table.spy}
				<SpyfallGuess
					label={t('word-games.whichPlace')}
					onguess={(place) => act({ type: 'guess', place })}
				/>
			{:else}
				<p class="who">{t('word-games.spyNaming', { name: name(table.spy) })}</p>
			{/if}
		{:else if table.phase === 'final'}
			{#if finalMine}
				<p class="who">{t('word-games.finalMine')}</p>
				<div class="actions two">
					<Button onclick={() => act({ type: 'pass' })}>{t('word-games.accuseNoOne')}</Button>
					{@render accuse()}
				</div>
			{:else}
				<p class="who">{t('word-games.finalOther', { name: name(table.finalTurn) })}</p>
			{/if}
		{:else if table.end}
			<p class="lead">{t('word-games.placeWas', { place: table.end.place })}</p>
		{/if}
		<RoomFoot {room} done={table.phase === 'done'} testid="spyfall" />
	{/snippet}
</SpyfallTable>
