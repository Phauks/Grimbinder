<script lang="ts">
	import { roomImagePath } from '#lib/core/sync/room-images.ts';
	import type { LobbyPerson } from '#lib/core/sync/room-lobby.ts';
	import type { HandCounts } from '#lib/core/sync/room-table.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { gameCallOf } from '#lib/features/voice/game-call.svelte.ts';
	import SeatCamera from '#lib/features/voice/SeatCamera.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import AvatarFace from '#lib/ui/seating/AvatarFace.svelte';

	/**
	 * Everyone at the open table, in a row over it (Trevor, 2026-12-26, picked "A Table fills the
	 * screen"): each with their face, in a call their camera, how many cards are in their hand, and
	 * ringed while they do something.
	 */
	interface Props {
		people: readonly LobbyPerson[];
		code: string | undefined;
		hands: HandCounts;
		/** Who did something just now, by member id. */
		acting: string | undefined;
		/** Who may show everyone a page of the rules, the page they show now, and the way to it. */
		shows?: { by: string; page: number | undefined; go: () => void };
	}
	let { people, code, hands, acting, shows }: Props = $props();

	const gameCall = gameCallOf();
	/** Only a row longer than the screen moves, to where it can be seen. */
	const inView = (node: HTMLElement) =>
		node.scrollIntoView({ inline: 'nearest', block: 'nearest' });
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
		{#if shows?.by === id}
			{@const { page, go } = shows}
			<li class="page" data-none={!page || undefined} {@attach page && inView}>
				<Button
					icon="glossary"
					variant="accent"
					disabled={!page}
					onclick={go}
					aria-label={page ? t('rulebooks.shows', { name, page }) : undefined}
					data-testid="shown-page">{t('rulebooks.pageNumber', { page: page ?? 1 })}</Button
				>
			</li>
		{/if}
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
	.count[data-none],
	.page[data-none] {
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
	/* As wide for any page, so the row stays still from one to the next. */
	.page {
		padding: 0;
		box-shadow: none;
		font-variant-numeric: tabular-nums;
	}
	.page > :global(*) {
		min-inline-size: 7.5rem;
	}
	li[data-acting] {
		box-shadow: 0 0 0 calc(0.25 * var(--u)) var(--accent);
	}
</style>
