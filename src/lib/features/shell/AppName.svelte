<script lang="ts">
	import { APP_NAME, BRAND } from '#lib/core/brand.ts';
	import LogoArt from './LogoArt.svelte';
	import type { ComponentProps } from 'svelte';

	/** What the logo's coming on screen means, whether it is night, and whether its moons can be
	 * pressed (LogoArt). */
	let {
		moment,
		night,
		pressable
	}: Pick<ComponentProps<typeof LogoArt>, 'moment' | 'night' | 'pressable'> = $props();
</script>

<!-- The app's name as its logo, the same wherever it appears: the head of the menu, Home, About,
     sign-in and the grim cover (Trevor, 2026-12-23). As tall as `--logo-height`, never wider than its place. The
     name is also there as text, for screen readers and as its heading's words. A name the logo
     doesn't say is written out instead. -->
{#if BRAND.logoSays === APP_NAME}
	<span class="logo">
		<LogoArt {moment} {night} {pressable} />
		<span class="visually-hidden">{APP_NAME}</span>
	</span>
{:else}
	<span class="written">{APP_NAME}</span>
{/if}

<style>
	.logo {
		display: block;
		position: relative;
		color: var(--heading);
	}
	.written {
		display: block;
		font-family: var(--font-heading);
		font-weight: var(--font-heading-weight);
		color: var(--heading);
	}
</style>
