<script lang="ts">
	import {
		clashesOf,
		MAX_THEME_NAME,
		THEME_FORMAT,
		THEME_KIND,
		type ThemeFile
	} from '#lib/core/themes/theme-file.ts';
	import { DEFAULT_BOOK_LOOK, type ThemeBook } from '#lib/core/themes/book-looks.ts';
	import { themeClashes } from '#lib/core/themes/theme-colors.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { FONT_ROLES } from '#lib/ui/fonts/catalogue.ts';
	import { preferences } from '#lib/ui/preferences.svelte.ts';
	import { resolveIconSet } from '#lib/ui/preferences.ts';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { book } from '#lib/ui/themes/ledger/book.svelte.ts';
	import { libraryThemes } from '#lib/ui/themes/library-themes.svelte.ts';
	import { libraryThemeId } from '#lib/ui/themes/registry.ts';
	import { shownColors } from '#lib/ui/themes/shared-theme.ts';
	import { bookClashText, clashText } from './theme-text.ts';

	/**
	 * Saves the colours, styles and book on screen, with the one font and the icons picked for the whole
	 * app, as a theme in the Library, and shows it. What the person changed is the theme's from
	 * then on.
	 * Colours that can't be read are named instead, as a shared theme has to be readable.
	 */
	let { open = $bindable(false) }: { open?: boolean } = $props();

	let name = $state('');
	const clean = $derived(name.trim().replace(/\s+/g, ' '));
	const colors = $derived(shownColors(preferences.theme, preferences.current.colors));
	/** The book on screen; none while it is the app's first look, as it comes. */
	const ownBook = $derived.by((): ThemeBook | undefined => {
		const changes = book.colorsOf(book.id);
		const plain = book.id === DEFAULT_BOOK_LOOK && Object.keys(changes).length === 0;
		return plain ? undefined : { look: book.id, ...changes };
	});
	const clashes = $derived([
		...themeClashes(colors).map(clashText),
		...clashesOf(ownBook).map(bookClashText)
	]);
	const ready = $derived(clean !== '' && clashes.length === 0);

	$effect(() => {
		if (open) name = '';
	});

	/** The font every part of the app is set in; none when parts differ. */
	function oneFont(): string | undefined {
		const fonts = FONT_ROLES.map(
			(role) => preferences.current.fonts[role] ?? preferences.theme.fonts[role]
		);
		return fonts.every((font) => font === fonts[0]) ? fonts[0] : undefined;
	}

	function save() {
		if (!ready) return;
		const font = oneFont();
		const theme: ThemeFile = {
			kind: THEME_KIND,
			format: THEME_FORMAT,
			id: `theme-${crypto.randomUUID()}`,
			name: clean,
			colors,
			...(font && { font }),
			icons: resolveIconSet(preferences.current, preferences.theme),
			...preferences.styles,
			...(ownBook && { book: ownBook })
		};
		libraryThemes.add(theme);
		preferences.update({
			themeId: libraryThemeId(theme.id),
			colors: {},
			styles: {},
			bookLook: null,
			bookColors: { ...preferences.current.bookColors, [book.id]: {} }
		});
		open = false;
		toast(t('themes.saved', { name: theme.name }));
	}
</script>

<Dialog bind:open title={t('themes.save')}>
	<TextField
		label={t('library.name')}
		bind:value={name}
		maxlength={MAX_THEME_NAME}
		oncommit={() => {
			save();
			return false;
		}}
	/>
	{#if clashes.length}
		<p>{t('themes.unreadable')}</p>
		<ul>
			{#each clashes as clash (clash)}
				<li>{clash}</li>
			{/each}
		</ul>
	{/if}
	{#snippet actions()}
		<ModalActions onCancel={() => (open = false)} onConfirm={save} disabled={!ready} />
	{/snippet}
</Dialog>

<style>
	p,
	ul {
		margin: var(--space-3) 0 0;
	}
	ul {
		padding-inline-start: var(--space-4);
	}
</style>
