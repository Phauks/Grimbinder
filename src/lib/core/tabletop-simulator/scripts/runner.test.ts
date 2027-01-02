import { describe, expect, it } from 'vitest';
import { ROLL_MS } from '../../open-table/live-parts.ts';
import type { Piece } from '../../open-table/pieces.ts';
import { changedButtons, type ScriptButton } from '../../open-table/script-buttons.ts';
import type { Json } from '../save-json.ts';
import { withPictures } from '../../open-table/table-pictures.ts';
import { layTable } from '../to-table.ts';
import { ScriptRunner, type ScriptOutput, type ScriptPerson } from './runner.ts';
import { hasScripts } from './source.ts';

const at = (posX: number, posZ: number, more: Json = {}) => ({
	...{ posX, posY: 1, posZ, rotX: 0, rotY: 180, rotZ: 0, scaleX: 1, scaleY: 1, scaleZ: 1 },
	...more
});
const SHEET = { FaceURL: 'https://x.test/f.png', BackURL: 'https://x.test/b.png' };
const CustomDeck = { 1: { ...SHEET, NumWidth: 10, NumHeight: 7 } };
const card = (n: number, more: Json = {}): Json => ({
	Name: 'Card',
	GUID: `card0${n}`,
	Nickname: `Card ${n}`,
	CardID: 100 + n,
	CustomDeck,
	Transform: at(0, 0),
	...more
});
const DECK = {
	Name: 'Deck',
	GUID: 'deck01',
	Nickname: 'The deck',
	Transform: at(0, 0, { rotZ: 180 }),
	DeckIDs: [101, 102, 103],
	CustomDeck,
	ContainedObjects: [card(1), card(2), card(3)]
};
const hand = (color: string, x: number) => ({
	Name: 'HandTrigger',
	GUID: `hand${color.slice(0, 2)}`,
	FogColor: color,
	Transform: at(x, -20, { scaleX: 10, scaleZ: 5 })
});
const BLOCK = { Name: 'BlockSquare', GUID: 'block1', Nickname: 'Block', Transform: at(5, 5) };
const PEOPLE = [
	{ member: 'ann', name: 'Ann', host: true },
	{ member: 'bo', name: 'Bo', host: false }
];

/** A table whose scripts are running, in a room that makes each change they send. */
function play(LuaScript: string, ObjectStates: Json[] = [DECK, BLOCK], saved = {}) {
	const json: Json = {
		LuaScript,
		ObjectStates: [...ObjectStates, hand('White', -8), hand('Red', 8)]
	};
	const layout = layTable(json, 'A table');
	const pieces = new Map(withPictures(layout.pieces, new Map()).map((piece) => [piece.id, piece]));
	const out: ScriptOutput[] = [];
	let [time, ids, seed] = [0, 0, 1];
	const runner = new ScriptRunner({
		source: { json, size: layout.size, origin: layout.origin, far: layout.far },
		saved,
		now: () => time,
		time: () => 1_000_000 + time,
		id: () => `new-${ids++}`,
		random: () => (seed = (seed * 16807) % 2147483647) / 2147483647,
		send: (output) => {
			out.push(output);
			if (output.type !== 'change') return;
			for (const { piece, was } of output.change.set) {
				const there = pieces.get(piece.id);
				expect(there ? (there.rev ?? 0) : undefined).toBe(was);
				pieces.set(piece.id, piece);
			}
			for (const { id } of output.change.gone) expect(pieces.delete(id)).toBe(true);
			queueMicrotask(() => runner.receive({ type: 'done', n: output.n }));
		}
	});
	runner.receive({ type: 'people', people: PEOPLE });
	runner.receive({ type: 'all', turn: 1, pieces: [...pieces.values()] });
	const said = () =>
		out.flatMap((o) => (o.type === 'say' ? [o.words] : o.type === 'problem' ? [o.problem] : []));
	return {
		runner,
		out,
		said,
		pieces,
		named: (words: string): Piece =>
			[...pieces.values()].find((p) => p.pile.length === 1 && p.pile[0].front.words === words)!,
		buttons: () =>
			out.reduce<ScriptButton[]>(
				(was, o) => (o.type === 'buttons' ? changedButtons(was, o) : was),
				[]
			),
		wait: (ms: number, step = 50) => {
			for (const end = time + ms; time < end;) {
				time += step;
				runner.receive({ type: 'tick' });
			}
		}
	};
}

