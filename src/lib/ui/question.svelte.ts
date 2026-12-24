/**
 * A yes or no that code waits for while a dialog mounted elsewhere asks it: `ask()` opens the
 * dialog (its `open` follows `asking`) and resolves with what `answer` is given. Asking again
 * answers the earlier one with no.
 */
export interface Question {
	readonly asking: boolean;
	ask(): Promise<boolean>;
	answer(yes: boolean): void;
}

export function createQuestion(): Question {
	let waiting = $state.raw<((yes: boolean) => void) | undefined>(undefined);
	const answer = (yes: boolean): void => {
		const asked = waiting;
		waiting = undefined;
		asked?.(yes);
	};
	return {
		get asking() {
			return waiting !== undefined;
		},
		ask() {
			answer(false);
			return new Promise((done) => (waiting = done));
		},
		answer
	};
}
