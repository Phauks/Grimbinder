<script lang="ts">
	import type {
		InsiderAction,
		InsiderSeatView,
		InsiderTableView
	} from '#lib/core/word-games/insider-party.ts';
	import type { PartyRoom } from '#lib/features/room/party-room.svelte.ts';
	import { roomClock } from '#lib/features/room/room-clock.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import { whenChanged } from '#lib/ui/when-changed.svelte.ts';
	import DealTurn from './DealTurn.svelte';
	import InsiderTable from './InsiderTable.svelte';
	import MyCard from './MyCard.svelte';
	import OwnVoteTurn from './OwnVoteTurn.svelte';
	import RoleCard from './RoleCard.svelte';
	import RoomFoot from './RoomFoot.svelte';
	import SecretCard from './SecretCard.svelte';
	import YesNoTurn from './YesNoTurn.svelte';

	/**
	 * Insider on each player's own device (Trevor, 2026-12-18: "Design for multiple options"):
	 * the questions are asked and answered aloud, round the table or on a call, the Master taps
	 * who found the word, and everyone votes from their own device.
	 */
	interface Props {
		room: PartyRoom<InsiderTableView, InsiderSeatView>;
		table: InsiderTableView;
	}

	let { room, table }: Props = $props();

	const mine = $derived(room.mine);
	const name = (seat: number | undefined) =>
		seat === undefined ? '' : (table.players[seat] ?? '');
	const act = (action: InsiderAction) => room.act(action);
	const mastering = $derived(!!mine && mine.seat === table.master);
	const finder = $derived(!!mine && mine.seat === table.guesser);
	/** This player taps a seat now: who found the word, or whom they point at. */
	const tapping = $derived(
		!!mine &&
			((table.phase === 'ask' && mastering) || (table.phase === 'point' && (!table.tied || finder)))
	);

	/** The seat tapped, before it is sent. */
	let chosen = $state<number>();
	whenChanged(
		() => `${table.phase} ${table.tied}`,
		() => (chosen = undefined)
	);
</script>

{#snippet face()}
	{#if mine}<RoleCard role={t(`word-games.role.${mine.card.role}`)} word={mine.card.word} />{/if}
{/snippet}
{#snippet card()}
	{#if mine}<SecretCard>{@render face()}</SecretCard>{/if}
{/snippet}
{#snippet votesIn()}
	<p class="lead" data-testid="votes-in">
		{t('one-night.votesIn', { count: table.cast, total: table.voters })}
	</p>
{/snippet}

<InsiderTable
	{table}
	clock={roomClock(table.clock, room.received)}
	acting={table.phase === 'deal' || table.tied ? room.waiting : []}
	{card}
	onseat={tapping ? (seat) => (chosen = seat) : undefined}
	picked={chosen ?? (table.tied ? undefined : mine?.point)}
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
				testid="insider"
			/>
		{:else if table.phase === 'ask'}
			<p class="lead">
				{mastering
					? t('word-games.masterAnswers')
					: t('word-games.askTheMaster', { name: name(table.master) })}
			</p>
			{#if mine}<MyCard {wide} testid="insider-my-card">{@render face()}</MyCard>{/if}
			{#if mastering}
				<div class="actions">
					<Button
						variant="accent"
						disabled={chosen === undefined}
						onclick={() => chosen !== undefined && act({ type: 'found', seat: chosen })}
						>{t('word-games.foundIt')}</Button
					>
				</div>
			{/if}
		{:else if table.phase === 'guesser'}
			<p class="lead">{t('word-games.isGuesserInsider', { name: name(table.guesser) })}</p>
			{@render votesIn()}
			{#if mine && !finder}
				<YesNoTurn vote={mine.judged} onvote={(yes) => act({ type: 'judge', yes })} />
			{/if}
		{:else if table.phase === 'point'}
			{#if table.tied}
				<p class="who" data-testid="insider-tied">
					{finder
						? t('word-games.tieMine')
						: t('word-games.tieOther', { name: name(table.guesser) })}
				</p>
			{:else}{@render votesIn()}{/if}
			{#if mine && tapping}
				<OwnVoteTurn
					players={table.players}
					question={t('word-games.whoIsInsider')}
					vote={table.tied ? undefined : mine.point}
					{chosen}
					onvote={(seat) => act({ type: 'point', seat })}
				/>
			{/if}
		{:else if table.end}
			<p class="lead">{t('word-games.theWordWas', { word: table.end.word })}</p>
		{/if}
		<RoomFoot {room} done={table.phase === 'done'} testid="insider" />
	{/snippet}
</InsiderTable>
