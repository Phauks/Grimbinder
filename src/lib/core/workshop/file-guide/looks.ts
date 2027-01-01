/** The kinds that change how things look: art packs, backgrounds, laurels and themes. */
import { EXAMPLE_BOOK, EXAMPLE_COLORS } from '#lib/core/themes/example-colors.ts';
import { BOOK_LOOKS, DEFAULT_BOOK_LOOK, type ThemeBook } from '#lib/core/themes/book-looks.ts';
import { DEFAULT_STYLES, THEME_STYLES } from '#lib/core/themes/styles.ts';
import {
	ART_PACK_FORMAT,
	ART_PACK_KIND,
	MAX_ART_ABOUT,
	MAX_ART_AUTHOR,
	MAX_ART_CHARACTERS,
	MAX_ART_NAME,
	type ArtPack,
	type CharacterArt
} from '#lib/core/art/art-pack.ts';
import {
	MAX_BACKGROUND_NAME,
	type BackgroundFile,
	type BackgroundScene
} from '#lib/core/backgrounds/background-file.ts';
import { EXAMPLE_BACKGROUND } from '#lib/core/backgrounds/example.ts';
import {
	LAYER_KINDS,
	LAYER_TIMES,
	LAYERS,
	MAX_LAYER_NAME,
	MAX_LAYERS,
	MAX_PARTICLES,
	MOST_OF,
	type Layer
} from '#lib/core/backgrounds/layers.ts';
import { MAX_SHADER_CHARS, SHADER_CALLS } from '#lib/core/backgrounds/shader-check.ts';
import {
	MAX_SETTING_LABEL,
	MAX_SHADER_SETTINGS,
	type ShaderSource
} from '#lib/core/backgrounds/shader-layer.ts';
import { LEAST_BETWEEN_STRIKES } from '#lib/core/backgrounds/sky.ts';
import type { BackgroundParam, RangeParam } from '#lib/core/backgrounds/params.ts';
import {
	LAUREL_FORMAT,
	LAUREL_KIND,
	WREATH_FORMAT,
	WREATH_LIMITS
} from '#lib/core/frames/laurel-file.ts';
import {
	LAUREL_LAYER_KINDS,
	LAUREL_LAYERS,
	MAX_LAUREL_CODE,
	MAX_LAUREL_LAYER_NAME,
	MAX_LAUREL_LAYERS,
	MAX_LAUREL_SHAPES,
	MAX_LAUREL_WORK,
	type LaurelLayer
} from '#lib/core/frames/laurel-layers.ts';
import { PIECES } from '#lib/core/frames/pieces.ts';
import {
	WREATH_LEAVES,
	WREATH_PATTERNS,
	type Wreath,
	type WreathFruit
} from '#lib/core/frames/laurel.ts';
import { MAX_FRAME_ABOUT, MAX_FRAME_NAME, type FileHead } from '#lib/core/frames/file-head.ts';
import { MOTION_FORMAT, MOTION_KIND, type MotionFile } from '#lib/core/frames/motion-file.ts';
import {
	MOTION_LIMITS,
	MOTION_MOVES,
	type Motion,
	type MotionMove
} from '#lib/core/frames/motion.ts';
import {
	MAX_THEME_ABOUT,
	MAX_THEME_AUTHOR,
	MAX_THEME_NAME,
	THEME_FORMAT,
	THEME_KIND,
	type ThemeFile
} from '#lib/core/themes/theme-file.ts';
import type { ThemeColors } from '#lib/core/themes/theme-colors.ts';
import {
	aboutRow,
	authorRow,
	DOT,
	formatRow,
	ID_ROW,
	kindRow,
	many,
	nameRow,
	one,
	PICTURE_LIMIT,
	rows,
	type FileGuide,
	type GuideField
} from './guide.ts';

