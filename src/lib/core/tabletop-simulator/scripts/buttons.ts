/** The buttons and boxes to write in that scripts put on things, and where on our table they are. */
import { MAX_BUTTON_WORDS, type ScriptButton } from '../../open-table/script-buttons.ts';
import { text } from '../save-json.ts';
import { UNIT } from '../to-table.ts';
import { color, num, place, words, type Table } from './values.ts';
import type { Thing } from './things.ts';
import type { World } from './world.ts';

/** One as the script gave it, with its defaults (https://api.tabletopsimulator.com/object/#createbutton). */
export interface ThingButton {
	kind: 'button' | 'input';
	given: Table;
}

/** Theirs are counted in these to one of the table's units. */
const FINE = 500;
const NONE = { x: 0, y: 0, z: 0 };
const ONE = { x: 1, y: 1, z: 1 };

/** What everyone at the table sees of them; one with no size is not to be seen. */
export function shownButtons(
	world: World,
	thing: Thing,
	buttons: readonly ThingButton[],
	/** What it is called to the people at the table (`ScriptRunner.#name`). */
	name: string
): ScriptButton[] {
	const piece = world.pieceOf(thing);
	if (thing.away || piece?.holder !== undefined) return [];
	return buttons.flatMap(({ kind, given }, at): ScriptButton[] => {
		const scale = place(given.scale, ONE);
		const [sx, sz] = [Math.abs(thing.scale.x) || 1, Math.abs(thing.scale.z) || 1];
		const width = (num(given.width, 100) / FINE) * scale.x * sx * UNIT;
		const height = (num(given.height, 100) / FINE) * scale.z * sz * UNIT;
		const label = text(words(given.label)).slice(0, MAX_BUTTON_WORDS);
		// One of no size with a label is how makers write on a table.
		const plain = width < 0.05 || height < 0.05;
		if (plain && !label) return [];
		const from = place(given.position, NONE);
		const offset = { x: from.x * sx * UNIT, y: from.z * sz * UNIT };
		const turned = place(given.rotation, NONE);
		const own = world.shownTurn(thing);
		const angle = (own * Math.PI) / 180;
		const by = {
			x: offset.x * Math.cos(angle) - offset.y * Math.sin(angle),
			y: offset.x * Math.sin(angle) + offset.y * Math.cos(angle)
		};
		const ground = color(given.color);
		const ink = color(given.font_color);
		const middle = piece ? NONE : world.onOurs(thing.at);
		const round = (value: number) => Math.round(value * 100) / 100;
		return [
			{
				id: `${name}:${kind}:${at}`,
				kind: kind === 'input' ? 'input' : plain ? 'label' : 'button',
				...(piece ? { on: piece.id } : {}),
				x: round(middle.x + by.x),
				y: round(middle.y + by.y),
				width: round(Math.min(Math.abs(width), 200)),
				height: round(Math.min(Math.abs(height), 200)),
				turn: Math.round((((own + turned.y) % 360) + 360) % 360),
				label,
				size: round(
					Math.min(Math.max((num(given.font_size, 100) / FINE) * scale.z * sz * UNIT, 0.5), 40)
				),
				...(ground ? { colour: ground.hex } : {}),
				...(ground && ground.alpha < 0.1 ? { clear: true as const } : {}),
				...(ink ? { ink: ink.hex } : {}),
				...(given.tooltip ? { tip: text(words(given.tooltip)).slice(0, MAX_BUTTON_WORDS) } : {}),
				...(kind === 'input' ? { value: words(given.value).slice(0, MAX_BUTTON_WORDS) } : {})
			}
		];
	});
}
