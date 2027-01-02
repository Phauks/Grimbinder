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
		/** They left the room, so the call and Remove from room have nothing to do for them. */
		left?: true;
	}
</script>

<script lang="ts">
	import type { PlayerName } from '#lib/core/data/index.ts';
	import { gameCallOf } from '#lib/features/voice/game-call.svelte.ts';
	import { callEntries } from '#lib/features/voice/moderation/call-entries.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import Menu, { type MenuEntry } from '#lib/ui/primitives/Menu.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import { roomHost } from './host.svelte.ts';
	import { putOut } from './host-seating.ts';
	import PlayerDisc, { type Phone } from './PlayerDisc.svelte';
	import PutOutDialog from './PutOutDialog.svelte';
	import RemovedPlayers from './RemovedPlayers.svelte';

	/**
	 * The people in a room with no Storyteller's list of its own, in the pane's Players view: the
	 * Room before a game (RoomPeople) and every party game (TablePeople). On the device that runs
	 * the room each other person has the ⋯ a Storyteller's Players has: the call, Remove from room and
	 * Block, then whatever the screen adds.
	 */
	interface Props {
		people: readonly Person[];
		/** This device's own member id. */
		me?: string;
		/** This device runs the room. */
		hosting: boolean;
		/** Changes this device's own name; none where names are fixed. */
		onRename?: () => void;
		/** The screen's own entries for a person, last in their ⋯. */
		more?: (person: Person) => MenuEntry[];
		/** What else putting someone out does to the game. */
		putOutNote?: string;
		testid: string;
	}
	let { people, me, hosting, onRename, more, putOutNote, testid }: Props = $props();

	let out = $state<PutOutDialog>();
	const gameCall = gameCallOf();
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
							...(person.left ? [] : callEntries(gameCall?.call, person.id)),
							...(person.left ? [] : (out?.entries(person.id, person.name) ?? [])),
							...(more?.(person) ?? [])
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

<PutOutDialog
	bind:this={out}
	note={putOutNote}
	onConfirm={(id, block) => void putOut(roomHost(), id, block)}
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
