/**
 * Reading a Bloodstar Clocktica save (`full.json`). Its script file (`script.json`) leaves out
 * the almanac and who made it, so a script is read from the save instead (Trevor, 2026-12-25:
 * "A blood star converter?"). It becomes a script list in TPI's format, which the loader and a
 * connector read as any other.
 */
import type { ScriptProblem } from './script.ts';
import { DESCRIPTION_MAX_LENGTH } from './types.ts';
import { isObject, type Json } from './validate.ts';

const object = (v: unknown): Json => (isObject(v) ? v : {});
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
const lines = (v: unknown) =>
	text(v)
		.split('\n')
		.map((line) => line.trim())
		.filter(Boolean);
const slug = (id: string) => id.toLowerCase().replace(/[^a-z0-9]/g, '') || id;

const ENTITIES: Readonly<Record<string, string>> = {
	amp: '&',
	lt: '<',
	gt: '>',
	quot: '"',
	apos: "'",
	nbsp: ' '
};

function entity(all: string, name: string): string {
	if (!name.startsWith('#')) return ENTITIES[name] ?? all;
	const code =
		name[1] === 'x' || name[1] === 'X' ? parseInt(name.slice(2), 16) : Number(name.slice(1));
	return Number.isInteger(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : all;
}

/** Without its tags, taken out again until none is left (one inside another makes a new one). */
function untagged(html: string): string {
	let out = html;
	let before: string;
	do {
		before = out;
		out = out.replace(/<[^<>]*>/g, '');
	} while (out !== before);
	return out;
}

/** Almanac text is saved as HTML paragraphs. Only its plain text leaves here, a paragraph a line. */
const plain = (v: unknown): string =>
	untagged(text(v).replace(/<\/(p|li|div)>|<br\s*\/?>/gi, '\n'))
		.replace(/&(#?\w+);/g, entity)
		.replace(/[ \t]+/g, ' ')
		.replace(/\s*\n\s*/g, '\n')
		.trim();

/** Its `special` words that the app has a feature for. */
const SPECIAL: Readonly<Record<string, Json>> = {
	showGrimoire: { type: 'signal', name: 'grimoire', time: 'night' },
	point: { type: 'ability', name: 'pointing', time: 'day' }
};

/** Only an object with a list of characters and its details is a save. */
export function isBloodstarSave(json: unknown): json is Json {
	return isObject(json) && Array.isArray(json.characterList) && isObject(json.meta);
}

/** Entries without what they'd leave empty. */
const filled = (entry: Json): Json =>
	Object.fromEntries(
		Object.entries(entry).filter(
			([, v]) =>
				v !== undefined &&
				v !== '' &&
				!(Array.isArray(v) && v.length === 0) &&
				!(isObject(v) && Object.keys(v).length === 0)
		)
	);

/** Where each character that acts on a night comes in it, numbered as Bloodstar's own file does. */
function placesIn(save: Json, characters: Json[], night: 'first' | 'other') {
	const acting = list(save[`${night}NightOrder`]).filter((id) =>
		text(characters.find((c) => c.id === id)?.[`${night}NightReminder`])
	);
	const from = night === 'first' ? 11 : 2;
	return (id: unknown): number | undefined => {
		const at = acting.indexOf(id);
		return at < 0 ? undefined : from + at;
	};
}

export interface BloodstarScript {
	script: Json[];
	/** What the app can't use as it is, for the person importing it. */
	problems: ScriptProblem[];
}

const warning = (where: string, message: string): ScriptProblem => ({
	severity: 'warning',
	where,
	message
});

export function bloodstarScript(save: Json): BloodstarScript {
	const meta = object(save.meta);
	const links = object(save.links);
	const entries = list(save.characterList).filter(isObject);
	const own = entries.filter((c) => c.team !== 'jinxes');
	const author = text(meta.author) || /\/p\/([^/]+)\//.exec(text(links.script))?.[1] || '';
	const page = text(links.almanac);
	const first = placesIn(save, own, 'first');
	const other = placesIn(save, own, 'other');

	const characters = own.map((c): Json => {
		const written = object(c.almanac);
		const special = SPECIAL[text(c.special)];
		return filled({
			id: slug(text(c.id)),
			name: text(c.name),
			team: c.team === 'traveler' ? 'traveller' : c.team,
			ability: text(c.ability),
			image: text(c.styledImage),
			flavor: plain(written.flavor),
			setup: c.setup === true ? true : undefined,
			reminders: lines(c.characterReminderTokens),
			remindersGlobal: lines(c.globalReminderTokens),
			firstNight: first(c.id),
			otherNight: other(c.id),
			firstNightReminder: text(c.firstNightReminder),
			otherNightReminder: text(c.otherNightReminder),
			special: special ? [special] : undefined,
			almanac: filled({
				overview: plain(written.overview),
				howToRun: plain(written.howToRun),
				examples: plain(written.examples),
				tips: plain(written.tip)
			}),
			credit: filled({ by: author, art: plain(c.attribution), page })
		});
	});

	// A jinx is saved as a character named after one of the pair, or both ("A&B"). With one name,
	// the other is only in its words; where they name no one either, the jinx stays readable under
	// How to run.
	const problems: ScriptProblem[] = [];
	const called = (name: string) => characters.find((c) => c.name === name.trim());
	for (const jinx of entries.filter((c) => c.team === 'jinxes')) {
		const reason = plain(jinx.ability);
		const [a = '', b] = text(jinx.name).split('&');
		const one = called(a);
		if (!reason) continue;
		if (!one) {
			const name = text(jinx.name);
			problems.push(warning(name, `No character is called “${name}”, so its jinx was left out.`));
			continue;
		}
		const two = b
			? called(b)
			: characters.find((c) => c !== one && c.name && reason.includes(c.name as string));
		if (two) {
			one.jinxes = [...list(one.jinxes), { id: two.id, reason }];
		} else {
			const almanac = object(one.almanac);
			const howToRun = [text(almanac.howToRun), `Jinx: ${reason}`].filter(Boolean).join('\n');
			one.almanac = { ...almanac, howToRun };
			const name = one.name as string;
			problems.push(
				warning(
					name,
					`Bloodstar doesn’t say who ${name}’s jinx is with, so the app won’t apply it. You can read it under How to run.`
				)
			);
		}
	}

	const about = object(save.almanac);
	const description = [plain(about.synopsis), plain(about.overview)]
		.filter(Boolean)
		.join('\n')
		.slice(0, DESCRIPTION_MAX_LENGTH);
	const details = filled({
		id: '_meta',
		name: text(meta.name),
		author,
		logo: text(meta.logo),
		almanac: page,
		description
	});
	return { script: [details, ...characters], problems };
}

/** `value` as the loader reads it: a save becomes its script, anything else stays as it is. */
export function asScriptList(value: unknown): { json: unknown; problems: ScriptProblem[] } {
	if (!isBloodstarSave(value)) return { json: value, problems: [] };
	const { script, problems } = bloodstarScript(value);
	return { json: script, problems };
}
