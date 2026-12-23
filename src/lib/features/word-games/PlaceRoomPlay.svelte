<script lang="ts">
	import type {
		PlaceAction,
		PlaceSeatView,
		PlaceTableView
	} from '#lib/core/word-games/place-party.ts';
	import type { PlaceRules } from '#lib/core/word-games/place-rules.ts';
	import type { PartyRoom } from '#lib/features/room/party-room.svelte.ts';
	import { roomClock } from '#lib/features/room/room-clock.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import { whenChanged } from '#lib/ui/when-changed.svelte.ts';
	import DealTurn from './DealTurn.svelte';
	import MyCard from './MyCard.svelte';
	import RoomFoot from './RoomFoot.svelte';
	import SecretCard from './SecretCard.svelte';
	import { calledOutside } from './place-text.ts';
	import PlaceCard from './PlaceCard.svelte';
	import PlaceGuess from './PlaceGuess.svelte';
	import PlaceList from './PlaceList.svelte';
	import PlaceTable from './PlaceTable.svelte';
	import YesNoTurn from './YesNoTurn.svelte';

	/**
	 * A secret word game of places on each player's own device (Trevor, 2026-12-18: "Design for multiple options"):
	 * the questions are asked aloud, round the table or on a call, and whoever asks taps who
	 * answered. Anyone may tap a seat to accuse it, which stops the room's clock for everyone's
	 * yes or no. The way to name the place is on the
	 * card of the one who doesn't know it, out of others' sight.
	 */
	interface Props {
		rules: PlaceRules;
		room: PartyRoom<PlaceTableView, PlaceSeatView>;
		table: PlaceTableView;
	}

	let { rules, room, table }: Props = $props();

	const role = $derived(calledOutside(rules));
	const mine = $derived(room.mine);
	const name = (seat: number | undefined) =>
		seat === undefined ? '' : (table.players[seat] ?? '');
	const act = (action: PlaceAction) => room.act(action);
	const asking = $derived(!!mine && table.asking === mine.seat);
	const vote = $derived(table.accusing);
	const finalMine = $derived(!!mine && !vote && table.finalTurn === mine.seat);
	/** This player may accuse now: during the questions, or on their last turn. */
	const mayAccuse = $derived(!!mine && (finalMine || table.mayAccuse.includes(mine.seat)));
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
	{#if mine}<SecretCard><PlaceCard {rules} card={mine.card} /></SecretCard>{/if}
{/snippet}

<PlaceTable
	{rules}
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
				testid={rules.id}
			/>
		{:else if vote}
			<p class="who" data-testid="{rules.id}-accusing">
				{t('word-games.accuses', { name: name(vote.by), accused: name(vote.seat), role })}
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
			<p class="lead" data-testid="{rules.id}-asking">
				{asking
					? t('word-games.askAnyone')
					: t(mayAccuse ? 'word-games.asksAccuse' : 'word-games.asks', {
							name: name(table.asking)
						})}
			</p>
			{#if mine}
				<MyCard {wide} testid="{rules.id}-my-card">
					<PlaceCard {rules} card={mine.card} />
					{#if mine.card.odd}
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
			{#if !wide}<PlaceList {rules} columns={3} />{/if}
		{:else if table.phase === 'guess'}
			{#if mine?.seat === table.odd}
				<PlaceGuess
					{rules}
					label={t('word-games.whichPlace')}
					onguess={(place) => act({ type: 'guess', place })}
				/>
			{:else}
				<p class="who">{t('word-games.namingPlace', { name: name(table.odd), role })}</p>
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
		<RoomFoot {room} done={table.phase === 'done'} testid={rules.id} />
	{/snippet}
</PlaceTable>
