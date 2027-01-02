<script lang="ts">
	import { roomImagePath } from '#lib/core/sync/room-images.ts';
	import type { LobbyPerson } from '#lib/core/sync/room-lobby.ts';
	import type { Known } from '#lib/core/open-table/known.ts';
	import type { HeldKind } from '#lib/core/open-table/told.ts';
	import type { ToldHands } from '#lib/core/sync/room-table.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { gameCallOf } from '#lib/features/voice/game-call.svelte.ts';
	import SeatCamera from '#lib/features/voice/SeatCamera.svelte';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import AvatarFace from '#lib/ui/seating/AvatarFace.svelte';
	import HeldKinds from './HeldKinds.svelte';

	/**
	 * Everyone at the open table, in a row over it (Trevor, 2026-12-26, picked "A Table fills the
	 * screen"): each with their face, in a call their camera, what can be told of their hand, and ringed
	 * while they do something. Where hands are open, a press shows that person's.
	 */
	interface Props {
		people: readonly LobbyPerson[];
		code: string | undefined;
		hands: ToldHands;
		/** Who did something just now, by member id. */
		acting: string | undefined;
		/** How much of a hand that says: open ones can be looked at. */
		known: Known;
		onopen: (id: string) => void;
	}
	let { people, code, hands, acting, known, onopen }: Props = $props();

	const open = $derived(known === 'all');

	const gameCall = gameCallOf();
	const keyOf = ({ shape, size, square, back }: HeldKind) =>
		JSON.stringify([shape, size, square, back]);
	/** Every kind someone holds, each with its place beside every name, so a card moves nobody along. */
	const kinds = $derived([
		...new Map(
			Object.values(hands).flatMap(({ kinds = [] }) => kinds.map((kind) => [keyOf(kind), kind]))
		)
	]);
	const kindsOf = (id: string) =>
		kinds.map(([key, kind]) => ({
			...kind,
			count: hands[id]?.kinds?.find((one) => keyOf(one) === key)?.count ?? 0
		}));
	const faces = $derived(!!gameCall?.call?.on && !!gameCall.onSeats.size);
</script>

{#snippet person({ id, name, avatar, picture }: LobbyPerson)}
	{@const count = hands[id]?.count ?? 0}
	<span class="face"
		><AvatarFace
			avatar={avatar ?? 'initials'}
			{name}
			picture={picture && code ? roomImagePath(code, picture) : undefined}
		/>{#if faces}<SeatCamera seatId={id} covers />{/if}</span
	>
	<span aria-hidden="true">{name}</span>
	{#if kinds.length > 1}<HeldKinds kinds={kindsOf(id)} />
	{:else}<span class="count" data-none={!count || undefined} aria-hidden="true"
			><CountBadge {count} /></span
		>{/if}
	{#if open}<Icon name="show" />{/if}
{/snippet}

<ul class="people" class:faces data-testid="open-table-people">
	{#each people as one (one.id)}
		{@const words = { name: one.name, count: hands[one.id]?.count ?? 0 }}
		<li>
			{#if open}<button
					type="button"
					class="person"
					data-acting={acting === one.id || undefined}
					aria-label={t('open-table.openHand', words)}
					onclick={() => onopen(one.id)}>{@render person(one)}</button
				>{:else}<span class="person" data-acting={acting === one.id || undefined}
					>{@render person(one)}<span class="visually-hidden"
						>{known === 'nothing' ? one.name : t('open-table.inHand', words)}</span
					></span
				>{/if}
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
	}
	.person {
		--kind-height: 1.5rem;
		position: relative;
		display: flex;
		align-items: center;
		gap: var(--space-2);
		padding: var(--space-1);
		padding-inline-end: var(--space-2);
		border-radius: calc(var(--face) / 2 + var(--space-1));
		box-shadow: var(--button-ring);
	}
	button {
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		cursor: pointer;
	}
	/* As large as a finger, in the row's own room. */
	button::after {
		position: absolute;
		inset: calc(-1 * var(--space-1)) 0;
		content: '';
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
	.person[data-acting] {
		box-shadow: 0 0 0 calc(0.25 * var(--u)) var(--accent);
	}
</style>
