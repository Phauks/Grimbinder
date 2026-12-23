import '../../src/lib/core/data/character-rules.ts';
import { builderRules } from '../../src/lib/core/rules/character-builder-rules.ts';
import type { FieldSpec } from '../../src/lib/core/data/field-spec.ts';
import { rulesetById } from '../../src/lib/core/data/ruleset/index.ts';
const game = rulesetById(process.argv[2] ?? 'ultimate-werewolf');
if (!game) throw new Error('no game');
const seen = new Set<FieldSpec>();
function sig(s: FieldSpec, depth = 0): string {
	if (seen.has(s) || depth > 7) return '…';
	seen.add(s);
	try {
		const note = s.about && depth > 0 ? ` /*${s.about}*/` : '';
		const en = (v: readonly string[]) => v.map((x) => (s.names?.[x] && s.names[x] !== x ? `"${x}"(${s.names[x]})` : `"${x}"`)).join('|');
		const one = (): string => {
			switch (s.kind) {
				case 'true': return 'true';
				case 'boolean': return 'bool';
				case 'count': return 'int>0';
				case 'number': return 'int>=0';
				case 'integer': return 'int';
				case 'string': return 'text';
				case 'token': return 'REMINDER';
				case 'tokens': return '[REMINDER]';
				case 'strings': return '[text]';
				case 'numbers': return '[int]';
				case 'enum': return s.open ? 'TYPE' : en(s.values);
				case 'enums': return s.open ? '[TYPE]' : `[${en(s.values)}]`;
				case 'character': return 'CHARACTER_ID';
				case 'text': return 'any';
				case 'list': return `[${sig(s.of, depth + 1)}]`;
				case 'byToken': return `{REMINDER: ${sig(s.of, depth + 1)}}`;
				case 'byKey': return `{text: ${sig(s.of, depth + 1)}}`;
				case 'byCharacter': return `{CHARACTER_ID: ${sig(s.of, depth + 1)}}`;
				case 'object': return `{${s.fields.filter((f) => !f.spec.official).map((f) => `${f.key}${f.optional ? '?' : ''}: ${sig(f.spec, depth + 1)}`).join(', ')}}`;
				case 'variants': return s.variants.map((v) => sig(v.spec, depth + 1)).join(' OR ');
			}
		};
		return one() + note;
	} finally { seen.delete(s); }
}
const skip = new Set(['jinxes']);
const rules = builderRules(game).filter((r) => !skip.has(r.key));
const lines = rules.map((r) => `${r.key} — ${r.label}: ${r.description}\n  ${sig(r.field as FieldSpec)}`);
if (process.argv[3] === 'index') console.log(rules.map((r) => `${r.key}: ${r.description}`).join('\n'));
else console.log(lines.join('\n'));
