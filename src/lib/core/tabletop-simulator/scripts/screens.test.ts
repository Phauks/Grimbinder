import { describe, expect, it } from 'vitest';
import { changedScreens, type ScreenPart, type TableScreen } from '../../open-table/screens.ts';
import type { Json } from '../save-json.ts';
import { screenPictures } from '../screen-pictures.ts';
import { withPictures } from '../../open-table/table-pictures.ts';
import { layTable } from '../to-table.ts';
import { ScriptRunner, type ScriptOutput } from './runner.ts';
import type { KeptScreens } from './screens.ts';

const ICON = 'https://x.test/icon.png';
const FILE = 'a'.repeat(64);
const at = (rotY: number, more: Json = {}) => ({
	...{ posX: 0, posY: 1, posZ: 0, rotX: 0, rotY, rotZ: 0, scaleX: 2, scaleY: 1, scaleZ: 2 },
	...more
});
const token = (XmlUI: string, more: Json = {}): Json => ({
	Name: 'Custom_Token',
	GUID: 'menu01',
	Nickname: 'The menu',
	Transform: at(180),
	CustomImage: { ImageURL: 'https://x.test/menu.png' },
	XmlUI,
	CustomUIAssets: [{ Name: 'Icon', URL: ICON, Type: 0 }],
	...more
});

/** A table whose scripts run, with Ann as White, who runs the room, and Bo as Brown. */
function play(json: Json, screens?: KeptScreens) {
	const layout = layTable({ ObjectStates: [], ...json }, 'A table');
	const hand = (FogColor: string) => ({ Name: 'HandTrigger', FogColor, Transform: at(0) });
	const all = { ...json, ObjectStates: [...((json.ObjectStates as Json[]) ?? [])] };
	all.ObjectStates.push(hand('White'), hand('Brown'));
	const out: ScriptOutput[] = [];
	let [time, ids, seed] = [0, 0, 1];
	const runner = new ScriptRunner({
		source: {
			json: all,
			size: layout.size,
			origin: layout.origin,
			far: layout.far,
			pictures: { [ICON]: FILE }
		},
		screens,
		now: () => time,
		time: () => time,
		id: () => `new-${ids++}`,
		random: () => (seed = (seed * 16807) % 2147483647) / 2147483647,
		send: (output) => void out.push(output)
	});
	runner.receive({
		type: 'people',
		people: [
			{ member: 'ann', name: 'Ann', host: true },
			{ member: 'bo', name: 'Bo', host: false }
		]
	});
	runner.receive({ type: 'all', turn: 1, pieces: withPictures(layout.pieces, new Map()) });
	const shown = () =>
		out.reduce<TableScreen[]>(
			(was, o) => (o.type === 'screens' ? changedScreens(was, o) : was),
			[]
		);
	const every = (parts: readonly ScreenPart[]): ScreenPart[] =>
		parts.flatMap((part) => [part, ...every(part.parts ?? [])]);
	return {
		screens: shown,
		out,
		part: (words: string) =>
			every(shown().flatMap(({ parts }) => parts)).find((part) => part.words === words)!,
		press(part: ScreenPart, by = 'bo', text = '-1') {
			const screen = shown().find(({ parts }) => every(parts).some(({ id }) => id === part.id))!;
			runner.receive({ type: 'press', by, id: `${screen.id}:screen:${part.id}`, text });
			this.wait();
		},
		wait(ms = 300) {
			for (const end = time + ms; time < end;) {
				time += 50;
				runner.receive({ type: 'tick' });
			}
		},
		said: () =>
			out.flatMap((o) => (o.type === 'say' ? [o.words] : o.type === 'problem' ? [o.problem] : [])),
		missing: () => out.flatMap((o) => (o.type === 'missing' ? [o.name] : []))
	};
}

