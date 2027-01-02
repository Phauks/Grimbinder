/**
 * Every script of a table to read (plan M264): the table's own first, then each piece's, with
 * what starts something in it: a button, a button on a screen, or the game by itself.
 */
import { CARDS, DECKS, objects, text, type Json } from '../save-json.ts';
import { tokens } from './dialect.ts';
import { outline, type ScriptOutline, type ScriptPart } from './outline.ts';

export type ScriptOwner =
	'table' | 'card' | 'deck' | 'bag' | 'zone' | 'board' | 'counter' | 'die' | 'tile' | 'piece';

export interface ScriptAction {
	/** The words on its button, where it has any. */
	label: string;
	part: ScriptPart;
	/** Someone presses it; the rest the game starts by itself. */
	press: boolean;
}
export interface TableScript extends ScriptOutline {
	code: string;
	/** What it is on, and the name its maker gave that. */
	owner: ScriptOwner;
	name: string;
	/** How many pieces have this same script. */
	pieces: number;
	/** None for a script that is only there for others to call. */
	actions: ScriptAction[];
}

const OWNERS: [ScriptOwner, RegExp][] = [
	['bag', /Bag/],
	['zone', /Trigger|Zone/],
	['board', /Board/],
	['counter', /^Counter$|^Digital_Clock$/],
	['die', /^Die_|Dice/],
	['tile', /Tile|Token/]
];
function ownerOf({ Name }: Json): ScriptOwner {
	const kind = typeof Name === 'string' ? Name : '';
	if (CARDS.has(kind)) return 'card';
	if (DECKS.has(kind)) return 'deck';
	return OWNERS.find(([, is]) => is.test(kind))?.[0] ?? 'piece';
}

/** Tabletop Simulator gives every piece a script of two empty functions, which says nothing. */
function isEmpty(code: string): boolean {
	const words = tokens(code)
		.filter(({ text: word, kind }) => kind !== 'space' && !word.startsWith('--'))
		.map(({ text: word }) => word)
		.join(' ');
	return !words.replace(/function \w+ \((?: \w+| ,)* \) end/g, '').trim();
}

const TABLE = '';
/** A button of a screen: the function it calls, perhaps with whose that is, and its words. */
const SCREEN_BUTTON = /<(\w+)\b([^<>]*?)\bonClick\s*=\s*"([^"()]+)[^"]*"([^<>]*)>([^<]*)/g;
function screenButtons(xml: unknown, owner: string) {
	if (typeof xml !== 'string') return [];
	return [...xml.matchAll(SCREEN_BUTTON)].map(([, , before, call, after, inside]) => {
		const [whose, name] = call.includes('/') ? call.split('/') : [owner, call];
		const words = /\btext\s*=\s*"([^"]*)"/.exec(before + after)?.[1] ?? inside;
		return { owner: whose === 'Global' ? TABLE : whose, calls: name.trim(), label: words.trim() };
	});
}

/** One for those that are the same. */
export function tableScripts(json: Json): TableScript[] {
	const scripts = new Map<string, TableScript>();
	const byOwner = new Map<string, TableScript>();
	const pressed: { owner: string; calls: string; label: string }[] = [];
	const take = (object: Json, id: string) => {
		pressed.push(...screenButtons(object.XmlUI, id));
		const written = typeof object.LuaScript === 'string' ? object.LuaScript : '';
		const code = written.replace(/\r\n?/g, '\n').trimEnd();
		let script = scripts.get(code);
		if (script) script.pieces++;
		else if (code.trim() && !isEmpty(code)) {
			const owner = id === TABLE ? 'table' : ownerOf(object);
			const name = id === TABLE ? '' : text(object.Nickname);
			script = { ...outline(code), code, owner, name, pieces: 1, actions: [] };
			scripts.set(code, script);
		}
		if (script) byOwner.set(id, script);
	};
	const walk = (all: Json[]) => {
		for (const object of all) {
			if (typeof object.GUID === 'string' && object.GUID) take(object, object.GUID);
			walk(objects(object.ContainedObjects));
		}
	};
	take(json, TABLE);
	walk(objects(json.ObjectStates));

	const own = byOwner.get(TABLE);
	const start = (script: TableScript | undefined, calls: string, label: string) => {
		// A piece's button may call the table's function.
		for (const from of new Set([script, own])) {
			const part = from?.parts.find(({ name }) => name === calls);
			if (!from || !part) continue;
			const known = from.actions.some((action) => action.part === part && action.label === label);
			if (!known && part.steps.length) from.actions.push({ label, part, press: true });
			return;
		}
	};
	for (const script of scripts.values())
		for (const { calls, label } of script.buttons) start(script, calls, label);
	for (const { owner, calls, label } of pressed) start(byOwner.get(owner), calls, label);
	for (const script of scripts.values())
		for (const part of script.events)
			if (part.steps.length && !script.actions.some((action) => action.part === part))
				script.actions.push({ label: '', part, press: false });
	return [...scripts.values()];
}
