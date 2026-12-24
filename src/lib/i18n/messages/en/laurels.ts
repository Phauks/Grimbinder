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
	'laurels.problem.bad-wreath': "This laurel's wreath has a setting this app can't draw.",
	'laurels.problem.outside': "This laurel's wreath reaches past the token or into the face."
} as const;
