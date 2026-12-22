<script lang="ts">
	import type { ComponentProps } from 'svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import SharePanel from './SharePanel.svelte';

	/**
	 * A script's share screen: just "Share", with the script's logo and name under it (Trevor,
	 * 2026-10-27). `ShareControl` loads it the first time it is wanted. No `target`, nothing to
	 * share.
	 */
	type Panel = ComponentProps<typeof SharePanel>;
	interface Props extends Omit<Panel, 'target'> {
		open?: boolean;
		target: Panel['target'] | undefined;
	}
	let { open = $bindable(false), target, ...panel }: Props = $props();
</script>

<Dialog bind:open title={t('share.share')}>
	{#if target}<SharePanel {...panel} {target} />{/if}
</Dialog>
