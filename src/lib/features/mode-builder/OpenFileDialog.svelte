<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import OpenSavedDialog from '#lib/ui/builder/OpenSavedDialog.svelte';
	import { isOwn, openableFiles, type DesignerFile } from './saved-files.ts';

	/** The Game designer's Open: every game, mode and rule, the built-in ones to copy. */
	let {
		open = $bindable(false),
		onChoose
	}: { open?: boolean; onChoose: (file: DesignerFile) => void } = $props();
	const openable = $derived(openableFiles());
</script>

<OpenSavedDialog
	bind:open
	title={t('modes.builder.openTitle')}
	items={openable}
	key={(m) => `${m.kind ?? 'game-mode'}:${m.id}:${isOwn(m) ? 'own' : 'built-in'}`}
	{onChoose}
	search={{
		label: t('modes.builder.search'),
		matches: (m, words) => words.every((w) => m.name.toLocaleLowerCase().includes(w))
	}}
	testid="saved-modes"
>
	{#snippet row(m)}
		<span class="open-row">
			<span>{m.name}</span>
			<span class="muted"
				>{t(`modes.builder.makes.${m.kind ?? 'game-mode'}`)}{isOwn(m)
					? ''
					: ` · ${t('modes.builder.builtIn')}`}</span
			>
		</span>
	{/snippet}
</OpenSavedDialog>

<style>
	.open-row {
		display: grid;
	}
	.muted {
		color: var(--on-surface-muted);
	}
</style>