export const ART_PACK_GUIDE: FileGuide = {
	about: 'Pictures for characters, in place of the app’s own.',
	notes: [
		'A pack names characters by id and belongs to no game or script. A character it leaves out keeps its usual picture.',
		'In the Workshop a pack holds its own pictures. One that links to them is refused, so what people download is what you published.'
	],
	limits: [{ name: 'Characters', value: `1 to ${MAX_ART_CHARACTERS}` }, PICTURE_LIMIT],
	objects: [
		one(
			'',
			'The pack itself.',
			rows<ArtPack>({
				kind: kindRow(ART_PACK_KIND),
				format: formatRow(ART_PACK_FORMAT),
				id: ID_ROW,
				name: nameRow(MAX_ART_NAME),
				author: authorRow(MAX_ART_AUTHOR),
				about: aboutRow(MAX_ART_ABOUT),
				pictures: {
					type: 'object by character id',
					about:
						'For each character, one picture for every alignment, or an object with the fields below.'
				}
			})
		),
		one(
			'pictures.<character id>',
			'A character’s pictures by alignment. At least one is set, each as data:image/…;base64,…',
			rows<CharacterArt>({
				default: {
					type: 'picture',
					optional: true,
					about: 'Shown for any alignment without one of its own.'
				},
				good: { type: 'picture', optional: true, about: 'Shown while the character is good.' },
				evil: { type: 'picture', optional: true, about: 'Shown while the character is evil.' }
			})
		)
	],
	example: {
		kind: ART_PACK_KIND,
		format: ART_PACK_FORMAT,
		id: 'inked',
		name: 'Inked',
		pictures: { seer: DOT, werewolf: { good: DOT, evil: DOT } }
	}
};

