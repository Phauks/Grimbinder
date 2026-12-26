<script lang="ts">
	import { roomImagePath } from '#lib/core/sync/room-images.ts';
	import type { LobbyPerson } from '#lib/core/sync/room-lobby.ts';
	import { gameCallOf } from '#lib/features/voice/game-call.svelte.ts';
	import SeatCamera from '#lib/features/voice/SeatCamera.svelte';
	import AvatarFace from '#lib/ui/seating/AvatarFace.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';

	/**
	 * Everyone at the open table, in a row over it (Trevor, 2026-12-26, picked "A Table fills the
	 * screen"): each with their face, in a call their camera, and ringed while they do something.
	 */
	interface Props {
		people: readonly LobbyPerson[];
		code: string | undefined;
		/** Who did something just now, by member id. */
		acting: string | undefined;
	}
	let { people, code, acting }: Props = $props();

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
			<PlayerBadge {name} />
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
	}
	.face {
		position: relative;
		display: grid;
		width: var(--face);
		height: var(--face);
		border-radius: 50%;
		background: var(--surface-raised);
		box-shadow: var(--button-ring);
		container-type: size;
	}
	[data-acting] .face {
		box-shadow: 0 0 0 calc(0.25 * var(--u)) var(--accent);
	}
</style>
