<script lang="ts">
	import { NO_FEATURES, tableFeatures } from '#lib/core/data/ruleset/features.ts';
	import type { Snippet } from 'svelte';
	import { roomImagePath } from '#lib/core/sync/room-images.ts';
	import RoomJoinCode from '#lib/features/lobby/RoomJoinCode.svelte';
	import type { PartyRoom } from '#lib/features/room/party-room.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import { setupAtTable } from './at-table.ts';
	import TableGameScreen, { type TableSeat } from './TableGameScreen.svelte';

	/**
	 * A party game's table while its room gathers players (core/party), the same for every game:
	 * open from the first person in it (Trevor, 2026-12-24: "Allow creating a game room, even with
	 * only one player"), on the one game screen as the Room is. The people round the table, the
	 * code to join in its middle, and what to do now: on the host's device the game's choices and
	 * its Start, which alone waits for enough players; on the others, a line that says to wait.
	 * A device with no name yet gives one first (the host's too: it plays from its own device).
	 */
	interface Props {
		room: PartyRoom<unknown, unknown>;
		/** The game's name. */
		name: string;
		/** The host's choices, ending in the game's SetupProblem; none on the other devices. */
		setup: Snippet;
		/** What the other devices say until the game starts. */
		waiting: string;
		testid: string;
	}

	let { room, name, setup, waiting, testid }: Props = $props();
	setupAtTable();

	let typedName = $state('');
	const seats = $derived(
		room.people.map(({ id, name, avatar, picture }): TableSeat => ({
			seat: id,
			name,
			own: id === room.me,
			// At one table the seats are only numbered; apart, each shows who it is, as in the Room.
			...(room.online && {
				avatar: avatar ?? 'initials',
				...(picture && room.code ? { picture: roomImagePath(room.code, picture) } : {})
			})
		}))
	);
	const status = $derived.by(() => {
		if (room.offline) return t('room.party.offline');
		return room.code
			? t('room.lobby.people', { count: room.people.length })
			: t('room.openingRoom');
	});
</script>

{#snippet centre(wide: boolean)}<RoomJoinCode
		code={room.code}
		title={name}
		invite={room.hosting ? name : undefined}
		{wide}
		low={room.nameless}
	/>{/snippet}
{#snippet turn()}
	{#if room.nameless}
		<div class="name">
			<TextField
				label={t('room.party.yourName')}
				value={typedName}
				maxlength={24}
				oninput={(v) => (typedName = v)}
				oncommit={() => room.join(typedName)}
				testid="{testid}-name"
			/>
			<Button disabled={!typedName.trim()} onclick={() => room.join(typedName)}
				>{t('room.party.join')}</Button
			>
		</div>
	{/if}
	{#if room.hosting}{@render setup()}{:else}<p class="lead">{waiting}</p>{/if}
{/snippet}

<TableGameScreen
	{name}
	features={room.file ? tableFeatures(room.file) : NO_FEATURES}
	{status}
	phase="waiting"
	{seats}
	{centre}
	{turn}
	turnView={{ label: t('room.lobby.title'), icon: 'room' }}
	testid="{testid}-lobby"
/>

<style>
	.name {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: end;
		gap: var(--space-2);
	}
</style>
