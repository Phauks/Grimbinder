import { describe, expect, it, vi } from 'vitest';
import { paneRequest } from './side-pane.svelte.ts';

// A game opened at one view of its pane (the Features page's demo): the board turns its own pane
// to the day or night as it starts, so the view asked for waits until it has.
describe('asking for a view of a game’s pane', () => {
	it('waits for that game’s board, then turns at once while it is up', () => {
		const turn = vi.fn();
		paneRequest.ask('demo', turn);
		const other = paneRequest.started('other');
		expect(turn).not.toHaveBeenCalled();
		other();

		paneRequest.ask('demo', turn);
		const gone = paneRequest.started('demo');
		expect(turn).toHaveBeenCalledTimes(1);
		paneRequest.ask('demo', turn);
		expect(turn).toHaveBeenCalledTimes(2);

		gone();
		paneRequest.ask('demo', turn);
		expect(turn).toHaveBeenCalledTimes(2);
	});
});
