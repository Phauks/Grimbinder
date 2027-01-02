<script lang="ts">
	import { roomImagePath } from '#lib/core/sync/room-images.ts';
	import type { LobbyPerson } from '#lib/core/sync/room-lobby.ts';
	import type { HandCounts } from '#lib/core/sync/room-table.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { gameCallOf } from '#lib/features/voice/game-call.svelte.ts';
	import SeatCamera from '#lib/features/voice/SeatCamera.svelte';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import AvatarFace from '#lib/ui/seating/AvatarFace.svelte';
	import type { Holder } from './missing-hands.ts';

	/**
	 * Everyone at the open table, in a row over it (Trevor, 2026-12-26, picked "A Table fills the
	 * screen"): each with their face, in a call their camera, how many cards are in their hand, and
	 * ringed while they do something. On the host's device, who holds cards and isn't here is there
	 * too, faded, last.
	 */
	interface Props {
		people: readonly LobbyPerson[];
		missing: readonly Holder[];
		code: string | undefined;
		hands: HandCounts;
		/** Who did something just now, by member id. */
		acting: string | undefined;
	}
	let { people, missing, code, hands, acting }: Props = $props();

	const gameCall = gameCallOf();
	const faces = $derived(!!gameCall?.call?.on && !!gameCall.onSeats.size);
</script>

<ul class="people" class:faces data-testid="open-table-people">
	{#each people as { id, name, avatar, picture } (id)}
		<li data-acting={acting === id || undefined}>
			<span class="face"
				><AvatarFace
					avatar={avatar ?? 'initials'}
					{name}
					picture={picture && code ? roomImagePath(code, picture) : undefined}
				/>{#if faces}<SeatCamera seatId={id} covers />{/if}</span
			>
			<span aria-hidden="true">{name}</span>
			<span class="count" data-none={!hands[id] || undefined} aria-hidden="true"
				><CountBadge count={hands[id] ?? 0} /></span
			>
			<span class="visually-hidden">{t('open-table.inHand', { name, count: hands[id] ?? 0 })}</span>
		</li>
	{/each}
	{#each missing as { id, name, count } (id)}
		<li data-away>
			<span class="face"
				><AvatarFace avatar="initials" {name} /><span class="moon"><Icon name="phoneAway" /></span
				></span
			>
			<span aria-hidden="true">{name}</span>
			<span aria-hidden="true"><CountBadge {count} /></span>
			<span class="visually-hidden">{t('open-table.awayInHand', { name, count })}</span>
		</li>
	{/each}
</ul>

<style>
	.people {
		flex: none;
		display: flex;
		justify-content: safe center;
		gap: var(--space-3);
		margin: 0;
		padding: var(--space-2) var(--space-3);
		overflow-x: auto;
		list-style: none;
		scrollbar-width: none;
		--face: 2.25rem;
	}
	.faces {
		--face: 4rem;
	}
	li {
		flex: none;
		display: flex;
		align-items: center;
		gap: var(--space-2);
		padding: var(--space-1);
		padding-inline-end: var(--space-2);
		border-radius: calc(var(--face) / 2 + var(--space-1));
		box-shadow: var(--button-ring);
	}
	/* Kept in its place, so a first card moves nobody along. */
	.count[data-none] {
		visibility: hidden;
	}
	.face {
		position: relative;
		display: grid;
		width: var(--face);
		height: var(--face);
		border-radius: 50%;
		background: var(--surface-raised);
		container-type: size;
	}
	li[data-away] {
		border: var(--card-border);
		border-style: dashed;
		box-shadow: none;
		color: var(--on-surface-muted);
	}
	li[data-away] .face > :global(:first-child) {
		opacity: 0.45;
	}
	.moon {
		position: absolute;
		inset-block-end: 0;
		inset-inline-end: -0.2rem;
		display: grid;
		place-items: center;
		width: 1rem;
		height: 1rem;
		border-radius: 50%;
		background: var(--surface);
		font-size: 0.7rem;
	}
	li[data-acting] {
		box-shadow: 0 0 0 calc(0.25 * var(--u)) var(--accent);
	}
</style>
