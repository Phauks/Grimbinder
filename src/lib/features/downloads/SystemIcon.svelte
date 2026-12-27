<script lang="ts">
	import tux from '#lib/assets/tux.webp';
	import windows from '#lib/assets/windows-logo.svg';
	import type { ComputerSystem } from '#lib/core/protocol/app-files.ts';

	/**
	 * Whose a download is, always beside its name (Trevor, 2026-12-27: "download versions should
	 * use os icon", then "Use official logos for windows and apple systems please"). Drawn as their
	 * owners do: Windows in its blue, Apple in one plain colour. Their shapes are from
	 * Simple Icons (CC0). Linux has its penguin, free to use with credit (the Credits page).
	 */
	let { system }: { system: ComputerSystem } = $props();
</script>

{#if system === 'mac'}
	<svg viewBox="0 0 24 24" aria-hidden="true"
		><path
			d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701"
		/></svg
	>
{:else}
	<img class={system} src={system === 'linux' ? tux : windows} alt="" />
{/if}

<style>
	img,
	svg {
		/* As IconGlyph sizes the icons beside it. */
		width: calc(var(--icon-size) * var(--icon-scale, 1));
		height: calc(var(--icon-size) * var(--icon-scale, 1));
		object-fit: contain;
		flex: none;
	}
	svg {
		fill: var(--on-surface);
	}
	.linux {
		/* A light edge, as its black back would sink into a dark page. */
		filter: drop-shadow(0 0 0.05em var(--on-surface)) drop-shadow(0 0 0.05em var(--on-surface));
	}
</style>
