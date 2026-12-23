<script lang="ts">
	import type { OwnFile } from '#lib/core/sync/own-files.ts';
	import { ownFilePreview } from '#lib/core/sync/room-art.ts';
	import { countText } from '#lib/features/workshop/workshop-text.ts';
	import { loadOwnFileText } from './room-needs.svelte.ts';
	import { formatBytes } from '#lib/i18n/bytes.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import FileView from '#lib/ui/primitives/FileView.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';

	/**
	 * One of the Storyteller's own files, inspected before the player trusts it (Trevor,
	 * 2026-12-18: "allow users to inspect the files before they take it", "verify the
	 * checksum"): its facts, whether it is unchanged since the Storyteller offered it, and the
	 * file itself. Nothing it links to is loaded here.
	 */
	let { code, file = $bindable() }: { code: string; file: OwnFile | undefined } = $props();

	/** The file's text once loaded and checked; null when it can't load or doesn't match. */
	let text = $state<string | null>();
	let loaded: string | undefined;

	$effect(() => {
		const shown = file;
		const hash = shown?.hash;
		if (!shown || !hash || loaded === hash) return;
		loaded = hash;
		text = undefined;
		void loadOwnFileText(code, shown).then((got) => {
			if (loaded === hash) text = got ?? null;
		});
	});

	const preview = $derived(text ? ownFilePreview(text) : '');
	const fileName = $derived(`${file?.name ?? ''}.json`);
</script>

<Dialog
	bind:open={
		() => file !== undefined,
		(on) => {
			if (!on) file = undefined;
		}
	}
	title={file?.name ?? ''}
	size="full"
>
	{#if file}
		<dl class="facts" data-testid="own-file-facts">
			<dt>{t('room.own.kind')}</dt>
			<dd>{t(`workshop.kind.${file.kind}`)}</dd>
			<dt>{t('room.own.from')}</dt>
			<dd>{file.own?.paid ? t('room.own.fromBought') : t('room.own.fromHost')}</dd>
			{#if file.own}
				<dt>{t('room.own.size')}</dt>
				<dd>{formatBytes(file.own.bytes)}</dd>
			{/if}
			<dt>{t('room.own.checksum')}</dt>
			<dd class="sum"><code>{file.hash}</code></dd>
			<dt></dt>
			<dd data-testid="own-file-check">
				{#if text === undefined}{t('room.own.loading')}{:else if text === null}<Icon
						name="warning"
					/>{t('room.own.changed')}{:else}<Icon name="check" />{t('room.own.unchanged')}{/if}
			</dd>
			{#if file.own?.sounds}
				<dt>{t('room.own.sounds')}</dt>
				<dd>{countText('sound-pack', file.own.sounds)}</dd>
			{:else if file.own}
				<dt>{t('room.own.picturesLabel')}</dt>
				<dd>
					{file.own.pictures
						? t('room.own.inFile', { count: file.own.pictures })
						: t('room.own.noneInFile')}
				</dd>
				<dt>{t('room.own.sites')}</dt>
				<dd>
					{#if file.own.sites.length}<Icon name="warning" />{t('room.own.notLoaded', {
							sites: file.own.sites.join(', ')
						})}{:else}<NoneState inline />{/if}
				</dd>
			{/if}
		</dl>
		<!-- One the Storyteller bought is theirs alone to copy. -->
		{#if text && !file.own?.paid}
			<FileView
				title={fileName}
				text={preview}
				{fileName}
				fileText={text}
				copyLabel={t('room.own.copy')}
				downloadLabel={t('room.own.download')}
				testid="own-file-text"
			/>
		{/if}
	{/if}
</Dialog>

<style>
	.facts {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		gap: var(--space-2) var(--space-4);
		margin: 0 0 var(--space-4);
	}
	dt {
		color: var(--on-surface-muted);
	}
	dd {
		margin: 0;
		min-width: 0;
		display: flex;
		align-items: center;
		gap: 0.35em;
	}
	.sum code {
		overflow-wrap: anywhere;
		font-size: 0.85em;
	}
</style>
