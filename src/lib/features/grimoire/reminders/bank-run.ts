/** The bank's button at its right end (`BankRunButton`): the next phase, or what the board asks. */
export interface BankRun {
	/** Its accessible name, and the shorter words shown. */
	label: string;
	text: string;
	icon: 'bag' | 'day' | 'night' | 'check' | 'forward' | 'nominated' | 'show';
	disabled: boolean;
	onclick: () => void;
	/** A count; each rise lights it up for a moment. */
	hint?: number;
}
