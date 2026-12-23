import type { BackgroundScene } from '#lib/core/backgrounds/background-file.ts';
import { errorMessage } from '#lib/features/errors/app-error.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { toast } from '#lib/ui/primitives/toaster.ts';
import { saveBackground } from './backgrounds.ts';
import { defaultBackground } from './default-background.svelte.ts';

/**
 * Puts `scene` on every game's board without its own, and says so: Use on the board, on a
 * background's Workshop page and in the Library.
 */
export async function useBackground(scene: BackgroundScene): Promise<void> {
	try {
		await saveBackground('default', scene);
		// Read by synced settings, so the account keeps it too.
		defaultBackground.set(scene);
		toast(t('workshop.usedOnBoard'));
	} catch (e) {
		toast(t('workshop.downloadFailed'), errorMessage(e));
	}
}
