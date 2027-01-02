import { PLAYING_CARD } from '#lib/core/open-table/piece-colours.ts';
import { describe, expect, it } from 'vitest';
import { BOOK_PARTS } from '#lib/core/themes/book-looks.ts';
import { DEFAULT_CORNER_LINES } from './corner-lines.ts';
import {
	ICON_SCALE,
	parseScale,
	TEXT_SCALE,
	DEFAULT_PREFERENCES,
	parsePreferences,
	resolveFonts,
	resolveLetteringFont,
	resolveTitleFont,
	resolveIcon,
	preferencesFor,
	withChange,
	withGameReset,
	type Preferences
} from './preferences.ts';
import { DEFAULT_ASSISTANCE } from './assistance.ts';
import { grimoire } from './themes/grimoire/theme.ts';

const prefs = (change: Partial<Preferences> = {}): Preferences => ({
	...DEFAULT_PREFERENCES,
	...change
});

describe('parsePreferences', () => {
	it('falls back to defaults for missing or invalid input', () => {
		expect(parsePreferences(null)).toEqual(DEFAULT_PREFERENCES);
		expect(parsePreferences('nonsense')).toEqual(DEFAULT_PREFERENCES);
		expect(
			parsePreferences({
				themeId: 'no-such-theme',
				displayFont: 'comic-sans',
				textScale: 'huge',
				iconScale: Number.NaN,
				textAlign: 'center',
				animations: 'sometimes',
				iconSet: 'ph-heavy',
				iconOverrides: { dead: 'ph:not-offered', nope: 'ph:skull' },
				tileFace: 'pictures'
			})
		).toEqual(DEFAULT_PREFERENCES);
	});

	it('keeps valid choices', () => {
		const valid = {
			themeId: 'grimoire',
			fonts: { heading: 'im-fell-english-sc', ability: 'lexend' },
			styles: { buttons: 'pill', headings: 'ruled' },
			bookLook: 'midnight',
			diceLook: 'marble',
			diceColour: PLAYING_CARD.card,
			diceNumbers: PLAYING_CARD.gold,
			dicePictures: true,
			diceSet: 'bone-and-gold',
			bookColors: { green: { cover: BOOK_PARTS.saddle.cover } },
			creatorFonts: false,
			textScale: 1.25,
			letterSpacing: 0.06,
			lineSpacing: 1.3,
			boldText: true,
			iconScale: 1.5,
			characterIconScale: 0.8,
			textAlign: 'justify',
			allowZoom: true,
			tapToSee: true,
			keepMessages: true,
			readAloud: true,
			readingSpeed: 1.5,
			animations: 'off',
			shaders: false,
			iconSet: 'ph-fill',
			iconOverrides: { dead: 'ph:cross' },
			tokenAppearance: {
				colours: {},
				tokenScale: 1.25,
				reminderScale: 0.75,
				nightBadges: false,
				badgeScale: 0.75,
				reminderLabelWidth: 2,
				reminderLabelWrap: true,
				inlineReminderScale: 1.5,
				inlineReminderIconScale: 1.25,
				inlineReminderBadgeScale: 0.75,
				inlineNameTextScale: 1.1,
				inlineNameIconScale: 0.9,
				inlineNameBadgeScale: 2,
				reminderHighlight: false,
				reminderHighlightLook: 'both',
				tokenIconScale: 0.9,
				reminderIconScale: 1.2
			},
			colors: {},
			assistance: { ...DEFAULT_ASSISTANCE, nightWalkthrough: false },
			cornerLines: { ...DEFAULT_CORNER_LINES, version: true },
			tileFace: 'letters',
			requireName: true,
			holdToReveal: true,
			slotMachine: true,
			tileOrderRandom: true,
			soundVolume: 0.35,
			timerMode: 'up',
			reminderRemoval: 'auto',
			countingReminders: 'auto',
			timerVibrate: false,
			ambienceOn: true,
			ambienceLevel: 0.3,
			nightAmbience: 'pack:wildheart-night-recordings-1:night-loons',
			dayAmbience: 'pack:wildheart-rain-and-thunder:weather-rain-wood',
			momentSounds: {
				...DEFAULT_PREFERENCES.momentSounds,
				dusk: 'none',
				dawn: 'chime',
				execution: 'pack:harbour:trap',
				timeUp: 'buzzer',
				townCall: 'none',
				gameEnd: 'pack:harbour:drum'
			},
			soundOutput: 'phones',
			speaker: 'abc123',
			deviceAmbience: false,
			skippedSoundTags: ['screams'],
			timerKeepAwake: false,
			timerPerPlayer: 45,
			timerMinutes: 5,
			timerShowTime: true,
			nominationsWithTown: true,
			standIn: false,
			savedReplies: ['Yes', 'Ask me tomorrow'],
			setupForPlayers: 'town',
			dayForPlayers: false,
			coverPin: true,
			streamerMode: true,
			updateOrder: 'after',
			openWhenReady: true,
			compareSideBySide: false,
			qrCentre: 'picture',
			qrPictureWhole: true,
			qrPictureZoom: 1.5,
			qrPictureCorners: 'circle',
			qrModules: 'dot',
			qrFinders: 'rounded',
			games: { werewolf: { tileFace: 'letters', assistance: { savantInfo: false } } }
		};
		expect(parsePreferences(valid)).toEqual(valid);
		// Players' phones always show a sun now (Trevor, 2026-10-29): an older build's choice goes.
		expect(parsePreferences({ ...valid, timerForPlayers: 'timer' })).toEqual(valid);
		// Shapes it doesn't know, and a zoom out of range, fall back (Trevor, 2026-10-23).
		expect(
			parsePreferences({
				qrModules: 'stars',
				qrFinders: 7,
				qrPictureZoom: 9,
				qrPictureCorners: 'x'
			})
		).toMatchObject({
			qrModules: 'square',
			qrFinders: 'square',
			qrPictureZoom: 2,
			qrPictureCorners: 'rounded'
		});
	});

	it('keeps any bag tile label, and reads an unknown one as numbers', () => {
		expect(parsePreferences({ tileFace: 'random' }).tileFace).toBe('random');
		expect(parsePreferences({ tileFace: 'shapes' }).tileFace).toBe('numbers');
		expect(parsePreferences({}).timerVibrate).toBe(true);
		expect(parsePreferences({ timerVibrate: false }).timerVibrate).toBe(false);
		expect(parsePreferences({}).timerKeepAwake).toBe(true);
		expect(parsePreferences({ timerKeepAwake: 'yes' }).timerKeepAwake).toBe(true);
		expect(parsePreferences({ timerKeepAwake: false }).timerKeepAwake).toBe(false);
		expect(parsePreferences({ timerMode: 'sideways' }).timerMode).toBe('down');
	});

	// Trevor, 2026-11-03: removing reminders that run out is a Storyteller setting, off by default.
	it('reads reminder removal, off when unknown', () => {
		expect(parsePreferences({}).reminderRemoval).toBe('off');
		expect(parsePreferences({ reminderRemoval: 'auto' }).reminderRemoval).toBe('auto');
		expect(parsePreferences({ reminderRemoval: 'sometimes' }).reminderRemoval).toBe('off');
		// Move counting reminders (plan M53): off unless set, like Remove reminders that run out.
		expect(parsePreferences({}).countingReminders).toBe('off');
		expect(parsePreferences({ countingReminders: 'ask' }).countingReminders).toBe('ask');
		expect(parsePreferences({ countingReminders: 'often' }).countingReminders).toBe('off');
	});

	// Plan U1: one volume for every sound, silent to full, saved by older builds as nothing.
	it('reads the sound volume inside its range, full when unknown', () => {
		expect(parsePreferences({}).soundVolume).toBe(1);
		expect(parsePreferences({ soundVolume: 0 }).soundVolume).toBe(0);
		expect(parsePreferences({ soundVolume: 0.42 }).soundVolume).toBe(0.4);
		expect(parsePreferences({ soundVolume: 3 }).soundVolume).toBe(1);
		expect(parsePreferences({ soundVolume: 'loud' }).soundVolume).toBe(1);
		// The game's moments play by themselves (Trevor, 2026-11-19): every one on by default,
		// Back to town on the clock tower and time up on the bell as before.
		const moments = parsePreferences({}).momentSounds;
		expect(moments.townCall).toBe('clocktower');
		expect(moments.timeUp).toBe('bell');
		expect(moments.execution).toBe('bell');
		expect(parsePreferences({ momentSounds: { townCall: 'gong' } }).momentSounds.townCall).toBe(
			'clocktower'
		);
	});

	// Plan U3: day and night sound is off until turned on, and older builds saved none.
	it('reads day and night sound, off by default', () => {
		const prefs = parsePreferences({});
		expect(prefs.ambienceOn).toBe(false);
		expect(prefs.ambienceLevel).toBe(0.6);
		expect(prefs.nightAmbience).toBe('none');
		expect(prefs.dayAmbience).toBe('none');
		const chosen = parsePreferences({
			ambienceOn: true,
			ambienceLevel: 9,
			nightAmbience: 'pack:wildheart-fires:fire-crackle',
			dayAmbience: 'day-forest'
		});
		expect(chosen.ambienceOn).toBe(true);
		expect(chosen.ambienceLevel).toBe(1);
		expect(chosen.nightAmbience).toBe('pack:wildheart-fires:fire-crackle');
		// A sound the app no longer has is none.
		expect(chosen.dayAmbience).toBe('none');
	});
});