const paramRow = (p: BackgroundParam): GuideField => ({
	name: p.id,
	required: false,
	type:
		p.type === 'colour'
			? 'colour'
			: p.type === 'toggle'
				? 'true or false'
				: p.type === 'choice'
					? 'text'
					: `${p.min} to ${p.max}`,
	about: `${p.label}. Left out, ${String(p.value)}.`,
	...(p.type === 'choice' ? { values: Object.keys(p.options) } : {})
});
export const BACKGROUND_GUIDE: FileGuide = {
	about: 'What shows behind the board, drawn in layers from the bottom up.',
	notes: [
		'The app draws every layer from its settings, except a shader, which holds code of your own. A picture layer holds its picture in the file.',
		'A shader is GLSL: vec4 draw(vec2 p, float t) gives one dot’s colour from its place and the time. For loops need a fixed count, and while loops aren’t allowed.',
		`A shader can call ${[...SHADER_CALLS].join(', ')}.`,
		'However fast a shader changes, the app shows the change slowly enough that it can’t flash.',
		'A setting outside its limits is moved to the nearest one it allows, and one the layer doesn’t have is left out.',
		`Lightning strikes at least ${LEAST_BETWEEN_STRIKES} seconds apart, whatever the file asks for.`,
		'Colours are written as #rrggbb.'
	],
	limits: [
		{ name: 'A shader’s code', value: `${MAX_SHADER_CHARS} characters` },
		{ name: 'Settings of a shader', value: String(MAX_SHADER_SETTINGS) },
		{ name: 'Layers', value: String(MAX_LAYERS) },
		...LAYER_KINDS.map((kind) => ({
			name: `Layers of ${LAYERS[kind].label.toLowerCase()}`,
			value: String(MOST_OF[kind] ?? MAX_LAYERS)
		})),
		{ name: 'Particles in all', value: String(MAX_PARTICLES) }
	],
	objects: [
		one(
			'',
			'The background itself.',
			rows<BackgroundFile>({
				id: { type: 'text', about: 'Its own among your backgrounds.' },
				name: nameRow(MAX_BACKGROUND_NAME),
				scene: { type: 'object', about: 'What it draws: its layers.' }
			})
		),
		one(
			'scene',
			'What it draws.',
			rows<BackgroundScene>({
				kind: { type: 'text', about: 'Always layers.', values: ['layers'] },
				layers: { type: 'list', about: 'Each layer, from the bottom up.' }
			})
		),
		many(
			'scene.layers',
			'One layer, drawn over the ones before it.',
			rows<Pick<Layer, 'kind'> & Partial<Layer>>({
				kind: { type: 'text', about: 'What it draws.', values: [...LAYER_KINDS] },
				name: {
					type: 'text',
					optional: true,
					about: `What you call it, ${MAX_LAYER_NAME} characters at most.`
				},
				shows: {
					type: 'text',
					optional: true,
					about: 'Leave it out to show always, or say when. Setup counts as day.',
					values: [...LAYER_TIMES]
				},
				params: { type: 'object', optional: true, about: 'Its settings, below.' },
				picture: { type: 'picture', optional: true, about: 'A picture layer’s picture.' },
				shader: { type: 'object', optional: true, about: 'A shader layer’s code and settings.' }
			})
		),
		one(
			'scene.layers.shader',
			'Code of your own that draws the layer.',
			rows<Pick<ShaderSource, 'code'> & Partial<ShaderSource>>({
				code: { type: 'text', about: 'The shader, with a draw function in it.' },
				settings: {
					type: 'list',
					optional: true,
					about: 'What other people can change. The code uses each one by its id.'
				}
			})
		),
		many(
			'scene.layers.shader.settings',
			'One setting of a shader.',
			rows<
				{ id: string; label?: string; type: string; value?: unknown } & Partial<
					Pick<RangeParam, 'min' | 'max' | 'step' | 'unit'>
				>
			>({
				id: { type: 'text', about: 'Its name in the code: letters and numbers.' },
				label: {
					type: 'text',
					optional: true,
					about: `What people see, ${MAX_SETTING_LABEL} characters at most.`
				},
				type: {
					type: 'text',
					about: 'A colour is a vec3 in the code, a range a float and a toggle a bool.',
					values: ['colour', 'range', 'toggle']
				},
				value: { type: 'any', optional: true, about: 'What it starts as.' },
				min: { type: 'number', optional: true, about: 'With range: the lowest it goes.' },
				max: { type: 'number', optional: true, about: 'With range: the highest it goes.' },
				step: {
					type: 'number',
					optional: true,
					about: 'With range: how far apart its values are.'
				},
				unit: {
					type: 'text',
					optional: true,
					about: 'With range: how the number reads beside it.',
					values: ['times', 'percent', 'count', 'degrees']
				}
			})
		),
		...LAYER_KINDS.filter((kind) => kind !== 'shader').map((kind) =>
			one(
				`scene.layers.params (${kind})`,
				`The settings of a ${LAYERS[kind].label.toLowerCase()} layer.`,
				LAYERS[kind].params.map(paramRow)
			)
		)
	],
	example: EXAMPLE_BACKGROUND
};

const span = (key: keyof typeof WREATH_LIMITS) =>
	`${WREATH_LIMITS[key].min} to ${WREATH_LIMITS[key].max}`;

