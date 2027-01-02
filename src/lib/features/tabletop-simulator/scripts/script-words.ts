/** What a script does, in words. */
import type { ScriptPart, StepKind } from '#lib/core/tabletop-simulator/scripts/outline.ts';
import type {
	ScriptAction,
	TableScript
} from '#lib/core/tabletop-simulator/scripts/script-list.ts';
import type { PlainMessageKey } from '#lib/i18n/catalog.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import type { IconSlot } from '#lib/ui/icons/catalogue.ts';

/** A function's own name as words: `SplayTokens` and `splay_tokens` are "Splay tokens". */
export function nameWords(name: string): string {
	const words = name
		.replace(/^.*\./, '')
		.replace(/_+/g, ' ')
		.replace(/([a-z\d])([A-Z])/g, '$1 $2')
		.trim()
		.toLowerCase();
	return words.charAt(0).toUpperCase() + words.slice(1);
}

/** What starts a function that the game calls by itself; the first that fits. */
const WHEN: [RegExp, PlainMessageKey][] = [
	[/^onload$/i, 'table-import.scripts.when.load'],
	[/^onsave$/i, 'table-import.scripts.when.save'],
	[/Update$/, 'table-import.scripts.when.update'],
	[/Enter\w*Container$/, 'table-import.scripts.when.enterPile'],
	[/Leave\w*Container$/, 'table-import.scripts.when.leavePile'],
	[/^onCollision/, 'table-import.scripts.when.touch'],
	[/Enter/, 'table-import.scripts.when.enter'],
	[/Leave/, 'table-import.scripts.when.leave'],
	[/Drop/, 'table-import.scripts.when.drop'],
	[/Pick/, 'table-import.scripts.when.pick'],
	[/Randomize/, 'table-import.scripts.when.random'],
	[/Rotate/, 'table-import.scripts.when.turn'],
	[/Spawn/, 'table-import.scripts.when.spawn'],
	[/Destroy/i, 'table-import.scripts.when.destroy'],
	[/Search/, 'table-import.scripts.when.search'],
	[/ChangeColor/, 'table-import.scripts.when.seat'],
	[/Disconnect/, 'table-import.scripts.when.left'],
	[/Connect/, 'table-import.scripts.when.join'],
	[/PlayerTurn$/, 'table-import.scripts.when.next'],
	[/Scripting/, 'table-import.scripts.when.key'],
	[/Chat/, 'table-import.scripts.when.chat']
];

export function actionWords({ label, part, press }: ScriptAction): string {
	const when = press ? undefined : WHEN.find(([is]) => is.test(part.name))?.[1];
	return label || (when ? t(when) : nameWords(part.name));
}

/** What a script is on: its maker's name for that, else what it is. */
export const ownerWords = ({ name, owner }: TableScript): string =>
	name || t(`table-import.scripts.on.${owner}`);

export const STEP_ICONS: Record<StepKind, IconSlot> = {
	deal: 'deal',
	shuffle: 'random',
	take: 'deck',
	put: 'library',
	move: 'swap',
	turn: 'rotateClockwise',
	lock: 'lock',
	roll: 'roll',
	add: 'add',
	remove: 'remove',
	join: 'deck',
	say: 'messages',
	look: 'show',
	count: 'asksNumber',
	buttons: 'edit',
	wait: 'timer',
	web: 'website'
};

/** What is most worth saying of a function, first. */
const MAIN: readonly StepKind[] = [
	...(['deal', 'shuffle', 'take', 'roll', 'move', 'add', 'remove', 'join', 'turn', 'put'] as const),
	...(['say', 'count', 'web', 'lock', 'buttons', 'wait', 'look'] as const)
];
/** What a function does, in a few words: "Deals, shuffles, moves". */
export function partWords({ kinds }: ScriptPart): string {
	const words = MAIN.filter((kind) => kinds.includes(kind))
		.slice(0, 4)
		.map((kind) => t(`table-import.scripts.short.${kind}`))
		.join(', ');
	return words.charAt(0).toUpperCase() + words.slice(1);
}
