import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// The Storyteller's player view (the board's Script, the grim cover's Player view) is /play's
// own pieces fed the state a phone gets, so a new piece on /play shows there too (Trevor,
// 2026-10-27: "Design it so that these additions move in automatically (Ie, stage tracker and
// timer)"). These guard the seams where the two sides could drift apart again.
const source = (path: string) => readFileSync(`src/lib/features/${path}`, 'utf8');
const joinPanel = source('room/JoinPanel.svelte');
/** What a phone shows once it is in a room, which /play hands JoinPanel. */
const roomRow = source('room/RoomRow.svelte');
const playerRoom = source('player/PlayerRoom.svelte');
const playerView = source('player/PlayerView.svelte');
const boardView = source('grimoire/BoardPlayerView.svelte');
const screen = source('player/PlayerScreen.svelte');
const grim = source('player/PlayerGrim.svelte');
const board = source('grimoire/GrimoireBoard.svelte');
const cover = source('grimoire/GrimCoverActions.svelte');

describe("Storyteller's player view parity", () => {
	it('renders the same row over the tabs and the same tabs as /play', () => {
		expect(boardView).toContain('<PlayerStatusRow');
		expect(roomRow).toContain('<PlayerStatusRow');
		expect(playerRoom).toContain('joining={joinRoom}');
		expect(joinPanel).toMatch(/<joining\.RoomRow\b/);
	});

	it('draws the tabs through PlayerScreen on both sides, never set up by either host', () => {
		// Trevor, 2026-10-28: full screen on the Grim tab was /play's own option, so the
		// Storyteller's view never had it. How a tab looks is PlayerScreen's choice alone.
		for (const host of [playerView, boardView]) {
			expect(host).toContain('<PlayerScreen');
			expect(host).not.toMatch(/<Player(ScriptTabs|Grim|Notes)\b/);
		}
		expect(screen).toMatch(/<PlayerGrim\b[^>]*\bfullScreen\b/);
	});

	it('draws the table from the state the room sends, never a projection of its own', () => {
		expect(boardView).toContain('tableState(roomHost(),');
		expect(boardView).not.toMatch(/\bpublicProjection\b/);
	});

	it("keeps the phone's public status pieces inside the shared row", () => {
		// Anything /play draws from the table's state belongs in PlayerStatusRow, which the
		// Storyteller's view renders too: not straight in the phone's own room row.
		for (const phone of [joinPanel, roomRow]) {
			expect(phone).not.toMatch(/from '#lib\/features\/day\//);
			expect(phone).not.toMatch(/public\?\.(now|timer)\b/);
		}
	});

	it('shows the shared final grimoire and the end of the game as phones do', () => {
		// Trevor, 2026-10-30: Share grim's final grimoire never reached the Storyteller's player
		// view, which read only a phone's room. The board hands it the one the room sent.
		expect(boardView).toMatch(/roomHost\(\)\.revealed|host\.revealed/);
		expect(boardView).toMatch(/\bfinal\b[\s\S]*}}/);
		expect(grim).toContain('finalGrimoireOf(town, player');
		// "Game over" over the tabs: both sides hand the row the ended game, and the row alone
		// says it (playerStatus ranks it with everything else, Trevor 2026-11-16).
		for (const host of [roomRow, boardView]) {
			expect(host).toMatch(/<PlayerStatusRow[^]*?\bover=/);
			expect(host).not.toContain('gameOverText(');
		}
		expect(joinPanel).not.toContain('gameOverText(');
	});

	it('opens Your character from the status line on both sides, never a row of its own', () => {
		// Trevor, 2026-10-30: the draw reached phones only; 2026-11-03: no button of its own.
		for (const host of [roomRow, boardView]) {
			expect(host).toContain('<YourCharacter');
			expect(host).toMatch(/<PlayerStatusRow[^]*?\bcharacter=/);
		}
		expect(boardView).toMatch(/<YourCharacter[^>]*\bseats=/);
	});

	it("opens the same players' screen from the board's Script and the grim cover", () => {
		// Trevor, 2026-10-31: the cover's Player view looked different; its call passed the
		// seats without the board's shape. Both ways in now take the board's one source.
		// The screen loads through LazyDialog; what follows its import is what it is given.
		const given = (source: string) =>
			[
				...source.matchAll(
					/<LazyDialog\s+load=\{\(\) => import\('[^']*\/BoardScriptDialog\.svelte'\)\}([^>]*)>/g
				)
			].map((m) => m[1] ?? '');
		const dialogs = given(board);
		expect(dialogs).toHaveLength(1);
		expect(dialogs[0]).toContain('{...playerView}');
		expect(board).toMatch(/<GrimCoverActions\b[^>]*\bview=\{playerView\}/);
		const coverDialog = given(cover)[0] ?? '';
		expect(coverDialog).toContain('{...view}');
		// Only its own open state, where its notes go and its test id are the cover's own.
		const own = [...coverDialog.matchAll(/\b([a-z]+)=/gi)].map((m) => m[1]).sort();
		expect(own).toEqual(['notebook', 'open', 'testid']);
	});
});
