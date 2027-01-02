<script lang="ts">
	import { goto } from '$app/navigation';
	import { NEED_PLAYERS_MS } from '#lib/core/protocol/friends/friends-protocol.ts';
	import { ensureSignedIn } from '#lib/features/account/sign-in-page.ts';
	import { resolve } from '$app/paths';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ChoiceGroup from '#lib/ui/primitives/ChoiceGroup.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import LazyDialog from '#lib/ui/primitives/LazyDialog.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import type { RoomBefore } from './room-before.svelte.ts';
	import { roomSetup } from '#lib/features/room/room-setup.svelte.ts';

	/**
	 * What the Room is getting ready for (Trevor, 2026-12-22): its game, who the Storyteller is,
	 * whether people talk in the app or on Discord, and on the device that runs it whether they sit
	 * at random. That device's Location comes first, as it decides what the rest can do (Trevor,
	 * 2027-01-01). Beside the table on a wide screen, under it on a phone.
	 */
	interface Props {
		room: RoomBefore;
		/** The game being played in the room, by name; none while people wait. */
		game: string | undefined;
		onChoose: () => void;
		onBecome: () => void;
	}
	let { room, game, onChoose, onBecome }: Props = $props();

	let ending = $state(false);
	let clearing = $state(false);
	let placing = $state(false);
	let asking = $state(false);
	/** Asked a moment ago: the room may ask again once the groups stop showing it. */
	let asked = $state(false);
	let askedTimer: ReturnType<typeof setTimeout> | undefined;
	function onAsked(): void {
		asked = true;
		clearTimeout(askedTimer);
		askedTimer = setTimeout(() => (asked = false), NEED_PLAYERS_MS);
	}
	async function askForMore(): Promise<void> {
		if (await ensureSignedIn(t('room.ask.signInBody'))) asking = true;
	}
	const call = $derived(room.gameCall.call);
	const storyteller = $derived(room.people.find((p) => p.id === room.storyteller));
	const mine = $derived(!!room.storyteller && room.storyteller === room.me);
	/** A game the app runs itself is on, so there is no Storyteller to be. */
	const noStoryteller = $derived(room.playing && !!room.host.party);
	const named = $derived(room.people.some((p) => p.id === room.me));
	/** Someone else is choosing, so there is nothing to press here (Trevor, 2026-12-23). */
	const waitingOn = $derived(game || room.runs ? undefined : room.runner);
	const online = $derived(room.place === 'online');
	const inPerson = $derived(roomSetup.current.ownDevices ? 'phones' : 'person');
</script>

