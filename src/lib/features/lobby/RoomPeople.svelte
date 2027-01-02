<script lang="ts">
	import { roomImagePath } from '#lib/core/sync/room-images.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import Collapsible from '#lib/ui/primitives/Collapsible.svelte';
	import WaitingSection from '#lib/features/waiting-room/WaitingSection.svelte';
	import PeopleList, { type Person } from '#lib/features/room/PeopleList.svelte';
	import type { RoomBefore } from './room-before.svelte.ts';

	/**
	 * The people in the Room, in the pane's Players view: your own name with a pencil, and on
	 * the device that runs the room a ⋯ beside everyone else, with Make Storyteller last. The open
	 * table shows the same people.
	 */
	interface Props {
		room: RoomBefore;
		/** Opens this phone's name. */
		onRename: () => void;
		/** What is on is a table of pieces, which no Storyteller runs, so nobody is made one here. */
		table?: boolean;
	}
	let { room, onRename, table = false }: Props = $props();

	let chosen = $state.raw<Person>();
	let making = $state(false);

	const people = $derived(
		room.people.map(({ id, name, avatar, picture }): Person => ({
			id,
			name,
			phone: 'here',
			avatar,
			picture: picture && room.code ? roomImagePath(room.code, picture) : undefined,
			role: table
				? undefined
				: id === room.storyteller
					? t('room.lobby.storyteller')
					: id === room.offered
						? t('room.lobby.asked')
						: undefined
		}))
	);
</script>

{#snippet list()}<PeopleList
		{people}
		me={room.me}
		hosting={room.hosting}
		{onRename}
		more={table
			? undefined
			: (person) => [
					{
						value: 'storyteller',
						icon: 'transfer',
						label: t('room.lobby.make'),
						divider: true,
						disabled: room.playing || person.id === room.storyteller,
						onSelect: () => {
							chosen = person;
							making = true;
						}
					}
				]}
		testid="room"
	/>{/snippet}

{#if room.hosting && room.host.waiting.on}
	<WaitingSection />
	<Collapsible
		title={t('room.waiting.inRoom')}
		storageKey="players-in-room"
		pinned={false}
		count={people.length}>{@render list()}</Collapsible
	>
{:else}{@render list()}{/if}

<ConfirmDialog
	bind:open={making}
	title={t('room.lobby.makeTitle', { name: chosen?.name ?? '' })}
	description={t('room.lobby.makeText', { name: chosen?.name ?? '' })}
	onConfirm={() => chosen && room.offer(chosen.id)}
/>
