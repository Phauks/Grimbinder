/**
 * Themes people make and share (src/lib/features/themes): saved from their own colours in
 * Settings, in the Library and on the Workshop (Trevor, 2026-12-22).
 */
export const themes = {
	'themes.author': 'Author',
	'themes.preview': 'Preview',
	'themes.save': 'Save as a theme',
	'themes.yours': 'Your colors',
	'themes.saved': '{name} is in your Library',
	'themes.unreadable': 'Too close to read. Change one of each pair to save.',
	'themes.delete': 'Delete {name}',
	'themes.deleteConfirm': 'Delete {name}?',
	'themes.sampleHeading': 'Heading',
	'themes.sampleText': 'Text on a panel',
	'themes.sampleMuted': 'Muted text',
	'themes.sampleSelected': 'Selected',
	'themes.sampleMain': 'Main button',
	'themes.sampleButton': 'Button',
	'themes.sampleSheet': 'Text on a sheet',
	'themes.color.good-text': 'Good text',
	'themes.color.evil-text': 'Evil text',
	'themes.color.traveller-text': 'Traveller text',
	'themes.color.danger': 'Delete buttons',
	'themes.problem.not-theme': 'This file is not a theme.',
	'themes.problem.other-format': 'This theme was made for another version of the app.',
	'themes.problem.no-id': 'This theme has no id.',
	'themes.problem.no-name': 'Give the theme a name.',
	'themes.problem.too-long': "The theme's name, author or about is too long.",
	'themes.problem.bad-color': 'A color is missing or is not a six-digit hex color: {where}',
	'themes.problem.bad-choice': "The theme's font or icons are not a name the app can read.",
	'themes.problem.low-contrast': "Some of this theme's text can't be read."
} as const;