describe('size sliders', () => {
	it('snap a saved size to the nearest 5% inside the range', () => {
		expect(parseScale(1.25, TEXT_SCALE)).toBe(1.25);
		// Sizes from the old S/M/L choices.
		expect(parseScale(0.875, TEXT_SCALE)).toBe(0.9);
		expect(parseScale(1.125, TEXT_SCALE)).toBe(1.15);
		expect(parseScale(1.333, ICON_SCALE)).toBe(1.35);
		expect(parseScale(7, TEXT_SCALE)).toBe(1.5);
		expect(parseScale(0.1, ICON_SCALE)).toBe(0.75);
		expect(parseScale('big', TEXT_SCALE)).toBe(1);
	});
});

describe('spacing and bolder text', () => {
	it('keeps to the sliders, up to the WCAG 1.4.12 values', () => {
		const read = (input: object) => {
			const { letterSpacing, lineSpacing, boldText } = parsePreferences(input);
			return { letterSpacing, lineSpacing, boldText };
		};
		expect(read({})).toEqual({ letterSpacing: 0, lineSpacing: 1, boldText: false });
		expect(read({ letterSpacing: 0.12, lineSpacing: 1.5, boldText: true })).toEqual({
			letterSpacing: 0.12,
			lineSpacing: 1.5,
			boldText: true
		});
		expect(read({ letterSpacing: 3, lineSpacing: 0.2, boldText: 'yes' })).toEqual({
			letterSpacing: 0.12,
			lineSpacing: 1,
			boldText: false
		});
	});
});

