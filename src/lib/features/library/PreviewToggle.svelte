<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import type LibraryBrowser from './LibraryBrowser.svelte';

	/** The Library's Preview button, on its page and in a picker's dialog alike. */
	let { browser }: { browser: LibraryBrowser | undefined } = $props();
</script>

<!-- Only where there is room beside the list; elsewhere an item always opens in a window. -->
{#if browser?.canPreview()}<IconButton
		icon="preview"
		label={t('library.preview')}
		aria-pressed={browser.isPreviewing()}
		onclick={() => browser?.togglePreview()}
	/>{/if}
