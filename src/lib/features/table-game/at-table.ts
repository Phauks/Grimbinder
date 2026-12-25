/**
 * Whether a game's setup is beside its table, where its room gathers players (PartyTable), or on
 * a page of its own: its Back and Start then stay in the pane, not along the screen's foot.
 */
import { getContext, setContext } from 'svelte';

const AT_TABLE = Symbol('at-table');

/** PartyTable calls this for the setup it holds. */
export function setupAtTable(): void {
	setContext(AT_TABLE, true);
}

export const isAtTable = (): boolean => getContext(AT_TABLE) === true;
