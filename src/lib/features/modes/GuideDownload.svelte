<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { downloadFile } from '#lib/ui/download.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import Popover from '#lib/ui/primitives/Popover.svelte';
	import type { GuideFormat } from './guide-writer.ts';

	/** Downloads a file guide as Markdown or plain text (Trevor, 2026-10-18). */
	interface Props {
		/** The file's name, without its ending. */
		name: string;
		text: (format: GuideFormat) => string;
	}
	let { name, text }: Props = $props();

	let choosing = $state(false);
	let anchor = $state<HTMLElement>();
	function save(format: GuideFormat) {
		choosing = false;
		downloadFile(
			`${name}.${format}`,
			text(format),
			format === 'md' ? 'text/markdown' : 'text/plain'
		);
	}
</script>

<span bind:this={anchor}>
	<IconButton
		icon="download"
		label={t('modes.guide.download')}
		short={t('downloads.download')}
		onclick={() => (choosing = !choosing)}
	/>
</span>
<Popover bind:open={choosing} title={t('modes.guide.download')} {anchor}>
	<div class="formats">
		<Button icon="download" onclick={() => save('md')}>{t('modes.guide.downloadMd')}</Button>
		<Button icon="download" onclick={() => save('txt')}>{t('modes.guide.downloadTxt')}</Button>
	</div>
</Popover>

<style>
	.formats {
		display: grid;
		gap: var(--space-1);
	}
</style>
