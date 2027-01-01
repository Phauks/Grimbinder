/**
 * Laurels (src/lib/features/laurels): Workshop laurels in the Library and on their pages
 * (Trevor, 2026-12-18: "Laurels should be moved to workshop").
 */
export const laurels = {
	'laurels.author': 'Author',
	'laurels.preview': 'Preview',
	'laurels.delete': 'Delete {name}',
	'laurels.deleteConfirm': 'Delete {name}?',
	'laurels.problem.not-laurel': "This file isn't a laurel.",
	'laurels.problem.other-format': 'This laurel was made for another version of the app.',
	'laurels.problem.no-id': 'This laurel has no ID.',
	'laurels.problem.no-name': 'Give the laurel a name.',
	'laurels.problem.too-long': "The laurel's name, author or description is too long.",
	'laurels.problem.bad-wreath': "This laurel's wreath has a setting we can't draw.",
	'laurels.problem.outside': "This laurel's wreath reaches past the token or into the face.",
	'laurels.problem.no-layers': 'This laurel has no layers.',
	'laurels.problem.bad-layer': "This laurel has a layer we can't draw.",
	'laurels.problem.bad-shape': "This laurel has a drawn shape we can't read.",
	'laurels.problem.too-much': 'This laurel is too detailed. Use fewer pieces or simpler shapes.',
	'motions.problem.not-motion': "This file isn't a laurel motion.",
	'motions.problem.other-format': 'This motion was made for another version of the app.',
	'motions.problem.no-id': 'This motion has no ID.',
	'motions.problem.no-name': 'Give the motion a name.',
	'motions.problem.too-long': "The motion's name, author or description is too long.",
	'motions.problem.bad-motion': "This motion has a setting that's missing or out of range."
} as const;
