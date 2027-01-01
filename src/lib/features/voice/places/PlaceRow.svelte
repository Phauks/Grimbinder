<script lang="ts">
	import { isStoryteller, TOWN, type VoiceRoom } from '#lib/core/sync/room-voice.ts';
	import SceneThumb from '#lib/features/board/SceneThumb.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import Menu from '#lib/ui/primitives/Menu.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { talkName, talkNames } from '../talks/talk-names.ts';
	import type { VoiceCall } from '../voice-call.svelte.ts';
	import CallPerson from './CallPerson.svelte';
	import { placeLayers } from './place-looks.svelte.ts';
	import { alongAt, closedTo, peopleAt, placeOf } from './where.ts';

	/**
	 * One place in the list, or Town (Trevor's pick, 2026-12-31: "A: List"): its name, how full it
	 * is, who is in it, who follows one of them there, and Go. The Storyteller's has Join, Lock and
	 * Edit instead, and pressing a person moves them, into a full or locked place too.
	 */
	interface Props {
		call: VoiceCall;
		/** The place; none for Town. */
		room?: VoiceRoom;
		/** The Storyteller's list. */
		runs: boolean;
		onedit?: () => void;
	}
	let { call, room, runs, onedit }: Props = $props();
	const view = $derived(call.view);
	const id = $derived(room?.id ?? TOWN);
	/** Its background, small. */
	const layers = $derived(placeLayers(call.code, room?.look));
	const name = $derived(room?.name ?? t('voice.call.town'));
	const people = $derived(peopleAt(call, id));
	const along = $derived(alongAt(view, id));
	const players = $derived(people.filter((who) => !isStoryteller(who)).length);
	const day = $derived(view?.phase === 'day');
	const here = $derived((placeOf(view, call.you)?.id ?? TOWN) === id);
	/** Who is here is kept from this player: they know only who is in a place with them. */
	const unseen = $derived(!!view?.unseen && (!here || !room));
	const closed = $derived(view && room ? closedTo(view, room) : undefined);
	const seated = $derived(!!call.you && !!call.seats[call.you]);
	const moves = $derived(day && seated && !view?.movementLocked);
	const go = (to: string, member?: string) =>
		call.control({ type: 'voice-move', room: to, ...(member ? { member } : {}) });
	/** Everywhere else a person here can be sent. */
	const elsewhere = (who: string) =>
		[{ id: TOWN, name: t('voice.call.town') }, ...(view?.rooms ?? [])]
			.filter((to) => to.id !== id)
			.map((to) => ({
				value: to.id,
				label: t('voice.place.moveTo', { name: to.name }),
				icon: 'places' as const,
				onSelect: () => go(to.id, who)
			}));
</script>

<li data-here={(here && !runs) || undefined} data-testid="place-row">
	<span class="look"
		>{#if layers}<SceneThumb scene={{ kind: 'layers', layers }} />{:else}<Icon
				name="places"
			/>{/if}</span
	>
	<span class="head">
		<span class="name">{name}</span>
		{#if !unseen}<CountBadge
				count={room?.cap ? players : people.length}
				total={room?.cap}
				testid="place-count"
			/>{/if}
	</span>
	<span class="act">
		{#if runs}
			{#if room}
				<IconButton
					outlined
					icon={here ? 'signOut' : 'join'}
					label={here
						? t('voice.place.goNamed', { name: t('voice.call.town') })
						: t('voice.place.joinNamed', { name })}
					disabled={!day}
					onclick={() => go(here ? TOWN : room.id)}
				/>
				<IconButton
					outlined
					icon={room.locked ? 'lock' : 'unlock'}
					label={t('voice.place.lockNamed', { name })}
					aria-pressed={!!room.locked}
					onclick={() =>
						call.control({ type: 'voice-lock-room', room: room.id, locked: !room.locked })}
				/>
				<IconButton
					outlined
					icon="edit"
					label={t('voice.place.editNamed', { name })}
					onclick={onedit}
				/>
			{/if}
		{:else if here}<span class="here"><Icon name="check" />{t('voice.place.here')}</span>
		{:else if closed}<Button
				variant="quiet"
				disabled
				aria-label={t(closed === 'full' ? 'voice.place.fullNamed' : 'voice.place.lockedNamed', {
					name
				})}>{t(closed === 'full' ? 'voice.place.full' : 'voice.place.locked')}</Button
			>
		{:else}<Button
				variant="accent"
				disabled={!moves}
				aria-label={t('voice.place.goNamed', { name })}
				onclick={() => go(id)}>{t('voice.place.go')}</Button
			>{/if}
	</span>
	<div class="people">
		{#if unseen}<span class="unseen"
				>{t(view?.unseen?.followers && room ? 'voice.place.hidden' : 'voice.talk.hidden')}</span
			>{:else}{#each people as who (who)}
				{#if runs && !isStoryteller(who) && view?.rooms.length}
					<span class="movable"
						><Menu
							label={t('voice.place.move', { name: talkName(call, who) })}
							items={elsewhere(who)}
							disabled={!day}>{#snippet trigger()}<CallPerson {call} {who} />{/snippet}</Menu
						></span
					>
				{:else}<CallPerson {call} {who} />{/if}
			{:else}<NoneState inline />{/each}{#if along.length}<span
					class="along"
					data-testid="place-along"
					><Icon name="watchers" />{t('voice.talk.comes', {
						count: along.length,
						names: talkNames(call, along)
					})}</span
				>{/if}{/if}
	</div>
</li>

<style>
	li {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--space-1) var(--space-2);
		padding: var(--space-2) var(--space-1);
		border-bottom: 1px solid var(--border);
	}
	li[data-here] {
		border-radius: var(--radius-md);
		background: var(--surface-raised);
	}
	.look {
		display: grid;
		place-items: center;
		inline-size: calc(3 * var(--u));
		aspect-ratio: 1;
		border: 1px solid var(--border);
		border-radius: var(--radius-md);
		background: var(--surface-raised);
		color: var(--heading);
		font-size: 1.4rem;
	}
	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		column-gap: var(--space-2);
		line-height: calc(1.25 * var(--line-spacing));
	}
	.name {
		min-inline-size: 0;
		overflow-wrap: anywhere;
		color: var(--heading);
		font-family: var(--font-heading);
		font-size: 1.25rem;
	}
	.act {
		display: flex;
		gap: var(--space-1);
		min-block-size: var(--tap-target);
	}
	.here {
		display: inline-flex;
		align-items: center;
		gap: 0.3em;
		padding-inline: var(--space-2);
		font-weight: 700;
	}
	.unseen {
		color: var(--on-surface-muted);
	}
	.along {
		display: inline-flex;
		align-items: center;
		gap: 0.3em;
	}
	.people {
		grid-column: 2 / -1;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0 var(--space-3);
		min-block-size: var(--tap-target);
	}
	.movable :global([data-part='trigger']) {
		width: auto;
		min-width: var(--tap-target);
		border-radius: var(--radius-md);
	}
</style>
