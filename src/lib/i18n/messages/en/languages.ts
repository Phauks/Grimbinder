/**
 * A Workshop item in several languages (Trevor, 2026-12-23): the Languages page, where its words
 * are translated side by side, and what Publish and the item's page say of its languages.
 */
export const languages = {
	'languages.title': 'Languages',
	'languages.original': 'Written in',
	'languages.language': 'Translation',
	'languages.choose': 'Choose one',
	'languages.groupAdded': 'Started',
	'languages.groupMore': 'Add a language',
	'languages.show': 'Show',
	'languages.showAll': 'All of the text',
	'languages.showOpen': 'Not checked yet',
	'languages.checked': 'Checked',
	'languages.checkedOf': '{checked} of {total} checked',
	'languages.inLanguage': '{field} in {language}',
	'languages.changed': 'The original has changed since you translated it',
	'languages.helper.translate': "Translate what's missing",
	'languages.helper.by': 'Translated by the Helper',
	'languages.helper.note':
		"The Helper is an AI. It fills in the empty translations and never changes what you've written.",
	'languages.helper.takes': {
		one: 'The Helper is an AI, so check what it writes. This uses {count} of the {left} requests you have left this month.',
		other:
			'The Helper is an AI, so check what it writes. This uses {count} of the {left} requests you have left this month.'
	},
	'languages.helper.tooFew': {
		one: 'This needs {count} request to the Helper, and you have {left} of your {most} left this month.',
		other:
			'This needs {count} requests to the Helper, and you have {left} of your {most} left this month.'
	},
	'languages.helper.busy': 'The Helper is translating. You can carry on, or leave this page.',
	'languages.helper.pro':
		"The Helper can fill in the empty translations for you. It's part of Pro, and typing your own is free.",
	'languages.item': 'About the item',
	'languages.remove': 'Remove {language}',
	'languages.removeTitle': 'Remove {language}?',
	'languages.removeBody':
		"This deletes everything you've translated into {language}. This can't be undone.",
	'languages.gone': "This isn't in your Library any more.",
	'languages.listed': '{language} ({progress})',
	'languages.part.script': 'Script details',
	'languages.part.terms': 'Words for the pieces',
	'languages.part.types': 'Character types',
	'languages.part.teams': 'Teams',
	'languages.part.rounds': 'Rounds',
	'languages.part.nightOrder': 'Night order',
	'languages.part.vote': 'Words for the vote',
	'languages.part.places': 'Places',
	'languages.part.rulebook': 'Rulebook',
	'languages.part.scripts': 'Scripts',
	'languages.part.infoTokens': 'Info tokens',
	'languages.part.modesAndRules': 'Game modes and special rules',
	'languages.part.sounds': 'Sounds',
	'languages.part.achievements': 'Achievements',
	'languages.part.cards': 'Cards',
	'languages.part.other': 'Other words',
	'languages.field.name': 'Name',
	'languages.field.about': 'Description',
	'languages.field.description': 'Description',
	'languages.field.ability': 'Ability',
	'languages.field.firstNightReminder': 'First night',
	'languages.field.otherNightReminder': 'Other nights',
	'languages.field.reminders': 'Reminder',
	'languages.field.remindersGlobal': 'Reminder',
	'languages.field.flavor': 'Flavor text',
	'languages.field.bootlegger': 'Special rule',
	'languages.field.one': 'Name for one',
	'languages.field.many': 'Name for several',
	'languages.field.term': 'Term',
	'languages.field.text': 'Text',
	'languages.field.options': 'Answer',
	'languages.field.roles': 'Role',
	'languages.fieldNumber': '{field} {number}'
} as const;