export const LAUREL_GUIDE: FileGuide = {
	about: 'A laurel round a player’s token, drawn by the app from layers and their settings.',
	notes: [
		'The token is 100 across and its face 70. A laurel is cut off past the token and over the face’s middle.',
		'Players pick the laurel’s colour themselves. A layer with own on keeps its colour, written as #rrggbb.',
		'A shape of your own is an SVG path: the text in d="…" of a <path>. The app scales it to fit, and paints it in the layer’s colour.',
		'Degrees go clockwise from the top. A setting outside its limits is moved to the nearest one it allows.',
		`A laurel can also be one wreath by itself: format ${WREATH_FORMAT}, with wreath in place of layers.`
	],
	limits: [
		{ name: 'Layers', value: String(MAX_LAUREL_LAYERS) },
		{ name: 'Shapes of your own', value: String(MAX_LAUREL_SHAPES) },
		{ name: 'Lines and curves, over every copy', value: String(MAX_LAUREL_WORK) },
		{ name: 'The laurel once packed small', value: `${MAX_LAUREL_CODE} characters` }
	],
	objects: [
		one(
			'',
			'The laurel itself.',
			rows<
				FileHead & {
					kind: string;
					format: number;
					layers: unknown;
					shapes?: unknown;
					wreath?: unknown;
				}
			>({
				kind: kindRow(LAUREL_KIND),
				format: formatRow(LAUREL_FORMAT),
				id: ID_ROW,
				name: nameRow(MAX_FRAME_NAME),
				author: authorRow(MAX_FRAME_NAME),
				about: aboutRow(MAX_FRAME_ABOUT),
				layers: { type: 'list', about: 'Each layer, from the bottom up.' },
				shapes: {
					type: 'object',
					optional: true,
					about:
						'Your own shapes: a short name for each, and its SVG path, such as { "my-kite": "M10 0L20 12L10 34L0 12Z" }.'
				},
				wreath: {
					type: 'object',
					optional: true,
					about: `With format ${WREATH_FORMAT}: how the one wreath is drawn.`
				}
			})
		),
		many(
			'layers',
			'One layer, drawn over the ones before it.',
			rows<Pick<LaurelLayer, 'kind'> & Partial<LaurelLayer>>({
				kind: { type: 'text', about: 'What it draws.', values: [...LAUREL_LAYER_KINDS] },
				name: {
					type: 'text',
					optional: true,
					about: `What you call it, ${MAX_LAUREL_LAYER_NAME} characters at most.`
				},
				shape: {
					type: 'text',
					optional: true,
					about: 'With ring or piece: one of these, or the name of a shape of your own.',
					values: Object.keys(PIECES)
				},
				params: { type: 'object', optional: true, about: 'Its settings, below.' }
			})
		),
		...LAUREL_LAYER_KINDS.map((kind) =>
			one(
				`layers.params (${kind})`,
				`The settings of a ${LAUREL_LAYERS[kind].label.toLowerCase()} layer.`,
				LAUREL_LAYERS[kind].params.map(paramRow)
			)
		),
		one(
			'wreath',
			`With format ${WREATH_FORMAT}: the leaves and their stem.`,
			rows<Wreath>({
				nodes: { type: span('nodes'), about: 'Groups of leaves round the wreath, a whole number.' },
				length: { type: span('length'), about: 'How long a leaf is.' },
				width: { type: span('width'), about: 'How wide a leaf is, as a share of its length.' },
				outerAngle: {
					type: span('outerAngle'),
					about: 'How far the outer leaves lean from the stem, in degrees.'
				},
				innerAngle: {
					type: span('innerAngle'),
					optional: true,
					about: 'The same for the inner leaves.'
				},
				innerScale: {
					type: span('innerScale'),
					optional: true,
					about: 'The inner leaves’ size beside the outer ones.'
				},
				pattern: {
					type: 'text',
					about:
						'How leaves sit on the stem: an outer and inner one together (pairs), inner ones halfway between (stagger), out then in (alternate), or outer ones only (single).',
					values: WREATH_PATTERNS
				},
				shape: { type: 'text', about: 'The leaf’s shape.', values: WREATH_LEAVES },
				stemRadius: {
					type: span('stemRadius'),
					optional: true,
					about: 'How far the stem is from the token’s centre.'
				},
				stemWidth: {
					type: span('stemWidth'),
					optional: true,
					about: 'How thick the stem is. No stem at 0.'
				},
				ink: { type: span('ink'), optional: true, about: 'How thick the line round each leaf is.' },
				wave: { type: span('wave'), optional: true, about: 'How far the stem waves in and out.' },
				jitter: {
					type: span('jitter'),
					optional: true,
					about: 'How uneven the leaves are, in degrees.'
				},
				thorns: { type: 'true or false', optional: true, about: 'Whether the stem has thorns.' },
				fruit: { type: 'object', optional: true, about: 'Berries along the stem.' }
			})
		),
		one(
			'wreath.fruit',
			'The berries.',
			rows<WreathFruit>({
				every: { type: '1 to 10', about: 'One berry every this many groups of leaves.' },
				radius: { type: '0.5 to 3', about: 'How big a berry is.' },
				out: { type: '0 to 6', about: 'How far it sits from the stem.' },
				paint: {
					type: 'text',
					about: 'The colour it is painted in: the wreath’s own, or its dark.',
					values: ['base', 'dark']
				}
			})
		)
	],
	example: {
		kind: LAUREL_KIND,
		format: LAUREL_FORMAT,
		id: 'crowned',
		name: 'Crowned',
		layers: [
			{ kind: 'band', name: 'Gold band', params: { width: 5 } },
			{
				kind: 'ring',
				shape: 'gem',
				params: { count: 11, radius: 39, size: 8, own: true, colour: EXAMPLE_COLORS.traveller }
			},
			{ kind: 'piece', shape: 'crown', params: { radius: 41.5, size: 19 } }
		]
	}
};

