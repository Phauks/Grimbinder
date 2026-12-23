<script lang="ts">
	import { clockText, type ClockFile } from '#lib/core/nomination-clock/clock-file.ts';
	import ClockMaker from '#lib/features/nomination-clock/ClockMaker.svelte';
	import ClockPreview from '#lib/features/nomination-clock/ClockPreview.svelte';
	import { nominationClocks } from '#lib/features/nomination-clock/nomination-clocks.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import FilePane from './FilePane.svelte';
	import { clockKey } from './library-items.ts';

	/**
	 * A nomination clock in the Library's pane (Trevor, 2026-12-22: nomination clocks on the
	 * Workshop): its author and about, the clock at work, and Edit, Download, Publish to the
	 * Workshop and Delete. Theme > Board picks the one a board shows.
	 */
	interface Props {
		open?: boolean;
		clock: ClockFile;
		inline: boolean;
	}

	let { open = $bindable(false), clock, inline }: Props = $props();
	let editing = $state(false);
</script>

<FilePane
	bind:open
	{inline}
	file={clock}
	itemKey={clockKey(clock.id)}
	testid="library-clock"
	authorLabel={t('nomination-clock.author')}
	text={() => clockText(clock)}
	publish={{ kind: 'nomination-clock', file: clock }}
	remove={{
		label: t('nomination-clock.delete', { name: clock.name }),
		confirm: t('nomination-clock.deleteConfirm', { name: clock.name }),
		onConfirm: () => void nominationClocks.remove(clock.id)
	}}
>
	{#snippet actions()}
		<IconButton
			icon="edit"
			label={t('nomination-clock.edit', { name: clock.name })}
			onclick={() => (editing = true)}
		/>
	{/snippet}
	<ClockPreview {clock} />
</FilePane>

{#if editing}<ClockMaker bind:open={editing} editing={clock} />{/if}