describe("a table's scripts", () => {
	it('roll dice, which can be read once they have stopped', () => {
		const die = { Name: 'Die_6', GUID: 'die001', Transform: at(0, 0) };
		const { said, pieces, wait } = play(
			`
			function onObjectRandomize(what, color) printToAll('shaken by ' .. color) end
			function onLoad()
				local die = getObjectFromGUID('die001')
				printToAll(die.type .. ' ' .. die.getValue() .. ' ' .. #die.getRotationValues())
				die.setValue(6)
				printToAll(tostring(die.getRotationValue() == 6))
				die.randomize('Red')
				Wait.condition(function()
					local value = die.getRotationValue()
					printToAll(tostring(value >= 1 and value <= 6))
					die.setRotation(die.getRotationValues()[3].rotation)
					printToAll(tostring(die.getValue()))
				end, function() return die.resting end)
				printToAll(tostring(die.resting))
			end`,
			[die]
		);
		expect(said()).toEqual(['Dice 2 6', 'true', 'false']);
		wait(ROLL_MS + 100);
		expect(said().slice(3)).toEqual(['shaken by Red', 'true', '3']);
		expect([...pieces.values()][0].die).toMatchObject({ sides: 6, up: 2, rolls: 1 });
	});

	it('do a second of frames before a second is over, however slow the device', () => {
		const { runner, said, wait } = play(`
			local frames = 0
			local function frame() frames = frames + 1; if frames < 8 then Wait.frames(frame, 1) end end
			function onLoad()
				Wait.time(function() printToAll('after ' .. frames .. ' frames') end, 1)
				Wait.frames(frame, 1)
			end`);
		wait(5000, 1000);
		expect(said()).toEqual([]);
		wait(5000, 1000);
		expect(said()).toEqual(['after 8 frames']);
		expect(runner.now).toBe(1000);
	});

	it('do what is due in the order of its time, when many frames are over at once', () => {
		const { said, wait } = play(`
			function onLoad()
				Wait.frames(function() printToAll('fifth') end, 5)
				Wait.frames(function()
					printToAll('first')
					Wait.frames(function() printToAll('second') end, 1)
				end, 1)
			end`);
		wait(100, 100);
		expect(said()).toEqual(['first', 'second', 'fifth']);
	});

	it('have the table ready before what is on it, and tell an object from its GUID', () => {
		const own = `function onLoad() printToAll(Global.call('kindOf', { self }) .. ' ' .. type('x')) end`;
		const { said } = play(
			`
			function onLoad() board = getObjectFromGUID('block1') end
			function kindOf(given) return type(board) .. ' ' .. type(given[1]) .. ' ' .. type(given) end`,
			[{ ...BLOCK, LuaScript: own }]
		);
		expect(said()).toEqual(['userdata userdata table string']);
	});

	it('find where things fall into place on a board', () => {
		const Position = { x: 0.5, y: 0.2, z: -1 };
		const board = { ...BLOCK, AttachedSnapPoints: [{ Position, Tags: ['Event'] }] };
		const { said } = play(
			`
			function onLoad()
				local points = getObjectFromGUID('block1').getSnapPoints()
				printToAll(#points .. ' ' .. points[1].position.x .. ' ' .. points[1].position[3])
				printToAll(points[1].tags[1] .. ' ' .. tostring(points[1].rotation_snap))
			end`,
			[board]
		);
		expect(said()).toEqual(['1 0.5 -1', 'Event false']);
	});

	it('hear of a die somebody rolled', () => {
		const die = { Name: 'Die_6', GUID: 'die001', Transform: at(0, 0) };
		const { runner, said, pieces } = play(
			`function onObjectRandomize(what, color)
				printToAll(color .. ' ' .. what.getValue() .. ' ' .. tostring(what.resting))
			end`,
			[die]
		);
		const [piece] = pieces.values();
		const rolled = { ...piece, die: { ...piece.die!, up: 4, rolls: 1 }, rev: 9 };
		runner.receive({ type: 'change', by: 'bo', set: [rolled], gone: [] });
		expect(said()).toEqual(['Red 5 false']);
	});

	it('set counters and run clocks', async () => {
		const counter = { Name: 'Counter', GUID: 'count1', Transform: at(0, 0), Counter: { value: 4 } };
		const clock = { Name: 'Digital_Clock', GUID: 'clock1', Transform: at(9, 0) };
		const { runner, said, pieces, wait } = play(
			`
			function onLoad()
				counter, clock = getObjectFromGUID('count1'), getObjectFromGUID('clock1')
				counter.Counter.increment()
				printToAll(tostring(counter.getValue()) .. ' ' .. tostring(counter.Clock))
				clock.Clock.setValue(90)
				printToAll(tostring(clock.Clock.paused))
				clock.Clock.paused = false
				Wait.time(function() printToAll(tostring(clock.getValue())) end, 30)
				local more = spawnObject({ type = 'Counter', position = {5, 1, 5} })
				more.setValue(7)
			end`,
			[counter, clock]
		);
		expect(said()).toEqual(['5 nil', 'true']);
		wait(30_000);
		expect(said().at(-1)).toBe('60');
		const all = [...pieces.values()];
		expect(all.flatMap((piece) => piece.counter ?? [])).toEqual([5, 7]);
		expect(all.find((piece) => piece.clock)?.clock).toEqual({
			...{ mode: 'down', durationMs: 90_000, elapsedMs: 0 },
			startedAt: 1_000_000
		});
		const own = all.find((piece) => piece.counter === 5)!;
		// The room has made their change by now, so the next one is someone else's.
		await Promise.resolve();
		runner.receive({
			type: 'change',
			by: 'bo',
			set: [{ ...own, counter: 12, rev: 3 }],
			gone: []
		});
		expect(runner.world.pieceOf(runner.world.things.get('count1')!)?.counter).toBe(12);
	});

	it('take cards from a deck, turn them over and put them somewhere', () => {
		const { said, named, pieces } = play(`
			function onLoad()
				local deck = getObjectFromGUID('deck01')
				printToAll(deck.getName() .. ' ' .. deck.getQuantity() .. ' ' .. deck.tag)
				local card = deck.takeObject({ position = {10, 1, 0}, flip = true })
				printToAll(card.getName() .. ' ' .. card.getGUID() .. ' ' .. deck.getQuantity())
				deck.takeObject({ guid = 'card03', position = {-10, 1, 0} })
				printToAll(tostring(getObjectFromGUID('deck01')) .. ' ' .. getObjectFromGUID('card02').tag)
			end`);
		expect(said()).toEqual(['The deck 3 Deck', 'Card 1 card01 2', 'nil Card']);
		const [one, two, three] = [named('Card 1'), named('Card 2'), named('Card 3')];
		expect(one.down).toBeUndefined();
		expect(three.down).toBe(true);
		expect(one.x - two.x).toBe(45);
		expect(two.x - three.x).toBe(45);
		expect(pieces.size).toBe(4);
	});

	it('give people the colours of their places at the table', () => {
		const { runner, said } = play(`
			function onPlayerConnect(who) printToAll(who.steam_name .. ' is ' .. who.color) end
		`);
		const [ann] = PEOPLE;
		const cat = { member: 'cat', name: 'Cat', host: false, place: 1 };
		runner.receive({ type: 'people', people: [{ ...ann, place: 0 }, cat] });
		expect(said()).toEqual(['Cat is Red']);
	});

	it('empty a deck, its last card too, but not once that card is on its own', () => {
		const { said, named } = play(`
			function onLoad()
				local deck = getObjectFromGUID('deck01')
				for i = 1, 3 do deck.takeObject({ position = {i * 5, 1, 0} }) end
				printToAll(tostring(deck.takeObject({})))
			end`);
		expect(said()).toEqual(['nil']);
		const [one, two, three] = [named('Card 1'), named('Card 2'), named('Card 3')];
		expect([two.x - one.x, three.x - two.x].map((by) => Math.round(by * 10) / 10)).toEqual([
			22.5, 22.5
		]);

		const later = play(`
			function onLoad()
				local deck = getObjectFromGUID('deck01')
				deck.takeObject({})
				deck.takeObject({})
				Wait.time(function() printToAll(tostring(deck.takeObject({}))) end, 1)
			end`);
		later.wait(2000);
		expect(later.said()).toEqual(['nil']);
	});

	it('go on past screens, music and lights the table has none of', () => {
		const { said } = play(`
			function onLoad()
				UI.hide('menu')
				UI.show('menu')
				MusicPlayer.pause()
				clearVectorPaint()
				local hand = Player.White.getHandTransform()
				printToAll(hand.trigger_right_x .. ' ' .. tostring(Time.fixed_delta_time > 0))
			end`);
		expect(said()).toHaveLength(1);
		expect(said()[0]).toMatch(/^-?1(\.0)? true$/);
	});

	it('deal to the people who are here, whose cards only they have', () => {
		const { pieces, said } = play(`
			function onLoad()
				getObjectFromGUID('deck01').deal(1)
				for _, color in ipairs(getSeatedPlayers()) do
					printToAll(color .. ' ' .. Player[color].steam_name .. ' ' .. Player[color].getHandObjects()[1].getName())
				end
			end`);
		expect(said()).toEqual(['White Ann Card 1', 'Red Bo Card 2']);
		expect([...pieces.values()].flatMap((p) => p.holder ?? []).toSorted()).toEqual(['ann', 'bo']);
	});

	it('put out buttons that call them, and say who pressed', () => {
		const { runner, buttons, said, named } = play(`
			function onLoad()
				getObjectFromGUID('block1').createButton({
					label = 'Deal', click_function = 'pressed', function_owner = self,
					position = {1, 0.5, 0}, width = 1000, height = 500, font_size = 250
				})
			end
			function pressed(obj, color, alt)
				obj.editButton({ index = 0, label = color })
				obj.setName(obj.getName() .. '!')
			end`);
		const [button] = buttons();
		expect(button).toMatchObject({ on: named('Block').id, x: 4.5, y: 0, width: 9, height: 4.5 });
		// Whoever has the file could look a hidden card up by its GUID.
		expect(button.id).not.toContain('block1');
		runner.receive({ type: 'press', by: 'bo', id: button.id });
		expect(buttons()[0].label).toBe('Red');
		expect(named('Block!')).toBeDefined();
		expect(said()).toEqual([]);
	});

	it('wait, count and stop', () => {
		const { said, wait } = play(`
			function onLoad()
				local n = 0
				Wait.time(function() n = n + 1 printToAll('tick ' .. n) end, 1, 3)
				Wait.condition(|| printToAll('two'), || n == 2)
				Timer.create({ identifier = 't', function_name = 'late', delay = 5, parameters = { a = 7 } })
				local stopped = Wait.time(|| printToAll('never'), 1)
				Wait.stop(stopped)
				startLuaCoroutine(self, 'steps')
			end
			function late(given) printToAll('late ' .. given.a) end
			function steps() coroutine.yield(0) printToAll('stepped') return 1 end`);
		wait(6000);
		expect(said().toSorted()).toEqual(['late 7', 'stepped', 'tick 1', 'tick 2', 'tick 3', 'two']);
	});

	it('hear of what people do at the table', () => {
		const { runner, said, named, pieces } = play(
			`function onObjectDrop(color, obj) printToAll(color .. ' dropped ' .. obj.getName()) end
			function onObjectEnterScriptingZone(zone, obj) printToAll(zone.getGUID() .. ' has ' .. obj.getName() .. ' of ' .. #zone.getObjects()) end
			function onObjectLeaveContainer(box, obj) printToAll(obj.getName() .. ' left ' .. box.getName()) end
			function onObjectDestroy(obj) printToAll('no more ' .. obj.getName()) end`,
			[
				DECK,
				BLOCK,
				{
					Name: 'ScriptingTrigger',
					GUID: 'zone01',
					Transform: at(-10, 5, { scaleX: 4, scaleZ: 4 })
				}
			]
		);
		const block = named('Block');
		runner.receive({
			type: 'change',
			by: 'bo',
			set: [{ ...block, x: block.x - 15 * 4.5 }],
			gone: []
		});
		const deck = [...pieces.values()].find((p) => p.pile.length === 3)!;
		const top = deck.pile[2];
		runner.receive({
			type: 'change',
			by: 'ann',
			set: [
				{ ...deck, pile: deck.pile.slice(0, 2), rev: 5 },
				{ id: 'taken', shape: 'card', x: 9, y: 9, z: 99, turn: 0, pile: [top] }
			],
			gone: []
		});
		runner.receive({ type: 'change', by: 'bo', set: [], gone: [block.id] });
		expect(said()).toEqual([
			'Red dropped Block',
			'zone01 has Block of 1',
			'Card 1 left The deck',
			'White dropped Card 1',
			'no more Block'
		]);
	});

	it('keep their own globals, and call and read each other', () => {
		const { said } = play(
			`total = 1
			function onLoad()
				local block = getObjectFromGUID('block1')
				printToAll(block.call('twice', { n = 4 }) .. ' ' .. block.getVar('mine'))
			end
			function add(p) return total + p.n end`,
			[
				{
					...BLOCK,
					LuaScript: "mine = 'own' function twice(p) return Global.call('add', p) * 2 end"
				}
			]
		);
		expect(said()).toEqual(['10 own']);
	});

	it('keep what they save for the next time', () => {
		const lua = `function onLoad(kept) printToAll('had ' .. kept) end
			function onSave() return JSON.encode({ round = 2, [5] = { 'a' } }) end`;
		const { wait, out } = play(lua);
		wait(25_000);
		const saved = out.findLast((o) => o.type === 'saved')?.saved;
		expect(JSON.parse(saved!['-1'])).toEqual({ round: 2, 5: ['a'] });
		expect(play(lua, [], saved).said()).toEqual([`had ${saved!['-1']}`]);
	});

	it('put buttons on the table itself, which is none of its objects', () => {
		const { buttons, said, runner } = play(
			`function onLoad()
				local count = #getObjects()
				local top = Tables.getTableObject()
				top.createButton({ click_function = 'deal', label = 'Deal', width = 500, height = 500,
					position = { 6, 1, 0 }, rotation = { 0, 180, 0 } })
				printToAll(tostring(top == Tables.getTableObject()) .. #top.getButtons() .. #getObjects() - count)
			end
			function deal(on) printToAll('dealt ' .. tostring(on == Tables.getTableObject())) end`
		);
		const [button] = buttons();
		expect(button).toMatchObject({ label: 'Deal', turn: 0 });
		expect(button).not.toHaveProperty('on');
		runner.receive({ type: 'press', by: 'ann', id: button.id });
		expect(said()).toEqual(['true10', 'dealt true']);
	});

	it('take an object away by its own command, or another named to it', () => {
		const { pieces, said } = play(
			`function onLoad()
				local block, deck = getObjectFromGUID('block1'), getObjectFromGUID('deck01')
				deck.destroyObject(block)
				deck.destroyObject(block)
				printToAll(tostring(block.isDestroyed()) .. tostring(deck.isDestroyed()))
				deck:destroyObject()
				printToAll(tostring(deck.isDestroyed()))
			end`
		);
		expect(said()).toEqual(['truefalse', 'true']);
		expect(pieces.size).toBe(0);
	});

	it('go on past a mistake and past commands that do nothing here, and the host is told', () => {
		const { out, said } = play(
			`function onLoad()
				self.UI.setAttribute('a', 'b', 'c')
				Lighting.setAmbientColor({ 1, 1, 1 })
				getObjectFromGUID('block1').setInvisibleTo({ 'Red' })
				WebRequest.get('https://example.com', function(r) printToAll(tostring(r.is_error)) end)
				printToAll('here')
				local none = nil
				none.x = 1
			end`
		);
		expect(said()).toEqual(['here', expect.stringMatching(/^Global:8: /)]);
		expect(out.flatMap((o) => (o.type === 'missing' ? [o.name] : []))).toEqual([
			'Lighting.setAmbientColor',
			'setInvisibleTo',
			'WebRequest.get'
		]);
	});

	it('name colours of their own, and go on past the parts of a model', () => {
		const { out, said } = play(`function onLoad()
			Color.Add('inn_gold', Color(1, 0.8, 0))
			printToAll(Color.inn_gold:toHex() .. #Color.list .. Color.fromString('Red').r)
			getObjectFromGUID('block1').getComponentInChildren('Light').set('enabled', false)
			printToAll('on')
		end`);
		expect(said()).toEqual(['ffcc00130.856', 'on']);
		expect(out).toContainEqual({ type: 'missing', name: 'getComponentInChildren' });
	});

	it('put a thing under the table out of sight, and bring it back', () => {
		const { pieces, named, runner, buttons } = play(`
			function onLoad()
				local block = getObjectFromGUID('block1')
				self.createButton = nil
				block.setPosition({ 5, -5, 5 })
				getObjectFromGUID('deck01').createButton({ label = 'Show', click_function = 'show', width = 500, height = 500 })
			end
			function show() getObjectFromGUID('block1').setPosition({ 0, 1, 5 }) end`);
		expect(named('Block')).toBeUndefined();
		expect(pieces.size).toBe(1);
		runner.receive({ type: 'press', by: 'ann', id: buttons()[0].id });
		expect(named('Block')).toBeDefined();
	});

	it("isn't started for a table with none", () => {
		expect(hasScripts({ LuaScript: ' ', ObjectStates: [DECK] })).toBe(false);
		const inBag = { ...BLOCK, Name: 'Bag', ContainedObjects: [{ ...BLOCK, LuaScript: 'x = 1' }] };
		expect(hasScripts({ ObjectStates: [inBag] })).toBe(true);
	});

	it('are told every colour of the table, taken or not', () => {
		const { said } = play(`
			function onLoad()
				for _, color in ipairs(Player.getAvailableColors()) do
					printToAll(color .. ' ' .. tostring(Player[color].seated))
				end
			end`);
		expect(said()).toEqual(['White true', 'Red true']);
	});

	it('take what a script names by its GUID alone out of a bag', () => {
		const bag = { Name: 'Bag', GUID: 'bag001', Transform: at(0, 0) };
		const { said } = play(
			`function onLoad()
				print(getObjectFromGUID('bag001').takeObject({ guid = 'card01' }).getName())
			end`,
			[{ ...bag, ContainedObjects: [card(1), card(2), card(3)] }]
		);
		expect(said()).toEqual(['Card 1']);
	});

	it('make an object of what is written about it, and read the notebook', () => {
		const { said, pieces, wait } = play(
			`function onLoad()
				Notes.addNotebookTab({ title = 'Config', body = 'easy' })
				Notes.editNotebookTab({ index = 0, body = 'hard' })
				for _, tab in ipairs(Notes.getNotebookTabs()) do print(tab.title .. tab.body) end
				local data = getObjectFromGUID('deck01').getData()
				data.Nickname = 'Another'
				spawnObjectData({ data = data, position = { 3, 1, 3 }, callback_function = function(o)
					print(o.getName() .. #o.getObjects() .. tostring(o.guid ~= 'deck01'))
				end })
				local json = '{"Name":"BlockSquare","GUID":"made01","Nickname":"Made"}'
				print(spawnObjectJSON({ json = json }).guid)
			end`
		);
		wait(200);
		expect(said()).toEqual(['Confighard', 'made01', 'Another3true']);
		expect(pieces.size).toBe(4);
	});

	it('find a hand a script makes, and go by it wherever it moves', () => {
		const { said, wait } = play(
			`function onLoad()
				printToAll(tostring(Player.Green.getHandTransform()))
				spawnObjectData({ data = { Name = 'HandTrigger', GUID = 'handGr', FogColor = 'Green',
					Transform = { posX = 0, posY = 1, posZ = 20, rotX = 0, rotY = 0, rotZ = 0,
						scaleX = 10, scaleY = 1, scaleZ = 5 } } })
				printToAll(tostring(Player.Green.getHandTransform().position.z))
				getObjectFromGUID('handGr').setPosition({0, 1, 15})
				Wait.time(function()
					printToAll(tostring(Player.Green.getHandTransform().position.z))
				end, 1)
			end`
		);
		wait(2000);
		expect(said().map((words) => words.replace('.0', ''))).toEqual(['nil', '20', '15']);
	});

	it("find a thing's other states by their number", () => {
		const two = { ...BLOCK, GUID: 'block2', Nickname: 'Second' };
		const { said } = play(
			`function onLoad()
				printToAll(getObjectFromGUID('block1').getData().States[2].Nickname)
			end`,
			[{ ...BLOCK, States: { 2: two } }]
		);
		expect(said()).toEqual(['Second']);
	});

	it('group cards into a deck, and drop what they let go over a bag into it', () => {
		const bag = { Name: 'Bag', GUID: 'bag001', Transform: at(-20, 0) };
		const spread = [1, 2, 3].map((n) => card(n, { Transform: at(n * 5, 0, { rotZ: 180 }) }));
		const { said, wait } = play(
			`local all = {}
			function onLoad()
				for n = 1, 3 do all[n] = getObjectFromGUID('card0' .. n) end
				local deck = group(all)[1]
				print(deck.type .. #deck.getObjects() .. deck.getObjects()[1].name)
				getObjectFromGUID('block1').setPosition({ -20, 4, 0 })
			end
			function onObjectEnterContainer(box, thing)
				if box.guid ~= 'bag001' then return end
				print(#box.getObjects()) box.reset() print(#box.getObjects())
			end`,
			[...spread, bag, BLOCK]
		);
		wait(1500);
		expect(said()).toEqual(['Deck3Card 3', '1', '0']);
	});

	it('keep face down what lies in the hand of a colour nobody plays', () => {
		const { said, pieces } = play(
			`function onLoad()
				for n = 1, 2 do getObjectFromGUID('card0' .. n).setPosition({ 31 - n / 2, 1, -20 }) end
				local held = Player.Black.getHandObjects(1)
				print(#held .. held[1].getName() .. #Player.Pink.getHandObjects())
				held[1].setPosition({ 0, 1, 0 })
				print(#Player.Black.getHandObjects())
			end`,
			[card(1), card(2, { Transform: at(5, 0) }), hand('Black', 30)]
		);
		expect(said()).toEqual(['2Card 10', '1']);
		expect([...pieces.values()].map((piece) => !!piece.down).toSorted()).toEqual([false, true]);
	});

	it('give someone another colour that is free', () => {
		const { said, wait } = play(`
			function onPlayerChangeColor(color) printToAll(color .. ' ' .. Player[color].steam_name) end
			function onLoad()
				printToAll(tostring(Player.White.changeColor('Red')))
				printToAll(tostring(Player.White.changeColor('green')) .. tostring(Player.White.seated))
			end`);
		wait(200);
		expect(said()).toEqual(['false', 'truefalse', 'Green Ann']);
	});

	it('keep the colour a script gave someone for as long as they keep their place', () => {
		const { runner, said } = play(`
			function onPlayerConnect(who)
				Player.White.changeColor('Green')
				printToAll(tostring(Player.Green.steam_name) .. ' ' .. who.color)
			end`);
		const [ann] = PEOPLE;
		const cat = { member: 'cat', name: 'Cat', host: false };
		const sit = (...people: ScriptPerson[]) => runner.receive({ type: 'people', people });
		sit({ ...ann, place: 0 });
		sit({ ...ann, place: 0 }, { ...cat, place: 1 });
		sit({ ...ann, place: 0 });
		sit({ ...ann, place: 0 }, { ...cat, place: 1 });
		sit({ ...ann, place: 1 });
		sit({ ...ann, place: 1 }, { ...cat, place: 0 });
		expect(said()).toEqual(['Ann Red', 'Ann Red', 'Cat White']);
	});

	it('lay a card on its face about either axis', () => {
		const { said, named } = play(
			`function onLoad()
				local card = getObjectFromGUID('card01')
				card.setRotation({180, 0, 0})
				printToAll(tostring(card.is_face_down))
				getObjectFromGUID('card02').setRotation({180, 0, 180})
				printToAll(tostring(getObjectFromGUID('card02').is_face_down))
			end`,
			[card(1), card(2, { Transform: at(10, 0) })]
		);
		expect(said()).toEqual(['true', 'false']);
		expect(named('Card 1')).toMatchObject({ down: true, turn: 0 });
		expect(named('Card 2').down).toBeUndefined();
	});

	it('put cards back on a deck by letting them fall on it', () => {
		const { pieces, said, wait } = play(
			`function onLoad()
				local deck = getObjectFromGUID('deck01')
				local card = deck.takeObject({ position = {10, 1, 0} })
				Wait.time(function()
					card.setPositionSmooth({0, 3, 0})
					card.setRotationSmooth({180, 0, 0})
					getObjectFromGUID('card04').setPosition({0.1, 3, 0})
				end, 1)
			end
			function onObjectEnterContainer(box, thing)
				printToAll(box.getGUID() .. ' ' .. box.getQuantity())
			end`,
			[DECK, card(4, { Transform: at(-10, 0) })]
		);
		expect(pieces.size).toBe(3);
		wait(2000);
		// The one that lies face up stays beside them.
		expect([...pieces.values()].map(({ pile }) => pile.length).toSorted()).toEqual([1, 3]);
		expect(said()).toEqual(['deck01 3']);
	});

	it('make a deck of two cards that fall on each other', () => {
		const { pieces, said, wait } = play(
			`function onLoad()
				getObjectFromGUID('card01').setPosition({5, 2, 5})
				getObjectFromGUID('card02').setPosition({5, 2, 5})
			end
			function onObjectSpawn(thing)
				printToAll(thing.tag .. ' ' .. thing.getQuantity() .. ' ' .. tostring(thing.isDestroyed()))
			end`,
			[card(1), card(2, { Transform: at(10, 0) })]
		);
		wait(1000);
		expect([...pieces.values()].map(({ pile }) => pile.length)).toEqual([2]);
		expect(said()).toEqual(['Deck 2 false']);
	});

	it('show a table from the far side when people sit there', () => {
		const far = { ...hand('White', 8), Transform: at(8, 20, { scaleX: 10, scaleZ: 5 }) };
		const json: Json = {
			LuaScript: `function onLoad()
				self = getObjectFromGUID('card01')
				self.createButton({ label = 'Go', width = 500, height = 500, position = {1, 0, 0} })
				self.setPosition({5, 1, 10})
			end`,
			ObjectStates: [
				card(1, { Transform: at(0, 10, { rotY: 0 }) }),
				far,
				{ ...far, FogColor: 'Red', GUID: 'handRe' },
				{ ...hand('Blue', 0), Transform: at(20, 0, { rotY: 270 }) }
			]
		};
		const layout = layTable(json, 'A table');
		const [piece] = withPictures(layout.pieces, new Map());
		expect(piece).toMatchObject({ turn: 0 });
		expect(piece.y).toBeGreaterThan(layout.origin.y);
		const out: ScriptOutput[] = [];
		const runner = new ScriptRunner({
			source: { json, size: layout.size, origin: layout.origin, far: layout.far },
			now: () => 0,
			time: () => 1_000_000,
			id: () => 'new',
			random: () => 0.5,
			send: (output) => void out.push(output)
		});
		runner.receive({ type: 'people', people: PEOPLE });
		runner.receive({ type: 'all', turn: 1, pieces: [piece] });
		const moved = out.flatMap((o) => (o.type === 'change' ? o.change.set : []))[0].piece;
		expect(moved.turn).toBe(0);
		expect(moved.x).toBeLessThan(piece.x);
		expect(moved.y).toBe(piece.y);
		const button = out.flatMap((o) => (o.type === 'buttons' ? (o.set ?? []) : []))[0];
		expect(button).toMatchObject({ turn: 0, y: 0 });
	});
});
