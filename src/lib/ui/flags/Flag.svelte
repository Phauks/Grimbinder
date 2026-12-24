<script lang="ts">
	import { countryFlagPath, isCountryFlag } from '#lib/core/profile/country-flags.ts';
	import type { FlagId } from '#lib/core/profile/flags.ts';
	import FlagShapes from './FlagShapes.svelte';
	import { flagLabel } from './flag-label.ts';

	/**
	 * One flag, as high as the capitals of the text it is in. It says its name to a screen reader
	 * and on hover, unless `named` says the text beside it already does.
	 */
	let { id, named = false }: { id: FlagId; named?: boolean } = $props();
	const label = $derived(flagLabel(id));
</script>

{#if isCountryFlag(id)}
	<img
		class="flag country"
		src={countryFlagPath(id)}
		alt={named ? '' : label}
		title={named ? undefined : label}
		loading="lazy"
		data-flag={id}
	/>
{:else}<svg
		class="flag"
		viewBox="0 0 30 20"
		role={named ? undefined : 'img'}
		aria-label={named ? undefined : label}
		aria-hidden={named || undefined}
		data-flag={id}
		>{#if !named}<title>{label}</title>{/if}<FlagShapes {id} /></svg
	>{/if}

<style>
	.flag {
		display: inline-block;
		flex: none;
		height: var(--flag-size, 0.8em);
		aspect-ratio: 3 / 2;
		border-radius: 0.14em;
		/* A thin edge, so a white or black band never melts into the page. */
		box-shadow: 0 0 0 0.06em var(--border);
		vertical-align: -0.08em;
	}
	/* Its picture's own shape, as high as the drawn ones. */
	.country {
		aspect-ratio: 4 / 3;
	}
</style>
