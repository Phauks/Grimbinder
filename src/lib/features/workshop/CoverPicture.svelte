<script lang="ts">
	import ErrorBoundary from '#lib/features/errors/ErrorBoundary.svelte';
	import StageArt from '#lib/ui/icons/StageArt.svelte';
	import type { Cover } from './item-covers.svelte.ts';

	/** A cover, filling its box: a logo, a close-up of the item in use, or an icon. */
	let { cover, live = false }: { cover: Cover; live?: boolean } = $props();
</script>

<span class="cover" data-cover={cover.kind}>
	{#if cover.kind === 'logo'}
		<img src={cover.src} alt="" loading="lazy" decoding="async" draggable="false" />
	{:else if cover.kind === 'close-up'}
		<ErrorBoundary area="close-up">
			{#await import('./close-ups/CloseUp.svelte')}
				<StageArt />
			{:then { default: CloseUp }}
				<CloseUp shown={cover.shown} id={cover.id} {live} />
			{:catch}
				<StageArt />
			{/await}
			{#snippet fallback()}<StageArt />{/snippet}
		</ErrorBoundary>
	{:else}
		<StageArt icon={cover.icon} />
	{/if}
</span>

<style>
	.cover {
		position: relative;
		isolation: isolate;
		display: block;
		width: 100%;
		height: 100%;
		overflow: hidden;
		background: var(--artwork-ground);
	}
	img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: contain;
	}
</style>
