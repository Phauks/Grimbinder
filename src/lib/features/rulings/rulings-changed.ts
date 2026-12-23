/**
 * The account's live line (messages/live.ts) says when a question or an answer came, but not what
 * it says. Kept apart from the rulings themselves, which load only where they are shown.
 */
const listeners = new Set<() => void>();

export function onRulingsChanged(listener: () => void): void {
	listeners.add(listener);
}

export function rulingsChanged(): void {
	for (const listener of listeners) listener();
}