describe('font roles in saved preferences', () => {
	it('reads only the per-role fonts', () => {
		expect(
			parsePreferences({ fonts: { body: 'inter' }, displayFont: 'cinzel', textFont: 'lexend' })
				.fonts
		).toEqual({ body: 'inter' });
	});

	it('drops unknown roles, unknown fonts and display fonts in running-text roles', () => {
		expect(
			parsePreferences({
				fonts: { ability: 'cinzel', body: 'comic-sans', nope: 'inter', player: 'cinzel' }
			}).fonts
		).toEqual({ player: 'cinzel' });
	});

	it("keeps a pick of the theme's own font, so nothing else replaces it", () => {
		const { body } = grimoire.fonts;
		expect(parsePreferences({ fonts: { body } }).fonts).toEqual({ body });
	});

	it('survives a save and reload', () => {
		const saved = parsePreferences({ fonts: { body: 'lexend' } });
		expect(parsePreferences(JSON.parse(JSON.stringify(saved)))).toEqual(saved);
	});
});

describe('resolution order: user override, then theme, then catalogue', () => {
	it('uses theme fonts unless the user picked one', () => {
		expect(resolveFonts(prefs(), grimoire)).toEqual(grimoire.fonts);
		const fonts = resolveFonts(prefs({ fonts: { ability: 'lexend' } }), grimoire);
		expect(fonts.ability).toBe('lexend');
		expect(fonts.heading).toBe(grimoire.fonts.heading);
	});

	it("puts a creator's fonts between the user's pick and the theme, while the user lets them", () => {
		const made = { heading: 'creepster', ability: 'andika' } as const;
		const { fonts } = grimoire;
		expect(resolveFonts(prefs(), grimoire, made)).toEqual({ ...fonts, ...made });
		// Even the theme's own font, picked on purpose, wins over the creator's.
		const picked = prefs({ fonts: { heading: fonts.heading } });
		expect(resolveFonts(picked, grimoire, made).heading).toBe(fonts.heading);
		expect(resolveFonts(picked, grimoire, made).ability).toBe('andika');
		expect(resolveFonts(prefs({ creatorFonts: false }), grimoire, made)).toEqual(fonts);
	});

	it("letters a script's name in the saloon font until someone chose another", () => {
		const mark = (name: string, ...rest: Parameters<typeof resolveFonts>) =>
			resolveLetteringFont(name, ...rest);
		expect(mark('First Round', prefs(), grimoire)).toBe('rye');
		expect(mark('Café Müller’s “Œuvre”', prefs(), grimoire)).toBe('rye');
		// Letters the saloon font doesn't have.
		expect(mark('Łódź', prefs(), grimoire)).toBe(grimoire.fonts.heading);
		expect(mark('Первый раунд', prefs(), grimoire)).toBe(grimoire.fonts.heading);
		// The reader's pick, then the creator's, then a theme's own.
		const made = { heading: 'creepster' } as const;
		expect(mark('First Round', prefs({ fonts: { heading: 'andika' } }), grimoire, made)).toBe(
			'andika'
		);
		expect(mark('First Round', prefs(), grimoire, made)).toBe('creepster');
		expect(mark('First Round', prefs({ creatorFonts: false }), grimoire, made)).toBe('rye');
		const themed = { ...grimoire, fonts: { ...grimoire.fonts, heading: 'lexend' as const } };
		expect(mark('First Round', prefs(), themed)).toBe('lexend');
	});

	it('sets page and section titles in sign capitals until someone chose another font', () => {
		const made = { heading: 'creepster' } as const;
		expect(resolveTitleFont(prefs(), grimoire)).toBe('josefin-sans');
		expect(resolveTitleFont(prefs({ fonts: { heading: 'andika' } }), grimoire, made)).toBe(
			'andika'
		);
		expect(resolveTitleFont(prefs(), grimoire, made)).toBe('creepster');
		const themed = { ...grimoire, fonts: { ...grimoire.fonts, heading: 'lexend' as const } };
		expect(resolveTitleFont(prefs(), themed)).toBe('lexend');
	});

	it('applies the icon weight after the slot override', () => {
		expect(resolveIcon('dead', prefs(), grimoire)).toBe('ph:skull');
		expect(resolveIcon('dead', prefs({ iconSet: 'ph-fill' }), grimoire)).toBe('ph:skull-fill');
		expect(
			resolveIcon(
				'dead',
				prefs({ iconSet: 'ph-bold', iconOverrides: { dead: 'ph:cross' } }),
				grimoire
			)
		).toBe('ph:cross-bold');
		// Not mapped by the theme: the catalogue default.
		expect(resolveIcon('settings', prefs(), grimoire)).toBe('ph:gear');
	});
});