/** What each move takes, as the guide lists it: "pulse 1 to 10, breathe 1.5 to 20". */
const byMove = (of: 'seconds' | 'strength' | 'count') =>
	(Object.keys(MOTION_LIMITS) as MotionMove[])
		.flatMap((move) => {
			const range = MOTION_LIMITS[move][of];
			return range ? [`${move} ${range[0]} to ${range[1]}`] : [];
		})
		.join(', ');

export const LAUREL_MOTION_GUIDE: FileGuide = {
	about: 'How the laurel round a player’s token moves, drawn by the app from its settings.',
	notes: [
		'It works with any laurel, in any colour.',
		'The Animations setting still turns every motion off.',
		'The limits keep a motion from flashing, which can harm people with photosensitive epilepsy.'
	],
	limits: [],
	objects: [
		one(
			'',
			'The motion itself.',
			rows<MotionFile & { kind: string; format: number }>({
				kind: kindRow(MOTION_KIND),
				format: formatRow(MOTION_FORMAT),
				id: ID_ROW,
				name: nameRow(MAX_FRAME_NAME),
				author: authorRow(MAX_FRAME_NAME),
				about: aboutRow(MAX_FRAME_ABOUT),
				motion: { type: 'object', about: 'How it moves.' }
			})
		),
		one(
			'motion',
			'The move and its settings.',
			rows<Motion>({
				move: {
					type: 'text',
					about:
						'Light crossing the laurel (sweep) or going round it (orbit), or the laurel turning (turn), swelling (pulse), dimming (breathe), sparkling (twinkle), growing in (regrow) or glowing like a candle (flicker).',
					values: MOTION_MOVES
				},
				seconds: {
					type: 'number',
					about: `How long one time through takes: ${byMove('seconds')}.`
				},
				reverse: {
					type: 'true or false',
					optional: true,
					about: 'Whether a sweep, orbit or turn goes the other way.'
				},
				strength: {
					type: 'number',
					optional: true,
					about: `How far it swells or dims, needed by these moves: ${byMove('strength')}.`
				},
				count: {
					type: 'number',
					optional: true,
					about: `How many sparkles there are, a whole number, needed by ${byMove('count')}.`
				},
				glow: { type: '0 to 1', optional: true, about: 'A soft light round the laurel.' }
			})
		)
	],
	example: {
		kind: MOTION_KIND,
		format: MOTION_FORMAT,
		id: 'slow-turn',
		name: 'Slow turn',
		motion: { move: 'turn', seconds: 60, reverse: true, glow: 0.4 }
	}
};

const color = (about: string) => ({ type: 'colour', about });
const bookColor = (about: string) => ({ ...color(about), optional: true as const });

