<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import type { ItemNote } from './bundles.svelte.ts';

	/** What a collector wrote about an item in their collection; a private one says so. */
	let { note }: { note: ItemNote } = $props();
</script>

<!-- Spans, as a card that is a button holds it. -->
<span class="note" data-testid="item-note">
	{#if note.onlyYou}<span class="who"><Icon name="lock" />{t('workshop.note.onlyYou')}</span
		>{/if}{note.text}
</span>

<style>
	.note {
		display: block;
		max-width: 62ch;
		line-height: calc(1.45 * var(--line-spacing));
		overflow-wrap: anywhere;
		white-space: pre-line;
	}
	.who {
		display: flex;
		align-items: center;
		gap: 0.3em;
		color: var(--heading);
		font-size: 0.9em;
	}
</style>
