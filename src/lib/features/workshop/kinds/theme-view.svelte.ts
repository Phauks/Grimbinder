/** A theme's page: a sample of the app in it, and Use as your theme (Trevor, 2026-12-22). */
import { readThemeFile, type ThemeFile } from '#lib/core/themes/theme-file.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { preferences } from '#lib/ui/preferences.svelte.ts';
import { toast } from '#lib/ui/primitives/toaster.ts';
import { libraryThemeId } from '#lib/ui/themes/registry.ts';
import { fetchItemFile } from '../workshop-api.ts';
import type { KindView } from './kind-view.ts';

export class ThemeView implements KindView {
	theme = $state.raw<ThemeFile | undefined>();
	readonly icon = 'appearance';

	label = () => t('workshop.useAsTheme');
	ready = () => this.theme !== undefined;

	async load(id: string): Promise<void> {
		const read = readThemeFile((await fetchItemFile(id)).file);
		if (read.ok) this.theme = read.theme;
	}

	/** Shows the app in it, adding it to the Library first; colours the person changed stay theirs. */
	async act(ensureAdded: () => Promise<boolean>): Promise<void> {
		const theme = this.theme;
		if (!theme || !(await ensureAdded())) return;
		preferences.update({ themeId: libraryThemeId(theme.id) });
		toast(t('workshop.usedAsTheme'));
	}
}