export const THEME_GUIDE: FileGuide = {
	about: 'The whole app’s colours, with one of its fonts, icon weights and button styles.',
	notes: [
		'Every colour is written as #rrggbb, and every one is named.',
		'Text must be readable: a theme with words under 4.5:1 contrast on what they sit on is refused, and the check names the two colours.',
		'Team colours are the app’s own in every theme.'
	],
	limits: [{ name: 'Contrast', value: '4.5:1 or more' }],
	objects: [
		one(
			'',
			'The theme itself.',
			rows<ThemeFile>({
				kind: kindRow(THEME_KIND),
				format: formatRow(THEME_FORMAT),
				id: ID_ROW,
				name: nameRow(MAX_THEME_NAME),
				author: authorRow(MAX_THEME_AUTHOR),
				about: aboutRow(MAX_THEME_ABOUT),
				colors: { type: 'object of colours', about: 'Every colour below.' },
				font: {
					type: 'font id',
					optional: true,
					about: 'One of the app’s fonts. Left out, or unknown, people keep their own.'
				},
				icons: {
					type: 'icon weight id',
					optional: true,
					about: 'One of the app’s icon weights. Left out, or unknown, people keep their own.'
				},
				buttons: {
					type: 'text',
					optional: true,
					about: `How buttons are drawn. Left out, ${DEFAULT_STYLES.buttons}.`,
					values: THEME_STYLES.buttons
				},
				tabs: {
					type: 'text',
					optional: true,
					about: `How tabs are drawn. Left out, ${DEFAULT_STYLES.tabs}.`,
					values: THEME_STYLES.tabs
				},
				headings: {
					type: 'text',
					optional: true,
					about: `How a section’s heading is drawn. Left out, ${DEFAULT_STYLES.headings}.`,
					values: THEME_STYLES.headings
				},
				book: {
					type: 'object',
					optional: true,
					about: 'The book beside a game, and the leather round it. Left out, the first look.'
				}
			})
		),
		one(
			'colors',
			'The colours, each named for what it colours.',
			rows<ThemeColors>({
				background: color('Behind everything.'),
				glow: color('The light in the background.'),
				panel: color('Cards, dialogs and the menu.'),
				selected: color('The chosen row or tab.'),
				text: color('Words.'),
				mutedText: color('Quieter words, such as a date.'),
				heading: color('Headings and names.'),
				main: color('The main button and what is switched on.'),
				onMain: color('Words on the main colour.'),
				focus: color('The ring round what the keyboard is on.'),
				button: color('Every other button.'),
				onButton: color('Words on a button.'),
				traveller: color('The band of players who join late.'),
				onTraveller: color('Words on that band.'),
				tokenRim: color('The edge of a token.'),
				flower: color('The setup flower on a token.'),
				flowerCentre: color('The flower’s centre.'),
				sheet: color('A script sheet’s paper.'),
				onSheet: color('Words on the sheet.'),
				onSheetMuted: color('Quieter words on the sheet.')
			})
		),
		one(
			'book',
			'The book’s look, and its colours. One left out is the look’s.',
			rows<ThemeBook>({
				look: {
					type: 'text',
					optional: true,
					about: `The look to start from. Left out, or unknown, ${DEFAULT_BOOK_LOOK}.`,
					values: BOOK_LOOKS
				},
				cover: bookColor('The leather, and the frame round the game.'),
				line: bookColor('The line pressed into the leather.'),
				page: bookColor('The paper.'),
				ink: bookColor('Words on the page.'),
				heading: bookColor('Headings on the page.'),
				ribbon1: bookColor('The first tabs.'),
				ribbon2: bookColor('The second tabs.'),
				ribbon3: bookColor('The third tabs.')
			})
		)
	],
	example: {
		kind: THEME_KIND,
		format: THEME_FORMAT,
		id: 'harbour',
		name: 'Harbour',
		colors: EXAMPLE_COLORS,
		font: 'andika',
		buttons: 'pill',
		book: EXAMPLE_BOOK
	}
};
