import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { TableServerMessage } from '#lib/core/sync/room-table.ts';
import { toaster } from '#lib/ui/primitives/toaster.ts';
import { RoomPlayer } from './player.svelte.ts';

vi.mock('#lib/features/account/guest-terms.svelte.ts', () => ({
	ensureTerms: () => Promise.resolve(true)
}));

class QuietSocket {
	static readonly OPEN = 1;
	static last: QuietSocket | undefined;
	readyState = 1;
	onopen?: () => void;
	onmessage?: (event: { data: string }) => void;
	constructor() {
		QuietSocket.last = this;
	}
	send(): void {}
	close(): void {}
}

let player: RoomPlayer;
beforeEach(async () => {
	vi.stubGlobal('WebSocket', QuietSocket);
	player = new RoomPlayer('123456');
	await vi.waitFor(() => expect(QuietSocket.last).toBeDefined());
	QuietSocket.last!.onopen?.();
});
afterEach(() => {
	player.stop();
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
});

it("tells someone away from the table that its scripts run, as the host's device gets their hand", () => {
	const shown = vi.spyOn(toaster, 'create');
	const line = { id: 'one', by: '', at: 0, final: true as const };
	const says = (did: 'scripts-on' | 'scripts-off') =>
		QuietSocket.last!.onmessage?.({
			data: JSON.stringify({
				type: 'table-change',
				seq: 1,
				by: '',
				set: [],
				gone: [],
				line: { ...line, did }
			} satisfies TableServerMessage)
		});
	expect(player.onTable).toBeUndefined();
	says('scripts-on');
	expect(shown).toHaveBeenCalledOnce();
	expect(JSON.stringify(shown.mock.calls)).toContain('even the ones in your hand');
	says('scripts-off');
	expect(shown).toHaveBeenCalledOnce();
});
