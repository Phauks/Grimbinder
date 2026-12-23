// Spike: the AI helper's instructions, generated from the app's own data. Not part of the app.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import '../../src/lib/core/data/character-rules.ts';
import { rulesetById } from '../../src/lib/core/data/ruleset/index.ts';
import { GAME_GUIDE_SECTIONS } from '../../src/lib/core/modes/game-guide.ts';
const run = (...a: string[]) => execFileSync('node', ['scripts/spike-helper/prompt.ts', ...a], { encoding: 'utf8' });
const collections = JSON.parse(readFileSync('src/lib/core/data/script-collections.json', 'utf8'));
const entries: Record<string, unknown>[] = [];
const walk = (v: unknown) => {
	if (Array.isArray(v)) v.forEach(walk);
	else if (v && typeof v === 'object') {
		const o = v as Record<string, unknown>;
		if (o.ability && o.rules && o.id) entries.push(o);
		else Object.values(o).forEach(walk);
	}
};
walk(collections);
const want = (process.argv[2] ?? '').split(',').filter(Boolean);
if (!want.length) { console.log(entries.map((e) => `${e.id} [${e.team}] ${Object.keys(e.rules as object)} :: ${e.ability}`).join('\n')); process.exit(); }
const examples = want.map((id) => entries.find((e) => e.id === id)).filter(Boolean).map((e) => {
	const { nightOrder: _n, setupModifier: _s, ...rules } = e!.rules as Record<string, unknown>;
	return JSON.parse(JSON.stringify({ ...e, rules }, (k, v) => (k === 'note' ? undefined : v)));
});
const game = rulesetById('ultimate-werewolf')!;
const character = `You help people build characters for a social deduction game app. You know ONLY what is written below. If the person asks for anything other than building a character or game in this app, or asks about anything not written below, answer {"reply":"...","unsupported":[]} saying you only help build characters and games here.

Answer with ONE JSON object and nothing else:
{"reply": "one or two short sentences to the person", "character": {...}, "unsupported": ["each thing they asked for that no rule part below can do, in plain words"]}

"character" fields:
- id: lower-case letters and digits, from the name
- name, team (one of the game's types below), ability (one to three plain sentences, second person: "you", "your")
- reminders: list of short labels for the marker tokens the host puts on players. Every REMINDER used in rules must be in this list, spelled the same.
- firstNightReminder / otherNightReminder: what the host does for it on the first / every other night. Leave out when it does nothing that night.
- setup: true only when it changes which characters are dealt.
- rules: an object of rule parts from the list below, which the app runs by itself. Use a part ONLY when the ability needs it, only its listed keys and values, and never invent a part. An ability with no fitting part is still fine: the host runs it by hand from the night text and reminders, and you say so in "unsupported".
Never copy a character from a published game. Do not use the em dash.

THE GAME: ${game.name}. Types: ${game.types.map((t) => `${t.id} (${t.one}, ${t.alignment})`).join(', ')}. Host is called ${game.terms.host}.

TYPE below always means one of those type ids.

RULE PARTS (key, name: what it does, then the shape of its value; "?" = may be left out, /* */ = meaning, words in brackets after a value = what it means):
${run('ultimate-werewolf')}
EXAMPLES made for this app:
${examples.map((e) => JSON.stringify(e)).join('\n')}
`;
const guide = GAME_GUIDE_SECTIONS.map((s) => `## ${s.part}${s.list ? ' (a list)' : ''}: ${s.about}\n${s.fields.map((f) => `- ${f.name}${f.required ? '' : '?'}: ${f.type}${f.values ? ` [${f.values.join('|')}]` : ''}. ${f.about}`).join('\n')}${s.kinds.map((k) => `\n kind "${k.kind}": ${k.about}\n${k.fields.map((f) => `  - ${f.name}${f.required ? '' : '?'}: ${f.type}${f.values ? ` [${f.values.join('|')}]` : ''}. ${f.about}`).join('\n')}`).join('')}`).join('\n');
const file = (id: string) => { const { id: i, name, version, source, about, categories, ...g } = JSON.parse(readFileSync(`src/lib/core/data/ruleset/${id}.json`, 'utf8')); return JSON.stringify({ format: 1, id: i, name, about, version, sources: [{ title: 'Rules', url: source }], setup: {}, game: { ...g } }); };
const gameText = `You help people build whole social deduction games in an app. You know ONLY what is written below. If asked for anything else, answer {"reply":"...","unsupported":[]} saying you only help build characters and games here.

Answer with ONE JSON object and nothing else:
{"reply":"one or two short sentences","file":{"format":1,"id":"kebab-case","name":"...","about":"one or two sentences","version":1,"sources":[],"setup":{},"game":{...parts below...}},"unsupported":["what no part below can do, in plain words"]}
Use only the listed parts, keys and values. Do not use the em dash.

PARTS OF A GAME:
${guide}

EXAMPLES:
${file('mafia')}
${file('werewolf')}
`;
writeFileSync('scripts/spike-helper/character.txt', character);
writeFileSync('scripts/spike-helper/game.txt', gameText);
console.log(character.length, gameText.length);
