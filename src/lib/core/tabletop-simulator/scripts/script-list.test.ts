import { describe, expect, it } from 'vitest';
import { GLOBALS, GROUPED, KNOWN, PERSON } from './commands.ts';
import {
	doesNothing,
	GLOBALS_MISSING,
	PERSON_MISSING,
	QUIET,
	THING_MISSING
} from './missing-commands.ts';
import { READ, THING, WRITE } from './thing-commands.ts';
import { outline } from './outline.ts';
import { tableScripts } from './script-list.ts';

const partOf = (code: string, name: string) =>
	outline(code).parts.find((part) => part.name === name)!;
/** A function's steps, short: what it does, or the other function it calls. */
const steps = (code: string, name = 'go') =>
	partOf(code, name).steps.map(
		({ part, kind, command, times }) => (part ?? kind ?? command) + (times > 1 ? ` ${times}` : '')
	);

describe('what a script does, read without running it', () => {
	it('lists the steps of a function in order, those of the same kind together', () => {
		const code = `
function go()
	-- deck.deal(9)
	deck.randomize()
	if ready then deck.deal(5) deck.dealToColor(1, 'Red') end
	deck.takeObject{ position = { 0, 1, 0 } }
	broadcastToAll("dealt (5)", { 1, 1, 1 })
end`;
		expect(steps(code)).toEqual(['shuffle', 'deal 2', 'take', 'say']);
		expect(partOf(code, 'go')).toMatchObject({ line: 2, end: 8 });
		expect(partOf(code, 'go').steps[1].line).toBe(5);
	});

	it('follows a function to the others it calls, by name or in a string', () => {
		const code = `
local function tidy() deck.flip() end
function helper() return 1 end
function later() tidy() end
function go()
	helper()
	tidy()
	Timer.create({ identifier = 'a', function_name = 'later', delay = 1 })
end`;
		expect(steps(code)).toEqual(['tidy', 'wait', 'later']);
		expect(partOf(code, 'go').kinds).toEqual(['turn', 'wait']);
		expect(partOf(code, 'go').through).toEqual(['go', 'helper', 'tidy', 'later']);
	});

	it.each([
		['go = function() d.shuffle() end', 'go', ['shuffle']],
		['local go = function() d.shuffle() end', 'go', ['shuffle']],
		['function Deck:go() self.pile.shuffle() end', 'Deck.go', ['shuffle']],
		['Deck.go = function() d.shuffle() end function all() Deck:go() end', 'all', ['Deck.go']],
		['function go() each(function(c) c.flip() end) d.shuffle() end', 'go', ['turn', 'shuffle']],
		['function go() on({ done = function() d.roll() end }) end', 'go', ['roll']],
		[
			'function go() repeat d.roll() until d.resting for i = 1, 2 do d.flip() end end',
			'go',
			['roll', 'turn']
		],
		['function go() go() d.roll() end', 'go', ['go', 'roll']]
	])('reads functions however they are written: %s', (code, name, expected) => {
		expect(steps(code, name)).toEqual(expected);
	});

	it('goes by the last function of a name, as Lua does', () => {
		expect(steps('function go() d.roll() end\nfunction go() d.flip() end')).toEqual(['turn']);
	});

	it('marks commands that do nothing here, and the lines they are on', () => {
		const code = `function go()
	MusicPlayer.play()
	deck.setState(2)
	spot.setAt('x', 1)
	Hands.getHands()
end`;
		expect(partOf(code, 'go').steps).toEqual([
			{ command: 'MusicPlayer.play', line: 2, times: 1, kind: undefined, nothing: true },
			{ command: 'setState', line: 3, times: 1, kind: undefined, nothing: true }
		]);
		expect(outline(code).idle).toEqual([2, 3]);
	});

	it('reads a script that stops in the middle', () => {
		for (const code of ['function', 'function go(', 'end end', '{', '"', 'x.click_function ='])
			expect(() => outline(code)).not.toThrow();
	});
});

