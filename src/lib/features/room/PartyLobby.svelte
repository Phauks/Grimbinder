<script lang="ts">
	import { shownRoomCode, streamerMode } from '#lib/ui/streamer-mode.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import CopyButton from '#lib/ui/share/CopyButton.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import TableCall from '#lib/features/voice/TableCall.svelte';
	import { playerName } from './room-memory.svelte.ts';
	import type { PartyRoom } from './party-room.svelte.ts';

	/**
	 * A party game's lobby (core/party), the same for every game played on each player's own
	 * device: the room's code to join with, who has joined, and this phone's name until it has
	 * one. `testid` prefixes the code, the list and the name field.
	 */
	interface Props {
		room: PartyRoom<unknown, unknown>;
		testid: string;
	}

	let { room, testid }: Props = $props();
	let typedName = $state(playerName.current);
</script>

<PageSection title={t('room.party.players')} card>
	{#snippet aside()}
		<span class="code" data-testid="{testid}-code" aria-label={t('room.party.roomCode')}
			>{room.code ? shownRoomCode(room.code) : ''}</span
		>
		<!-- Covered, the code can still be sent to those who play. -->
		{#if streamerMode()}<CopyButton
				label={t('share.copyCode')}
				text={room.code}
				failed={t('share.copyCodeFailed')}
			/>{/if}
	{/snippet}
	{#if room.joined.length}
		<ul class="joined" data-testid="{testid}-lobby">
			{#each room.joined as name, i (i)}<li><PlayerBadge {name} /></li>{/each}
		</ul>
	{:else}
		<NoneState icon="players" text={t('none.players')} />
	{/if}
	<TableCall />
	{#if room.code && !room.named}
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
</PageSection>

<style>
	.code {
		font-variant-numeric: tabular-nums;
		letter-spacing: 0.1em;
		color: var(--accent);
	}
	.joined {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}
	.name {
		display: grid;
		grid-template-columns: 1fr auto;
		align-items: end;
		gap: var(--space-2);
	}
</style>
