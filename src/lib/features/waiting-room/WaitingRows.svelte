<script lang="ts">
	import type { PlayerName } from '#lib/core/data/index.ts';
	import type { LobbyPerson } from '#lib/core/sync/room-lobby.ts';
	import { roomImagePath } from '#lib/core/sync/room-images.ts';
	import { roomHost } from '#lib/features/room/host.svelte.ts';
	import PlayerDisc from '#lib/features/room/PlayerDisc.svelte';
	import { openChatOf } from '#lib/features/voice/chat/open-chat.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import Menu from '#lib/ui/primitives/Menu.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';

	/**
	 * Who waits to be let into the room, on the device that runs it (Trevor, 2026-12-23, picked
	 * "A: A place you go into"): Let in beside each, and Message, Turn away and Block behind ⋯.
	 */
	const host = roomHost();
	const openChat = openChatOf();
	let chosen = $state.raw<LobbyPerson>();
	let blocking = $state(false);
</script>

{#if host.waiting.people.length}
	<ul data-testid="waiting-people">
		{#each host.waiting.people as person (person.id)}
			<li data-testid="waiting-person">
				<PlayerDisc
					name={person.name as PlayerName}
					phone="here"
					avatar={person.avatar}
					picture={person.picture && host.code
						? roomImagePath(host.code, person.picture)
						: undefined}
				/>
				<span class="person"><PlayerBadge name={person.name} /></span>
				<Button icon="join" onclick={() => host.waiting.letIn(person.id)}
					>{t('room.waiting.letIn')}</Button
				>
				<Menu
					label={t('room.lobby.more', { name: person.name })}
					items={[
						{
							value: 'message',
							icon: 'messages',
							label: t('room.waiting.message'),
							onSelect: () => openChat(person.id)
						},
						{
							value: 'turn-away',
							icon: 'exile',
							label: t('room.waiting.turnAway'),
							onSelect: () => host.waiting.turnAway(person.id)
						},
						{
							value: 'block',
							icon: 'remove',
							label: t('room.players.remove'),
							onSelect: () => {
								chosen = person;
								blocking = true;
							}
						}
					]}
				/>
			</li>
		{/each}
	</ul>
{:else}
	<NoneState icon="players" text={t('room.waiting.nobody')} />
{/if}

<ConfirmDialog
	bind:open={blocking}
	title={t('room.players.removeConfirm')}
	description={t('room.players.removeBody')}
	danger
	onConfirm={() => chosen && host.waiting.block(chosen.id)}
/>

<style>
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	li {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		min-block-size: calc(var(--tap-target) + var(--space-2));
		border-block-end: var(--card-border);
	}
	.person {
		display: flex;
		flex: 1;
		min-inline-size: 0;
	}
</style>
