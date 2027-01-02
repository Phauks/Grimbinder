import { DEFAULT_ASSISTANCE, type AssistKey } from '#lib/ui/assistance.ts';
import { preferences } from '#lib/ui/preferences.svelte.ts';
import { DEFAULT_PREFERENCES, type Preferences } from '#lib/ui/preferences.ts';
import { characterArt } from '#lib/features/art/art-packs.svelte.ts';

/** The given Storyteller switches back to their defaults, the others as they are. */
function assistanceWith(keys: readonly AssistKey[]): Preferences['assistance'] {
	const next = { ...preferences.current.assistance };
	for (const key of keys) next[key] = DEFAULT_ASSISTANCE[key];
	return next;
}

const pick = <K extends keyof Preferences>(...keys: K[]): Pick<Preferences, K> =>
	Object.fromEntries(keys.map((key) => [key, DEFAULT_PREFERENCES[key]])) as Pick<Preferences, K>;

/**
 * Each Settings section's reset (Trevor, 2026-10-18): only that section's own settings go
 * back to their defaults. Saved games, scripts, notes and backgrounds you added stay.
 */
export const resets = {
	theme: () =>
		preferences.update(
			pick(
				'themeId',
				'colors',
				'styles',
				'bookLook',
				'bookColors',
				'diceLook',
				'diceColour',
				'diceNumbers',
				'dicePictures',
				'diceSet',
				'animations',
				'shaders'
			)
		),
	text: () =>
		preferences.update({
			// Every font: Text's Font sets the tokens' too.
			...pick(
				'fonts',
				'creatorFonts',
				'textScale',
				'letterSpacing',
				'lineSpacing',
				'boldText',
				'textAlign',
				'allowZoom',
				'tapToSee',
				'keepMessages',
				'readAloud',
				'readingSpeed'
			),
			assistance: assistanceWith(['explainTerms'])
		}),
	icons: () => {
		preferences.update(pick('iconSet', 'iconOverrides', 'iconScale'));
		// Art packs added stay; the app's own icons show again.
		characterArt.choose('none');
	},
	streaming: () => preferences.update(pick('streamerMode')),
	// Each game's own tab resets that game alone (preferences.resetGame).
	hosting: () =>
		preferences.update(
			pick(
				'timerMode',
				'timerKeepAwake',
				'timerPerPlayer',
				'timerMinutes',
				'timerShowTime',
				'nominationsWithTown',
				'standIn',
				'coverPin',
				'qrCentre',
				'qrPictureWhole',
				'qrPictureZoom',
				'qrPictureCorners',
				'qrModules',
				'qrFinders'
			)
		)
} satisfies Record<string, () => void>;
