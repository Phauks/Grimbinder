/**
 * The account's live line (messages/live.ts) says when a question or an answer came, but
 * not what it says. Kept apart from the rulings themselves, which load only where they are shown.
 */
const listeners: (() => void)[] = [];
let needed = $state(false);

export const rulingsLine = {
	/**
	 * A question may come from someone who is no friend and shares no group, or an answer to one of
	 * yours, so the line is open even for an account with nobody to write to.
	 */
	get needed(): boolean {
		return needed;
	},
	need(on: boolean): void {
		needed = on;
	},
	onChanged(listener: () => void): void {
		listeners.push(listener);
	},
	changed(): void {
		for (const listener of listeners) listener();
	}
};