describe("each game's own settings", () => {
	it('keeps a change to one game for that game, and the rest for every game', () => {
		let prefs = parsePreferences({});
		prefs = withChange(prefs, 'werewolf', {
			assistance: { ...prefs.assistance, nightWalkthrough: false, explainTerms: false },
			tileFace: 'letters',
			soundVolume: 0.5
		});
		const werewolf = preferencesFor(prefs, 'werewolf');
		const botc = preferencesFor(prefs, 'botc');
		expect(werewolf.assistance.nightWalkthrough).toBe(false);
		expect(werewolf.tileFace).toBe('letters');
		expect(botc.assistance.nightWalkthrough).toBe(true);
		expect(botc.tileFace).toBe('numbers');
		// How this device shows things is the same for every game.
		expect(botc.assistance.explainTerms).toBe(false);
		expect(botc.soundVolume).toBe(0.5);
	});

	it('reads back what was saved, and puts one game back to the defaults', () => {
		const saved = withChange(parsePreferences({}), 'mafia', { requireName: true });
		const read = parsePreferences(JSON.parse(JSON.stringify(saved)));
		expect(preferencesFor(read, 'mafia').requireName).toBe(true);
		expect(preferencesFor(withGameReset(read, 'mafia'), 'mafia').requireName).toBe(false);
	});
});
