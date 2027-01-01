<script lang="ts">
	import { emojiIcon } from '#lib/core/data/icons.ts';

	/**
	 * The picture of something to choose: one of the app's own emoji, by name, or else the emoji
	 * itself, as the device draws it. As tall as `--choice-icon`.
	 */
	let { icon, alt = '' }: { icon: string; alt?: string } = $props();

	const art = $derived(/^[a-z0-9-]+$/.test(icon) ? emojiIcon(icon) : undefined);
</script>

{#if art}<img src={art} {alt} />{:else}<span role="img" aria-label={alt} aria-hidden={!alt}
		>{icon}</span
	>{/if}

<style>
	img {
		width: var(--choice-icon, 1.7rem);
		height: var(--choice-icon, 1.7rem);
	}
	span {
		font-size: calc(var(--choice-icon, 1.7rem) * 0.8);
		line-height: 1;
	}
</style>
