<script lang="ts">
	import tux from '#lib/assets/tux.webp';
	import type { ComputerSystem } from '#lib/core/protocol/app-files.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';

	/**
	 * Whose a download is, always beside its name (Trevor, 2026-12-27: "download versions should
	 * use os icon"). Linux has its own penguin, free to use with credit (kernel.org, COPYING-logo;
	 * the Credits page). A window and the command key stand for the others, as Microsoft and Apple
	 * keep others from using their logos.
	 */
	let { system }: { system: ComputerSystem } = $props();
</script>

{#if system === 'linux'}<img src={tux} alt="" />{:else}<Icon name={system} />{/if}

<style>
	img {
		/* As IconGlyph sizes the icons beside it. */
		width: calc(var(--icon-size) * var(--icon-scale, 1));
		height: calc(var(--icon-size) * var(--icon-scale, 1));
		object-fit: contain;
		flex: none;
		/* A light edge, as its black back would sink into a dark page. */
		filter: drop-shadow(0 0 0.05em var(--on-surface)) drop-shadow(0 0 0.05em var(--on-surface));
	}
</style>