describe('which commands do nothing here', () => {
	it('agrees with what answers them', () => {
		const web = QUIET.web.map((name) => `WebRequest.${name}`);
		const wrong = Object.keys(GROUPED).filter(
			(name) => doesNothing(name, 'group') !== [...web, 'Physics.cast'].includes(name)
		);
		expect(wrong, 'ANSWERED, in missing-commands.ts').toEqual([]);
		for (const name of QUIET.global) expect(KNOWN.global).toContain(name);
		for (const name of QUIET.person) expect(KNOWN.person).toContain(name);
	});
});

describe("a table's scripts to read", () => {
	const button = (fields: string) => `function onLoad() self.createButton({ ${fields} }) end\n`;

	it("lists the table's own first, and one for pieces that share theirs", () => {
		const LuaScript = button(`click_function = 'up', label = 'Up'`) + 'function up() d.roll() end';
		const scripts = tableScripts({
			LuaScript: 'function onLoad() d.shuffle() end',
			ObjectStates: [
				{ GUID: 'a1', Name: 'Custom_Tile', Nickname: 'Lift', LuaScript },
				{
					...{ GUID: 'b2', Name: 'Bag', Nickname: 'Box', LuaScript: '' },
					ContainedObjects: [
						{ GUID: 'c3', Name: 'Custom_Tile', LuaScript: LuaScript.replaceAll('\n', '\r\n') }
					]
				},
				{ GUID: 'd4', Name: 'Card', LuaScript: '-- Notes\nfunction onLoad() --[[ x ]] end' }
			]
		});
		expect(
			scripts.map(({ owner, name, pieces, actions }) => ({
				...{ owner, name, pieces },
				actions: actions.map(({ label, part, press }) => [label, part.name, press])
			}))
		).toEqual([
			{ owner: 'table', name: '', pieces: 1, actions: [['', 'onLoad', false]] },
			{
				...{ owner: 'tile', name: 'Lift', pieces: 2 },
				actions: [
					['Up', 'up', true],
					['', 'onLoad', false]
				]
			}
		]);
	});

	const pressed = (json: object) =>
		tableScripts(json as Record<string, unknown>).flatMap(({ owner, actions }) =>
			actions.filter(({ press }) => press).map(({ label, part }) => [owner, label, part.name])
		);

	it("names a button by the words in its own braces, not its neighbour's", () => {
		const LuaScript = `
self.createButton({ label = 'Deal', click_function = 'one', position = { 0, 1 } })
self.createButton({ click_function = 'two', color = { 1, 1, 1 }, label = "All\\nin" })
params.label = 'Draw'
params.click_function = 'three'
function one() d.deal(1) end function two() d.deal(2) end function three() d.deal(3) end`;
		expect(pressed({ LuaScript })).toEqual([
			['table', 'Deal', 'one'],
			['table', 'All in', 'two'],
			['table', 'Draw', 'three']
		]);
	});

	it("finds the table's function that a piece's button calls, and a screen's buttons", () => {
		const LuaScript = 'function deal() d.deal(1) end function tidy() d.flip() end';
		const piece = {
			...{ GUID: 'a1', Name: 'Custom_Token' },
			LuaScript: button(`click_function = 'deal', function_owner = Global, label = 'Go'`),
			XmlUI: '<Panel><Button id="x" onClick="Global/tidy(1)" text="Tidy up" /></Panel>'
		};
		const XmlUI = '<Button onClick="deal">Deal</Button><Button onClick="none">None</Button>';
		expect(pressed({ LuaScript, XmlUI, ObjectStates: [piece] })).toEqual([
			['table', 'Go', 'deal'],
			['table', 'Deal', 'deal'],
			['table', 'Tidy up', 'tidy']
		]);
	});

	it('has nothing for a table with no scripts', () => {
		expect(tableScripts({ ObjectStates: [{ GUID: 'a1', LuaScript: 4 }, 'x'] })).toEqual([]);
	});
});

it('marks no command as doing nothing that works here', () => {
	const works = [
		...THING_MISSING.values().filter((name) => name in THING || name in READ || name in WRITE),
		...GLOBALS_MISSING.filter((name) => name in GLOBALS),
		...PERSON_MISSING.filter((name) => name in PERSON)
	];
	expect(works).toEqual([]);
});
