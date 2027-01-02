<script lang="ts">
	import { NO_FEATURES } from '#lib/core/data/ruleset/features.ts';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { roomImagePath } from '#lib/core/sync/room-images.ts';
	import type { WaitingView } from '#lib/core/sync/room.ts';
	import { tableGame } from '#lib/features/modes/table-games.ts';
	import PeopleList from '#lib/features/room/PeopleList.svelte';
	import { leaveRoom } from '#lib/features/room/room-connection.ts';
	import TableGameScreen from '#lib/features/table-game/TableGameScreen.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ActionList from '#lib/ui/primitives/ActionList.svelte';
	import ActionRow from '#lib/ui/primitives/ActionRow.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import { waitingCount, waitingSeats } from './waiting-seats.ts';

	/**
	 * Someone waiting to be let into a room (Trevor, 2026-12-23: "so storytellers can decide if
	 * they want to let ppl in"): the others waiting, who lets them in, and the waiting room's
	 * chat. It is all this device is sent until then (core/sync/room-waiting.ts).
	 */
	interface Props {
		code: string;
		waiting: WaitingView;
		onRename: () => void;
	}
	let { code, waiting, onRename }: Props = $props();

	const storyteller = $derived(waiting.storyteller);
	/** The Storyteller sees only people with a name, so nobody lets in one without. */
	const named = $derived(!!waiting.me.name);
	const game = $derived(
		waiting.game?.name ?? (waiting.game?.id && tableGame(waiting.game.id)?.name)
	);
	const people = $derived(
		waiting.people.map(({ id, name, avatar, picture }) => ({
			id,
			name,
			avatar,
			picture: picture && roomImagePath(code, picture)
		}))
	);
	const seats = $derived(
		waitingSeats(
			code,
			waiting.people,
			waiting.inside && (storyteller ?? { name: t('room.lobby.storyteller') }),
			waiting.me.memberId
		)
	);

	async function leave() {
		await leaveRoom(code);
		await goto(resolve('/join-game'));
	}
</script>

{#snippet centre()}
	<p class="who">
		{#if !named}{t('room.waiting.nameless')}{:else if waiting.inside}{t(
				'room.waiting.here'
			)}{:else if storyteller}{t('room.waiting.forName', {
				name: storyteller.name
			})}{:else}{t('room.waiting.for')}{/if}
	</p>
	{#if named}
		<p class="lead">{t(waiting.inside ? 'room.waiting.talk' : 'room.waiting.chat')}</p>
	{:else}
		<Button variant="accent" icon="edit" onclick={onRename}>{t('room.waiting.addName')}</Button>
	{/if}
{/snippet}
{#snippet turn()}
	<dl>
		<dt>{t('room.lobby.storyteller')}</dt>
		<dd>
			{#if storyteller}<PlayerBadge name={storyteller.name} />{:else}<NoneState inline />{/if}
		</dd>
		<dt>{t('room.lobby.game')}</dt>
		<dd data-testid="waiting-game">
			{#if game}{game}{:else}<NoneState inline />{/if}
		</dd>
		<dt>{t('room.waiting.inRoom')}</dt>
		<dd>{t('room.lobby.people', { count: waiting.here })}</dd>
	</dl>
	<div class="actions">
		<Button data-testid="waiting-leave" onclick={() => void leave()}>{t('room.lobby.leave')}</Button
		>
	</div>
{/snippet}
{#snippet list()}
	<PeopleList {people} me={waiting.me.memberId} hosting={false} {onRename} testid="waiting" />
{/snippet}
{#snippet session()}
	<ActionList title={t('room.lobby.title')}>
		<ActionRow icon="leave" label={t('room.lobby.leave')} onclick={() => void leave()} />
	</ActionList>
{/snippet}

<TableGameScreen
	features={NO_FEATURES}
	name={t('room.waiting.title')}
	status={waitingCount(waiting.people.length)}
	phase="waiting"
	{seats}
	{centre}
	{turn}
	turnView={{ label: t('room.waiting.view'), icon: 'room' }}
	people={list}
	{session}
	startOnChat
	testid="waiting"
/>

<style>
	.who,
	.lead {
		text-align: center;
		text-wrap: balance;
	}
	dl {
		display: grid;
		grid-template-columns: auto 1fr;
		align-items: center;
		gap: var(--space-3) var(--space-4);
		margin: 0;
	}
	dt {
		color: var(--on-surface-muted);
		font-size: 0.9em;
	}
	dd {
		display: flex;
		min-inline-size: 0;
		margin: 0;
	}
</style>