<div class="rows">
	{#if room.runs}
		<div class="location" data-testid="room-place">
			<!-- eslint-disable-next-line grim/dropdown-choice -- Trevor picked this pill, 2027-01-01 (option C) -->
			<ChoiceGroup
				label={t('room.lobby.place')}
				layout="joined"
				value={online ? 'online' : 'person'}
				options={[
					{ value: 'person', label: t('room.lobby.place.person'), icon: 'players' },
					{ value: 'online', label: t('room.lobby.place.online'), icon: 'online' }
				]}
				disabled={room.playing}
				fromRoom
				onChange={(place) => room.setPlace(place === 'online' ? 'online' : inPerson)}
			/>
			<Toggle
				label={t('room.lobby.ownDevices')}
				checked={room.place !== 'person'}
				disabled={online || room.playing}
				fromRoom
				onChange={(own) => room.setPlace(own ? 'phones' : 'person')}
			/>
		</div>
	{/if}
	<div class="row" class:alone={!!waitingOn}>
		<span class="what">{t('room.lobby.game')}</span>
		<span class="value" data-testid="room-game"
			>{#if game}{game}{:else if waitingOn}<PlayerBadge name={waitingOn.name} />&nbsp;{t(
					'room.lobby.choosing'
				)}{:else}<NoneState inline />{/if}</span
		>
		{#if game}<Button disabled={!room.runs} onclick={() => (ending = true)}
				>{t('room.lobby.change')}</Button
			>{:else if !waitingOn}<Button
				variant="accent"
				icon="add"
				disabled={!room.runs}
				onclick={() => (room.host.lobby?.table ? (clearing = true) : onChoose())}
				data-testid="room-choose-game">{t('room.lobby.choose')}</Button
			>{/if}
	</div>
	{#if !noStoryteller}
		<div class="row">
			<span class="what">{t('room.lobby.storyteller')}</span>
			<span class="value" data-testid="room-storyteller"
				>{#if storyteller}<PlayerBadge name={storyteller.name} />{:else}<NoneState
						inline
					/>{/if}</span
			>
			{#if mine}<Button disabled={room.playing} onclick={() => room.stepDown()}
					>{t('room.lobby.stepDown')}</Button
				>{:else}<Button
					variant="quiet"
					disabled={!named || room.playing || !!room.storyteller}
					onclick={onBecome}
					data-testid="room-become">{t('room.lobby.become')}</Button
				>{/if}
		</div>
	{/if}
	{#if room.runs}
		<div class="row">
			<span class="what">{t('room.ask.players')}</span>
			<span class="value">{t('room.ask.here', { count: room.people.length })}</span>
			<Button
				variant="quiet"
				icon="players"
				disabled={asked || !room.hosting || room.host.status !== 'open'}
				onclick={askForMore}
				data-testid="room-ask">{asked ? t('room.ask.asked') : t('room.ask.more')}</Button
			>
		</div>
	{/if}
	<div class="row">
		<span class="what">{t('voice.call.title')}</span>
		<span class="value" data-testid="room-call"
			>{#if call?.discord}{t('voice.discord.there')}{:else if call?.on}{t(
					'voice.discord.here'
				)}{:else}<NoneState inline />{/if}</span
		>
		<Button
			disabled={!online || !call}
			onclick={() => (placing = true)}
			data-testid="room-call-change">{t('voice.where.title')}</Button
		>
	</div>
	{#if room.runs}
		<!-- Cards and tokens moved by hand, for a game the app doesn't play (M204). -->
		<div class="row">
			<span class="what">{t('open-table.title')}</span>
			<span class="value"
				>{#if room.host.lobby?.table}{t('open-table.isOut')}{:else}<NoneState inline />{/if}</span
			>
			<Button
				variant="quiet"
				disabled={!room.hosting || room.playing || room.place === 'person'}
				onclick={() => goto(resolve('/open-table'))}
				data-testid="room-open-table">{t('open-table.go')}</Button
			>
		</div>
		<Toggle
			label={t('room.lobby.random')}
			checked={online && roomSetup.current.random}
			disabled={!online}
			onChange={(random) => roomSetup.update({ random })}
		/>
		<!-- New people wait until they are let in (Trevor, 2026-12-23). -->
		<div data-testid="room-waiting-setting">
			<Toggle
				label={t('room.waiting.setting')}
				checked={room.host.waiting.on}
				disabled={!room.hosting || room.host.status !== 'open'}
				onChange={(on) => room.host.waiting.set(on)}
			/>
		</div>
	{/if}
</div>

{#if call}<LazyDialog
		load={() => import('#lib/features/voice/ServersDialog.svelte')}
		{call}
		runs={room.runs}
		bind:open={placing}
	/>{/if}

{#if room.code}
	<LazyDialog
		load={() => import('./AskForMoreDialog.svelte')}
		bind:open={asking}
		code={room.code}
		title={game ?? ''}
		{onAsked}
	/>
{/if}

<ConfirmDialog
	bind:open={ending}
	title={t('room.lobby.changeTitle')}
	description={t('room.lobby.changeText')}
	danger
	onConfirm={() => room.putAway()}
/>
<!-- A game chosen here takes the place of the open table, whose pieces are nowhere else. -->
<ConfirmDialog
	bind:open={clearing}
	title={t('open-table.putAwayTitle')}
	description={t('open-table.putAwayText')}
	danger
	onConfirm={() => {
		room.host.send({ type: 'lobby-table', table: null });
		onChoose();
	}}
/>

<style>
	.rows {
		container-type: inline-size;
		display: grid;
		gap: var(--space-3);
	}
	.location {
		display: grid;
		gap: var(--space-2);
	}
	.row {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: center;
		column-gap: var(--space-3);
	}
	/* The button beside both lines, every row's as wide, so they read as one column. */
	.row:not(.alone) > :global(:last-child) {
		grid-column: 2;
		grid-row: 1 / span 2;
		min-inline-size: calc(12 * var(--u));
	}
	/* A narrow pane (an upright tablet): the button under its line, across the pane. */
	@container (max-width: 17rem) {
		.row {
			row-gap: var(--space-1);
		}
		.row:not(.alone) > :global(:last-child) {
			grid-column: 1 / -1;
			grid-row: 2;
			min-inline-size: 0;
		}
	}
	/* Nothing to press: the name under its label, as in the rows below. */
	.alone {
		grid-template-columns: minmax(0, 1fr);
	}
	.what {
		color: var(--on-surface-muted);
		font-size: 0.9em;
	}
	.value {
		display: flex;
		align-items: center;
		min-inline-size: 0;
		min-block-size: calc(2 * var(--u));
	}
</style>
