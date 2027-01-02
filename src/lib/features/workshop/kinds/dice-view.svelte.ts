/** A dice set's page: its dice, and Use these dice (plan M249). */
import { readDiceSetFile, type DiceSetFile } from '#lib/core/dice-sets/dice-set-file.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { preferences } from '#lib/ui/preferences.svelte.ts';
import { toast } from '#lib/ui/primitives/toaster.ts';
import { fetchItemFile } from '../workshop-api.ts';
import type { KindView } from './kind-view.ts';

export class DiceView implements KindView {
	set = $state.raw<DiceSetFile | undefined>();
	readonly icon = 'roll';

	label = () => t('dice-sets.use');
	ready = () => this.set !== undefined;

	async load(id: string, hidden: boolean): Promise<void> {
		// Its pictures are what a hidden item may have been hidden for.
		if (hidden) return;
		const read = readDiceSetFile((await fetchItemFile(id)).file);
		if (read.ok) this.set = read.set;
	}

	/** Draws this person's dice from it, adding it to the Library first. */
	async act(ensureAdded: () => Promise<boolean>): Promise<void> {
		const set = this.set;
		if (!set || !(await ensureAdded())) return;
		preferences.update({ diceSet: set.id });
		toast(t('dice-sets.used'));
	}
}
