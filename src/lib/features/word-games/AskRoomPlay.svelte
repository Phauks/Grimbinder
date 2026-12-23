<script lang="ts">
	import type { AskAction, AskSeatView, AskTableView } from '#lib/core/word-games/ask-party.ts';
	import type { AskRules } from '#lib/core/word-games/ask-rules.ts';
	import type { PartyRoom } from '#lib/features/room/party-room.svelte.ts';
	import { roomClock } from '#lib/features/room/room-clock.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import { whenChanged } from '#lib/ui/when-changed.svelte.ts';
	import AnswerBoard from './AnswerBoard.svelte';
	import { calledRole, namedBy, sought } from './ask-text.ts';
	import AskCard from './AskCard.svelte';
	import AskTable from './AskTable.svelte';
	import DealTurn from './DealTurn.svelte';
	import MyCard from './MyCard.svelte';
	import OwnVoteTurn from './OwnVoteTurn.svelte';
	import RoomFoot from './RoomFoot.svelte';
	import SecretCard from './SecretCard.svelte';
	import YesNoTurn from './YesNoTurn.svelte';

	/**
	 * A secret word game of questions on each player's own device (Trevor, 2026-12-18: "Design
	 * for multiple options"): the questions are asked aloud, round the table or on a call; the
	 * one who answers gives any counted answer on their device, for every device to show, and
	 * says when the word is found; and everyone who votes does so from their own device.
	 */
	interface Props {
		rules: AskRules;
		room: PartyRoom<AskTableView, AskSeatView>;
		table: AskTableView;
	}

	let { rules, room, table }: Props = $props();

	const mine = $derived(room.mine);
	const name = (seat: number | undefined) =>
		seat === undefined ? '' : (table.players[seat] ?? '');
	const act = (action: AskAction) => room.act(action);
	const answering = $derived(!!mine && mine.seat === table.answerer);
	const finder = $derived(!!mine && mine.seat === table.finder);
	/** The one who answers taps who found the word, where that counts. */
	const picksFinder = $derived(table.phase === 'ask' && answering && table.offered.length > 0);
	const naming = $derived(
		!!mine && table.phase === 'name' && (table.tied ? finder : table.namers.includes(mine.seat))
	);

	/** The seat tapped, before it is sent. */
	let chosen = $state<number>();
	whenChanged(
		() => `${table.phase} ${table.tied}`,
		() => (chosen = undefined)
	);
</script>

{#snippet face()}
	{#if mine}<AskCard {rules} card={mine.card} players={table.players} />{/if}
{/snippet}
{#snippet card()}
	{#if mine}<SecretCard>{@render face()}</SecretCard>{/if}
{/snippet}
{#snippet votesIn()}
	<p class="lead" data-testid="votes-in">
		{t('one-night.votesIn', { count: table.cast, total: table.voters })}
	</p>
{/snippet}

<AskTable
	{rules}
	{table}
	clock={roomClock(table.clock, room.received)}
	talk={table.talk && roomClock(table.talk, room.received)}
	acting={table.phase === 'deal' || table.tied || table.search?.by !== undefined
		? room.waiting
		: []}
	{card}
	onseat={picksFinder || naming ? (seat) => (chosen = seat) : undefined}
	picked={chosen ?? (table.tied ? undefined : mine?.vote)}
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
				testid={rules.id}
			/>
		{:else if table.phase === 'ask'}
			{#if table.answers}
				<!-- The last answer, its line kept so nothing moves when the first one comes. -->
				<p class="last who" data-testid="{rules.id}-last">
					{table.last ? t(`word-games.answer.${table.last}`) : ''}
				</p>
			{/if}
			{#if !answering}
				<p class="lead">
					{table.answers
						? t('word-games.askYesNo', { name: name(table.answerer) })
						: t('word-games.askAnswerer', { name: name(table.answerer) })}
				</p>
			{:else if !table.answers}
				<p class="lead">{t('word-games.youAnswer')}</p>
			{/if}
			{#if mine}<MyCard {wide} testid="{rules.id}-my-card">{@render face()}</MyCard>{/if}
			{#if answering}
				<AnswerBoard
					left={table.answers}
					onanswer={(answer) => act({ type: 'answer', answer })}
					oncorrect={picksFinder ? undefined : () => act({ type: 'found' })}
					testid={rules.id}
				/>
			{/if}
			{#if picksFinder}
				<p class="lead">{t('word-games.whoFound')}</p>
				<div class="actions">
					<Button
						variant="accent"
						disabled={chosen === undefined}
						onclick={() => chosen !== undefined && act({ type: 'found', seat: chosen })}
						>{t('word-games.foundIt')}</Button
					>
				</div>
			{/if}
		{:else if table.phase === 'finder'}
			<p class="lead">
				{t('word-games.isFinder', {
					name: name(table.finder),
					role: calledRole(rules, rules.ending.found.seek)
				})}
			</p>
			{@render votesIn()}
			{#if mine && !finder}
				<YesNoTurn vote={mine.judged} onvote={(yes) => act({ type: 'judge', yes })} />
			{/if}
		{:else if table.phase === 'name'}
			{#if table.search?.by !== undefined && table.word}
				<p class="lead">
					{t('word-games.showYourselves', {
						word: table.word,
						many: namedBy(rules, table),
						role: sought(rules, table)
					})}
				</p>
			{/if}
			{#if table.tied}
				<p class="who" data-testid="{rules.id}-tied">
					{finder
						? t('word-games.tieMine')
						: t('word-games.tieOther', { name: name(table.finder) })}
				</p>
			{:else}{@render votesIn()}{/if}
			{#if mine && naming}
				<OwnVoteTurn
					players={table.players}
					question={t('word-games.whoIs', { role: sought(rules, table) })}
					vote={table.tied ? undefined : mine.vote}
					{chosen}
					onvote={(seat) => act({ type: 'vote', seat })}
				/>
			{/if}
		{:else}
			<p class="lead">{t('word-games.theWordWas', { word: table.word ?? '' })}</p>
		{/if}
		<RoomFoot {room} done={table.phase === 'done'} testid={rules.id} />
	{/snippet}
</AskTable>

<style>
	.last {
		min-height: 1lh;
	}
</style>
