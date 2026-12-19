<script lang="ts">
	import type { OwnFile } from '#lib/core/sync/own-files.ts';
	import { formatBytes } from '#lib/i18n/bytes.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { KIND_ICON } from '#lib/features/workshop/workshop-text.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';

	/**
	 * The Storyteller's own files a game offers that aren't on the Workshop (Trevor, 2026-12-18),
	 * in the rows of its Needs, dashed: kind, size, pictures held and outside sites linked, and an
	 * eye to inspect each one. `showState` says "Not on the Workshop" where the list doesn't.
	 */
	let {
		files,
		inspect,
		showState = true
	}: {
		files: readonly OwnFile[];
		inspect: (file: OwnFile) => void;
		showState?: boolean;
	} = $props();

	const facts = (file: OwnFile) =>
		[
			t(`workshop.kind.${file.kind}`),
			file.own && formatBytes(file.own.bytes),
			file.own?.pictures === 1
				? t('room.own.onePicture')
				: file.own?.pictures
					? t('room.own.pictures', { count: file.own.pictures })
					: '',
			file.own?.sites.length ? t('room.own.links', { sites: file.own.sites.join(', ') }) : ''
		]
			.filter(Boolean)
			.join(' · ');
</script>

<ul class="rows" data-testid="room-own-files">
	{#each files as file (file.hash)}
		<li class="row">
			<span class="icon"><Icon name={KIND_ICON[file.kind]} /></span>
			<button type="button" class="what" onclick={() => inspect(file)}>
				<span class="name">{file.name}</span>
				<span class="muted">{facts(file)}</span>
			</button>
			<span class="state"
				>{#if showState}<Icon name="warning" />{t('room.own.unlisted')}{/if}</span
			>
			<IconButton
				icon="show"
				label={t('room.own.inspect', { name: file.name })}
				onclick={() => inspect(file)}
			/>
		</li>
	{/each}
</ul>

<style>
	.rows {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
	}
	.row {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto auto;
		align-items: center;
		gap: var(--space-3);
		min-height: var(--tap-target);
		padding-block: var(--space-2);
		border-bottom: var(--card-border);
		border-bottom-style: dashed;
	}
	.icon {
		font-size: 1.4em;
		color: var(--heading);
	}
	.what {
		all: unset;
		cursor: pointer;
		display: flex;
		flex-direction: column;
		min-width: 0;
		line-height: 1.3;
	}
	.what:focus-visible {
		outline: 0.2em solid var(--focus);
		outline-offset: 0.15em;
	}
	.name {
		color: var(--heading);
		letter-spacing: 0.04em;
	}
	.muted {
		color: var(--on-surface-muted);
		font-size: 0.9em;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.state {
		display: inline-flex;
		align-items: center;
		gap: 0.3em;
		color: var(--on-surface-muted);
		font-size: 0.9em;
		white-space: nowrap;
	}
</style>
