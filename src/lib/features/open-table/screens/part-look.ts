/** How a part of a game's own screen is placed and dressed; `--p` is one of its pixels. */
import { roomTablePicturePath } from '#lib/core/sync/room-table.ts';
import type { ScreenLength, ScreenPart } from '#lib/core/open-table/screens.ts';

const pixels = (count: number) => `calc(${count} * var(--p))`;
const lengthOf = (length: ScreenLength | undefined) =>
	typeof length === 'number' ? pixels(length) : length;
const AT = { 0: 'start', 50: 'center', 100: 'end' } as const;

/** How much room it takes in the row, the column or the grid it is laid out in. */
function laidStyle(part: ScreenPart, { flow, hugX, hugY, cell }: ScreenPart): string[] {
	if (flow === 'grid') return [`width: ${lengthOf(cell?.[0])}`, `height: ${lengthOf(cell?.[1])}`];
	const [width, height] = [lengthOf(part.width), lengthOf(part.height)];
	const [along, across, hugs, loose] =
		flow === 'row' ? [width, height, hugX, hugY] : [height, width, hugY, hugX];
	const grow = part.grow ?? (hugs ? 0 : 1);
	return [
		`flex: ${grow} ${part.grow === 0 ? 0 : 1} ${along ?? (hugs ? 'auto' : '0')}`,
		...(loose && across ? [`${flow === 'row' ? 'height' : 'width'}: ${across}`] : [])
	];
}

/** `laid` is the row, the column or the grid it is in, which says where it is. */
export function placeStyle(part: ScreenPart, laid: ScreenPart | undefined): string {
	const { hold = [50, 50], dx = 0, dy = 0, turn, scale } = part;
	const [width, height] = [lengthOf(part.width), lengthOf(part.height)];
	return [
		...(laid
			? laidStyle(part, laid)
			: [
					`left: ${hold[0]}%`,
					`top: ${hold[1]}%`,
					`width: ${width ?? '100%'}`,
					`height: ${height ?? '100%'}`,
					`translate: calc(${dx} * var(--p) - ${hold[0]}%) calc(${dy} * var(--p) - ${hold[1]}%)`
				]),
		...(turn ? [`rotate: ${turn}deg`] : []),
		...(scale ? [`scale: ${scale}`] : [])
	].join('; ');
}

/** How what is in it is laid out; what doesn't fill its room is at the side its maker chose. */
function flowStyle({ flow, cell, columns, hugX, hugY, to = [0, 0] }: ScreenPart): string[] {
	if (!flow) return [];
	const [x, y] = [AT[to[0]], AT[to[1]]];
	if (flow === 'grid')
		return [
			'display: grid',
			`grid-template-columns: repeat(${columns ?? 'auto-fill'}, ${lengthOf(cell?.[0])})`,
			`grid-auto-rows: ${lengthOf(cell?.[1])}`,
			`place-content: ${y} ${x}`
		];
	const row = flow === 'row';
	return [
		'display: flex',
		`flex-direction: ${flow}`,
		`justify-content: ${row ? x : y}`,
		`align-items: ${(row ? hugY : hugX) ? (row ? y : x) : 'stretch'}`
	];
}

export function dressStyle(part: ScreenPart, room: string): string {
	const { ground, picture, whole, line, gap, pad } = part;
	return [
		...(ground ? [`background-color: ${ground}`] : []),
		...(picture
			? [
					`background-image: url("${roomTablePicturePath(room, picture)}")`,
					`background-size: ${whole ? 'contain' : '100% 100%'}`
				]
			: []),
		...(line ? [`box-shadow: 0 0 0 ${pixels(line.width)} ${line.colour}`] : []),
		...flowStyle(part),
		...(gap ? [`gap: ${pixels(gap)}`] : []),
		...(pad ? [`padding: ${pad.map(pixels).join(' ')}`] : [])
	].join('; ');
}

export function wordsStyle({ size = 14, ink, to = [50, 50], bold, italic }: ScreenPart): string {
	return [
		`--size: ${pixels(size)}`,
		`color: ${ink ?? 'inherit'}`,
		`justify-content: ${AT[to[0]]}`,
		`align-items: ${AT[to[1]]}`,
		`text-align: ${AT[to[0]]}`,
		...(bold ? ['font-weight: bold'] : []),
		...(italic ? ['font-style: italic'] : [])
	].join('; ');
}
