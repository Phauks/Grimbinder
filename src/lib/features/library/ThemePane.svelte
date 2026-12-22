<script lang="ts">
	import type { ThemeFile } from '#lib/core/themes/theme-file.ts';
	import ThemePreview from '#lib/features/themes/ThemePreview.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { libraryThemes } from '#lib/ui/themes/library-themes.svelte.ts';
	import FilePane from './FilePane.svelte';
	import { themeKey } from './library-items.ts';

	/**
	 * A theme in the Library's pane (Trevor, 2026-12-22: themes on the Workshop): its author and
	 * about, a sample of the app in it, and Download, Publish to the Workshop and Delete.
	 * Settings offers it beside the app's own themes.
	 */
	interface Props {
		open?: boolean;
		theme: ThemeFile;
		inline: boolean;
	}

	let { open = $bindable(false), theme, inline }: Props = $props();
</script>

<FilePane
	bind:open
	{inline}
	file={theme}
	itemKey={themeKey(theme.id)}
	testid="library-theme"
	authorLabel={t('themes.author')}
	text={() => JSON.stringify(theme, null, '\t')}
	publish={{ kind: 'theme', file: theme }}
	remove={{
		label: t('themes.delete', { name: theme.name }),
		confirm: t('themes.deleteConfirm', { name: theme.name }),
		onConfirm: () => libraryThemes.remove(theme.id)
	}}
>
	<ThemePreview file={theme} />
</FilePane>
