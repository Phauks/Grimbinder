<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import ImportBoxLater from '#lib/features/scripts/ImportBoxLater.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';

	/** Tables from Tabletop Simulator, and games saved for it (plan M204). */
	let importer = $state<ImportBoxLater>();
	/** The box takes any file: one that is no table goes in the Library, so that opens. */
	const toLibrary = () => void goto(resolve('/library'));
</script>

<div class="both">
	<PageSection title={t('extensions.tabletop.in')}>
		<p>{t('table-import.emptyLine')}</p>
		<Button variant="accent" icon="uploadFile" onclick={() => void importer?.open()}
			>{t('table-import.title')}</Button
		>
	</PageSection>
	<PageSection title={t('extensions.tabletop.out')}>
		<p>{t('extensions.tabletop.out.how')}</p>
		<Button icon="library" href={resolve('/library')}>{t('table-import.toLibrary')}</Button>
	</PageSection>
</div>

<ImportBoxLater bind:this={importer} onsaved={toLibrary} onadded={toLibrary} />

<style>
	.both {
		display: grid;
		gap: var(--space-5);
	}
	.both :global(.button) {
		justify-self: start;
	}
	p {
		margin: 0;
	}
</style>
