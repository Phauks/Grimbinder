<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { preferences } from '#lib/ui/preferences.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import SettingRow from '#lib/ui/settings/SettingRow.svelte';
	import { book } from '#lib/ui/themes/ledger/book.svelte.ts';
	import SaveThemeDialog from './SaveThemeDialog.svelte';

	/**
	 * What a person changed in the colours, styles and book, kept as a theme in the Library, from
	 * where it can be shared (Trevor, 2026-12-22). In place but disabled until one is changed.
	 */
	let saving = $state(false);
	const changed = $derived(
		Object.keys(preferences.current.colors).length > 0 ||
			Object.keys(preferences.current.styles).length > 0 ||
			book.changed
	);
</script>

<SettingRow label={t('themes.yours')}>
	{#snippet control()}
		<Button icon="appearance" disabled={!changed} onclick={() => (saving = true)}>
			{t('themes.save')}
		</Button>
	{/snippet}
</SettingRow>
<SaveThemeDialog bind:open={saving} />
