<script lang="ts">
	import { APP_NAME, BRAND } from '#lib/core/brand.ts';
	import { LOGO_ART } from './logo-art.ts';
</script>

<!-- The app's name as its logo, the same wherever it appears: the head of the menu, Home, About
     and sign-in (Trevor, 2026-12-23). As tall as `--logo-height`, never wider than its place. The
     name is also there as text, for screen readers and as its heading's words. A name the logo
     doesn't say is written out instead. -->
{#if BRAND.logoSays === APP_NAME}
	<span class="logo">
		<svg viewBox="0 0 {LOGO_ART.width} {LOGO_ART.height}" fill="currentColor" aria-hidden="true">
			<path class="discs" d={LOGO_ART.discs} />
			<path d={LOGO_ART.lit} />
			<path d={LOGO_ART.letters} />
		</svg>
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
	svg {
		display: block;
		width: auto;
		height: var(--logo-height, calc(2.5 * var(--u)));
		max-width: 100%;
	}
	.discs {
		opacity: 0.28;
	}
	.written {
		display: block;
		font-family: var(--font-heading);
		font-weight: var(--font-heading-weight);
		color: var(--heading);
	}
</style>
