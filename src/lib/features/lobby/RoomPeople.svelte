<script lang="ts">
	import type { PlayerName } from '#lib/core/data/index.ts';
	import type { LobbyPerson } from '#lib/core/sync/room-lobby.ts';
	import { roomImagePath } from '#lib/core/sync/room-images.ts';
	import { heldOf } from '#lib/core/sync/room-voice-moderation.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import Menu from '#lib/ui/primitives/Menu.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import PlayerDisc from '#lib/features/room/PlayerDisc.svelte';
	import RemovedPlayers from '#lib/features/room/RemovedPlayers.svelte';
	import type { RoomBefore } from './room-before.svelte.ts';

	/**
	 * The people in the Room, in the pane's Players view: your own name with a pencil, and on
	 * the device that runs the room a ⋯ beside everyone else (Make Storyteller, Mute, Block).
	 */
	interface Props {
		room: RoomBefore;
		/** Opens this phone's name. */
		onRename: () => void;
	}
	let { room, onRename }: Props = $props();

	let chosen = $state.raw<LobbyPerson>();
	let making = $state(false);
	let blocking = $state(false);
	const call = $derived(room.gameCall.call);
	const muted = (id: string) => !!call && !!heldOf(call.moderation, id).muted;
</script>

{#if room.people.length}
	<ul data-testid="room-people">
		{#each room.people as person (person.id)}
			<li data-testid="room-person">
				<PlayerDisc
					name={person.name as PlayerName}
					phone="here"
					avatar={person.avatar}
					picture={person.picture && room.code
						? roomImagePath(room.code, person.picture)
						: undefined}
				/>
				<span class="who"><PlayerBadge name={person.name} /></span>
				{#if person.id === room.storyteller}<span class="role">{t('room.lobby.storyteller')}</span
					>{:else if person.id === room.offered}<span class="role">{t('room.lobby.asked')}</span
					>{/if}
				{#if person.id === room.me}
					<IconButton icon="edit" label={t('room.yourName')} onclick={onRename} />
				{:else if room.hosting}
					<Menu
						label={t('room.lobby.more', { name: person.name })}
						items={[
							{
								value: 'storyteller',
								icon: 'transfer',
								label: t('room.lobby.make'),
								disabled: room.playing || person.id === room.storyteller,
								onSelect: () => {
									chosen = person;
									making = true;
								}
							},
							{
								value: 'mute',
								icon: 'micOff',
								label: muted(person.id) ? t('voice.moderation.unmute') : t('voice.moderation.mute'),
								disabled: !call?.on,
								onSelect: () => call?.moderate(person.id, 'mute', !muted(person.id))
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
				{/if}
			</li>
		{/each}
	</ul>
{:else}
	<NoneState />
{/if}
{#if room.hosting}<RemovedPlayers />{/if}

<ConfirmDialog
	bind:open={making}
	title={t('room.lobby.makeTitle', { name: chosen?.name ?? '' })}
	description={t('room.lobby.makeText', { name: chosen?.name ?? '' })}
	onConfirm={() => chosen && room.offer(chosen.id)}
/>
<ConfirmDialog
	bind:open={blocking}
	title={t('room.players.removeConfirm')}
	description={t('room.players.removeBody')}
	danger
	onConfirm={() => chosen && room.host.send({ type: 'remove', memberId: chosen.id })}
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
		gap: var(--space-3);
		min-block-size: calc(var(--tap-target) + var(--space-2));
		border-block-end: var(--card-border);
	}
	.who {
		flex: 1;
		min-inline-size: 0;
		display: flex;
	}
	.role {
		color: var(--on-surface-muted);
		font-size: 0.9em;
	}
</style>
