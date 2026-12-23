<script lang="ts">
	import type { OwnFile } from '#lib/core/sync/own-files.ts';
	import { formatBytes } from '#lib/i18n/bytes.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { countText, kindIcon } from '#lib/features/workshop/workshop-text.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import ItemRow from '#lib/ui/layout/ItemRow.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';

	/**
	 * The Storyteller's own files a game offers that aren't on the Workshop (Trevor, 2026-12-18),
	 * in the rows of its Needs, dashed: kind, size, sounds or pictures held and outside sites linked, and an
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
			file.own?.sounds ? countText('sound-pack', file.own.sounds) : '',
			file.own?.pictures === 1
				? t('room.own.onePicture')
				: file.own?.pictures
					? t('room.own.pictures', { count: file.own.pictures })
					: '',
			file.own?.sites.length ? t('room.own.links', { sites: file.own.sites.join(', ') }) : '',
			file.own?.paid ? t('room.own.bought') : ''
		]
			.filter(Boolean)
			.join(' · ');
</script>

<ul class="rows" data-testid="room-own-files">
	{#each files as file (file.hash)}
		<ItemRow
			icon={kindIcon(file.kind)}
			name={file.name}
			line={facts(file)}
			onclick={() => inspect(file)}
			dashed
		>
			{#snippet state()}
				{#if showState && !file.own?.paid}<Icon name="warning" />{t('room.own.unlisted')}{/if}
			{/snippet}
			{#snippet end()}
				<IconButton
					icon="show"
					label={t('room.own.inspect', { name: file.name })}
					onclick={() => inspect(file)}
				/>
			{/snippet}
		</ItemRow>
	{/each}
</ul>

<style>
	.rows {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
	}
</style>