describe("a table's own screens", () => {
	it('show with their defaults, colours, places and pictures', () => {
		const { screens } = play({
			XmlUI: `<Defaults>
					<Text color="White" fontSize="20"/><Button class="big" width="300"/><Button width="80"/>
				</Defaults>
				<Panel width="400" height="50%" color="rgba(0, 0.5, 1, 0.5)" rectAlignment="UpperRight"
					offsetXY="-10 -20" outline="#000" outlineSize="2 -2">
					<Text alignment="UpperLeft"><color=red>Round</color> [b]2[/b]<br/><b>now</b></Text>
					<Button class="big" onClick="go">Go</Button>
				</Panel>
				<Image image="Icon" width="50" height="50" onClick="go" tooltip="Press me"/>
				<Text active="false">Hidden</Text>`,
			CustomUIAssets: [{ Name: 'Icon', URL: ICON }]
		});
		const [view] = screens();
		expect(view).toMatchObject({ id: 'view', width: 1920, height: 1080 });
		expect(view.at).toBeUndefined();
		expect(view.parts).toMatchObject([
			{
				...{ kind: 'box', width: 400, height: '50%', ground: '#0080ff80', hold: [100, 0] },
				...{ dx: -10, dy: 20, line: { colour: '#000000', width: 2 } },
				parts: [
					{ kind: 'box', words: 'Round 2\nnow', size: 20, ink: '#ffffff', to: [0, 0] },
					{ kind: 'button', words: 'Go', width: 300, press: true, ground: '#ffffff' }
				]
			},
			{ kind: 'box', picture: FILE, press: true, tip: 'Press me' }
		]);
	});

	it('leave no mark behind, however they are put inside each other', () => {
		const { part } = play({ XmlUI: `<Text text="Go &lt;b&lt;b&gt;&gt;now&lt;/b&gt;"/>` });
		expect(part('Go now')).toBeDefined();
	});

	it('lie on their object the right way up, however their maker turned them', () => {
		const text = (rotation: string) =>
			`<Text width="100" height="40" position="30 20 -10" rotation="${rotation}">Hi</Text>`;
		const [onCard] = play({ ObjectStates: [token(text('0 0 180'))] }).screens();
		const [onCounter] = play({
			ObjectStates: [token(text('0 0 0'), { Transform: at(0) })]
		}).screens();
		expect(onCard.at).toMatchObject({ x: 0, y: 0, turn: 0, unit: 0.09 });
		expect(onCard.at!.on).toBeDefined();
		expect(onCard).toMatchObject({ width: 160, height: 80 });
		// What is up and right on an object turned half round is down and left of the person.
		expect(onCard.parts[0]).toMatchObject({ dx: -30, dy: 20 });
		expect(onCounter.at!.turn).toBe(0);
		expect(onCounter.parts[0]).toMatchObject({ dx: 30, dy: -20 });
		expect(onCard.parts[0].turn).toBeUndefined();
		// One on the back only shows once the object is turned over.
		expect(play({ ObjectStates: [token(text('180 0 0'))] }).screens()).toEqual([]);
	});

	it('are for the colours they name, and the host', () => {
		const { part, screens } = play({
			XmlUI: `<Text visibility="Brown">b</Text><Text visibility="White|Brown">both</Text>
				<Text visibility="Host">host</Text><Text visibility="Black">none</Text><Text visibility="">all</Text>`
		});
		expect(screens()).toHaveLength(1);
		expect(part('b').who).toEqual(['bo']);
		expect(part('both').who).toEqual(['ann', 'bo']);
		expect(part('host').who).toEqual(['ann']);
		expect(part('none').who).toEqual([]);
		expect(part('all').who).toBeUndefined();
	});

	it('are as the scripts left them when the table is opened again', () => {
		const json = {
			LuaScript: `function start() UI.setAttribute('title', 'text', 'Round 2') UI.hide('start') end`,
			XmlUI: '<Text id="title">Menu</Text><Button id="start" onClick="start">Start</Button>',
			ObjectStates: [token('<Text>As made</Text>')]
		};
		const first = play(json);
		first.press(first.part('Start'));
		first.wait(25_000);
		const kept = first.out.findLast((o) => o.type === 'saved')!.screens;
		expect(Object.keys(kept)).toEqual(['-1']);
		const again = play(json, kept);
		expect(again.part('Round 2')).toBeDefined();
		expect(again.part('Start')).toBeUndefined();
		expect(again.part('As made')).toBeDefined();
	});

	it('call the script when pressed, and change as it says', () => {
		const at = play({
			LuaScript: `function start(player, value, id)
					print(player.color .. ' ' .. value .. ' ' .. id)
					UI.setAttribute('title', 'text', 'Started')
					UI.setAttributes('title', { color = 'Red', fontSize = 30 })
					UI.hide('start')
				end
				function level(player, value) UI.setValue('shown', 'Level ' .. value) end`,
			XmlUI: `<Text id="title">Menu</Text><Text id="shown">Level 1</Text>
				<Button id="start" onClick="start(easy)">Start</Button>
				<Slider id="s" minValue="0" maxValue="9" wholeNumbers="true" onValueChanged="level"/>
				<Toggle onValueChanged="level">Key</Toggle>`,
			ObjectStates: [
				token(`<Button onClick="own">Own</Button><Button onClick="Global/start">Theirs</Button>`, {
					LuaScript: `function own() print('mine') self.UI.setAttribute('x', 'y', 'z') end
						function onLoad() print(#self.UI.getXmlTable() .. ' ' .. tostring(self.UI.getAttribute('no', 'x'))) end`
				})
			]
		});
		expect(at.part('Key')).toMatchObject({ kind: 'toggle', press: true });
		at.press(at.part('Start'));
		expect(at.part('Started')).toMatchObject({ ink: expect.stringMatching(/^#/), size: 30 });
		expect(at.part('Start')).toBeUndefined();
		const slider = at.screens()[0].parts.find(({ kind }) => kind === 'slider')!;
		expect(slider).toMatchObject({ value: 0, least: 0, most: 9, steps: true });
		at.press(slider, 'ann', '7');
		expect(at.part('Level 7')).toBeDefined();
		at.press(at.part('Key'), 'ann', 'True');
		expect(at.part('Key').on).toBe(true);
		at.press(at.part('Own'));
		at.press(at.part('Theirs'));
		expect(at.said()).toEqual(['2 nil', 'Brown easy start', 'mine', 'Brown -1']);
	});

	it('can be made by a script, and what there is nothing like here is told once', () => {
		const { part, missing } = play({
			LuaScript: `function onLoad()
					UI.setXmlTable({{ tag = 'VerticalLayout', attributes = { padding = '1 2 3 4', spacing = 5 },
						children = { { tag = 'Text', value = 'One' }, { tag = 'VideoPlayer' }, { tag = 'VideoPlayer' } } }})
					self.UI.setXml(UI.getXml() .. '<Text>Two</Text>')
				end`
		});
		expect(part('One')).toBeDefined();
		expect(part('Two')).toBeDefined();
		expect(missing()).toEqual(['<VideoPlayer>']);
	});

	it('keep their pictures when a script passes none with new ones', () => {
		const { screens } = play({
			CustomUIAssets: [{ Name: 'Icon', URL: ICON, Type: 0 }],
			LuaScript: `function onLoad()
					UI.setXmlTable({{ tag = 'Image', attributes = { image = 'Icon' } }}, {})
				end`
		});
		expect(JSON.stringify(screens())).toContain(FILE);
	});

	it('use the pictures of every screen in the file, in bags too', () => {
		const bag = { Name: 'Bag', ContainedObjects: [token('<Image image="Icon"/>')] };
		expect(screenPictures({ ObjectStates: [bag, token('')] })).toEqual([ICON]);
	});

	it('lay out tables, grids, bars and lists to scroll', () => {
		const { screens, part } = play({
			XmlUI: `
				<VerticalScrollView id="list" width="400" height="100">
					<TableLayout columnWidths="125 0" height="300" cellSpacing="2">
						<Row preferredHeight="40">
							<Cell><Text>Name</Text></Cell><Cell><Text>Rest</Text></Cell>
						</Row>
						<Row><Cell columnSpan="2"><Text>Both</Text></Cell></Row>
					</TableLayout>
				</VerticalScrollView>
				<HorizontalLayout childForceExpandWidth="false" childAlignment="MiddleCenter">
					<Button onClick="go">Go</Button>
				</HorizontalLayout>
				<GridLayout cellSize="34 30" constraint="FixedRowCount" constraintCount="2">
					<Text>1</Text><Text>2</Text><Text>3</Text>
				</GridLayout>
				<ProgressBar percentage="40" showPercentageText="true" fillImageColor="#00ff00"/>`
		});
		const [list, row, grid, bar] = screens()[0].parts;
		expect(list).toMatchObject({ scroll: 'y', height: 100 });
		const [first, second] = list.parts![0].parts!;
		expect(first).toMatchObject({ flow: 'row', height: 40, grow: 0 });
		expect(first.parts).toMatchObject([{ width: 125, grow: 0 }, { grow: 1 }]);
		expect(second.parts).toMatchObject([{ grow: 2 }]);
		expect(second.grow).toBeUndefined();
		expect(row).toMatchObject({ flow: 'row', hugX: true, to: [50, 50] });
		expect(part('Go')).toMatchObject({ kind: 'button', press: true });
		expect(grid).toMatchObject({ flow: 'grid', cell: [34, 30], columns: 2 });
		expect(bar).toMatchObject({ kind: 'bar', value: 40, most: 100, fill: '#00ff00', words: '40%' });
	});

	it('are as large as what is in them when their maker gave no size', () => {
		const grid = `<GridLayout cellSize="270 110" spacing="30" constraint="FixedColumnCount"
			constraintCount="2" position="0 20 0"><Text>1</Text><Text>2</Text><Text>3</Text></GridLayout>`;
		const { screens } = play({ ObjectStates: [token(grid)] });
		expect(screens()[0]).toMatchObject({ width: 570, height: 290 });
	});

	it('can be read and written back whole by a script, however deep their parts are', () => {
		const deep = (inside: string) => '<Panel>'.repeat(12) + inside + '</Panel>'.repeat(12);
		const { screens } = play({
			ObjectStates: [
				token(deep('<Dropdown id="pick"><Option>None</Option></Dropdown>'), {
					LuaScript: `function onLoad()
						local all = self.UI.getXmlTable()
						local at = all[1]
						while at.attributes.id ~= 'pick' do at = at.children[1] end
						at.children[2] = { tag = 'Option', value = 'England', attributes = {}, children = {} }
						at.children[2].attributes.selected = 'true'
						self.UI.setXmlTable(all, {})
					end`
				})
			]
		});
		let [part] = screens()[0].parts;
		while (part.parts) [part] = part.parts;
		expect(part).toMatchObject({ options: ['None', 'England'], value: 1 });
	});

	it('let a script read what a toggle was, and turn it itself', () => {
		const at = play({
			LuaScript: `
				function turn(_, _, id)
					UI.setAttribute(id, 'isOn', UI.getAttribute(id, 'isOn') == 'true' and 'false' or 'true')
				end
				function refuse(_, _, id) UI.setAttribute(id, 'isOn', 'false') end
				function leave(_, value, id) print(UI.getAttribute(id, 'isOn')) end`,
			XmlUI: `
				<Toggle id="a" isOn="false" onValueChanged="turn">Turned</Toggle>
				<Toggle id="b" isOn="false" onValueChanged="refuse">Refused</Toggle>
				<Toggle id="c" isOn="false" onValueChanged="leave">Left</Toggle>`
		});
		for (const words of ['Turned', 'Refused', 'Left']) at.press(at.part(words), 'ann', 'True');
		expect(['Turned', 'Refused', 'Left'].map((words) => !!at.part(words).on)).toEqual([
			true,
			false,
			true
		]);
		expect(at.said()).toEqual(['false']);
	});

	it('are placed from the middle of their object, whichever edge their maker counted from', () => {
		const menu = (rest: string) =>
			token(`<Panel width="300" height="100" ${rest}><Text>A</Text></Panel>`);
		const { screens } = play({
			ObjectStates: [menu('rectAlignment="UpperLeft" offsetXY="-500 0"')]
		});
		const [{ width, height, parts }] = screens();
		expect([parts[0].dx, parts[0].dy, parts[0].hold]).toEqual([-400, 0, undefined]);
		expect([width, height]).toEqual([1100, 100]);
	});

	it('take a choice, what is written and one of a group', () => {
		const at = play({
			LuaScript: `
				function heard(player, value, id) print(id .. '=' .. value) end`,
			XmlUI: `
				<Dropdown id="map" onValueChanged="heard">
					<Option>Small</Option><Option selected="true">Large</Option>
				</Dropdown>
				<Dropdown id="count" onValueChanged="heard(selectedIndex)" value="1">
					<Option>One</Option><Option>Two</Option><Option>Three</Option>
				</Dropdown>
				<InputField id="name" onEndEdit="heard" placeholder="Your name" characterLimit="8"/>
				<InputField id="age" onEndEdit="heard" characterValidation="Integer">7</InputField>
				<ToggleGroup id="level" onValueChanged="heard">
					<Toggle isOn="true">Easy</Toggle><Toggle id="hard" onValueChanged="heard">Hard</Toggle>
				</ToggleGroup>
				<ToggleButton id="sound" onValueChanged="heard" selectedBackgroundColor="#00ff00"
					deselectedBackgroundColor="#ff0000">Sound</ToggleButton>`
		});
		const [map, count, name] = at.screens()[0].parts;
		expect(map).toMatchObject({ kind: 'choice', options: ['Small', 'Large'], value: 1 });
		at.press(map, 'ann', '0');
		expect(at.screens()[0].parts[0].value).toBe(0);
		at.press(count, 'ann', '2');
		expect(name).toMatchObject({ kind: 'input', hint: 'Your name', longest: 8 });
		at.press(name, 'ann', 'Ann');
		expect(at.part('Ann')).toMatchObject({ id: name.id });
		expect(at.part('7')).toMatchObject({ kind: 'input', only: 'whole' });
		at.press(at.part('Hard'), 'ann', 'True');
		expect([at.part('Easy').on, at.part('Hard').on]).toEqual([undefined, true]);
		// One that is on stays on.
		at.press(at.part('Hard'), 'ann', 'False');
		expect(at.part('Hard').on).toBe(true);
		expect(at.part('Sound').ground).toBe('#ff0000');
		at.press(at.part('Sound'));
		expect(at.part('Sound')).toMatchObject({ on: true, ground: '#00ff00' });
		expect(at.said()).toEqual([
			...['map=Small', 'count=2', 'name=Ann'],
			...['hard=True', 'level=1', 'sound=True']
		]);
	});
});
