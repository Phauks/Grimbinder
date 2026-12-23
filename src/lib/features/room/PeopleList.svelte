<script lang="ts" module>
	import type { AvatarId } from '#lib/core/avatars/index.ts';

	/** Someone in the room, as every people list shows them. */
	export interface Person {
		/** Their member id. */
		id: string;
		name: string;
		avatar?: AvatarId;
		/** Where their own picture loads from. */
		picture?: string;
		/** Their seat's number, once a game has given them one. */
		seat?: number;
		/** Whether their device is here; none where this device can't know. */
		phone?: Phone;
		/** What they are, beside their name: the Storyteller, a spectator. */
		role?: string;
	}
</script>

<script lang="ts">
	import type { PlayerName } from '#lib/core/data/index.ts';
	import { heldOf } from '#lib/core/sync/room-voice-moderation.ts';
	import HandMark from '#lib/features/voice/HandMark.svelte';
	import { gameCallOf } from '#lib/features/voice/game-call.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import Menu, { type MenuEntry } from '#lib/ui/primitives/Menu.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import { roomHost } from './host.svelte.ts';
	import PlayerDisc, { type Phone } from './PlayerDisc.svelte';
	import RemovedPlayers from './RemovedPlayers.svelte';

	/**
	 * The people in a room with no Storyteller's list of its own, in the pane's Players view: the
	 * Room before a game (RoomPeople) and every party game (TablePeople). On the device that runs
	 * the room each other person has a ⋯ with Mute and Block, after whatever the screen adds.
	 */
	interface Props {
		people: readonly Person[];
		/** This device's own member id. */
		me?: string;
		/** This device runs the room. */
		hosting: boolean;
		/** Changes this device's own name; none where names are fixed. */
		onRename?: () => void;
		/** The screen's own entries for a person, first in their ⋯. */
		more?: (person: Person) => MenuEntry[];
		/** What Block says before it is done. */
		blockText?: string;
		testid: string;
	}
	let {
		people,
		me,
		hosting,
		onRename,
		more,
		blockText = t('room.players.removeBody'),
		testid
	}: Props = $props();

	let chosen = $state.raw<Person>();
	let blocking = $state(false);
	const gameCall = gameCallOf();
	const call = $derived(gameCall?.call);
	const muted = (id: string) => !!call && !!heldOf(call.moderation, id).muted;
</script>

{#if people.length}
	<ul data-testid="{testid}-people">
		{#each people as person (person.id)}
			<li data-testid="{testid}-person">
				<PlayerDisc
					name={person.name as PlayerName}
					phone={person.phone}
					seat={person.seat}
					avatar={person.avatar}
					picture={person.picture}
				/>
				<span class="who"><PlayerBadge name={person.name} /></span>
				<HandMark who={person.id} />
				{#if person.role}<span class="role">{person.role}</span>{/if}
				{#if person.id === me}
					{#if onRename}<IconButton
							icon="edit"
							label={t('room.yourName')}
							onclick={onRename}
						/>{/if}
				{:else if hosting}
					<Menu
						label={t('room.lobby.more', { name: person.name })}
						items={[
							...(call?.hands.includes(person.id)
								? [
										{
											value: 'lower-hand',
											icon: 'callHand' as const,
											label: t('voice.hand.lowerTheirs'),
											onSelect: () => call.lowerHand(person.id)
										}
									]
								: []),
							...(more?.(person) ?? []),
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
	<NoneState icon="players" text={t('none.players')} />
{/if}
{#if hosting}<RemovedPlayers />{/if}

<ConfirmDialog
	bind:open={blocking}
	title={t('room.players.removeConfirm')}
	description={blockText}
	danger
	onConfirm={() => chosen && roomHost().send({ type: 'remove', memberId: chosen.id })}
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
