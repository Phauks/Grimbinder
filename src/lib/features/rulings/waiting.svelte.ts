/** What waits in Rulings (plan M159): in the menu, and in the Storyteller's pane. */
import { signedInStore } from '#lib/features/account/signed-in-store.svelte.ts';

const rulings = signedInStore(() => import('./rulings.svelte.ts').then((m) => m.rulings));

export const rulingsWaiting = {
	/** Open questions asked of you that you haven't answered. */
	get questions(): number {
		return rulings.current?.waiting.length ?? 0;
	},
	/** Answers to your open question that came since you last looked at it. */
	get answers(): number {
		return rulings.current?.unseen ?? 0;
	}
};
