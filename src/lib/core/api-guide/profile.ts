/** The calls that read and change the account's own Profile and settings (Trevor, 2026-12-26). */
import type { ProfileDoc, PutDocRequest } from '#lib/core/protocol/account/account-protocol.ts';
import type { ApiCall, CallFields } from './guide.ts';
import { BODY_NOTE, CLASH_NOTE, DOCS_API, docFields, saveFields } from './library.ts';

const AT = 1798243200000;

/** Each `profile` document, with its permission's name (`NAMED_DOCS`; the test compares them). */
export const PROFILE_IDS: CallFields = {
	title: 'What <id> can be',
	about: 'Each with the permission it needs. A key gets only the ones it may read.',
	fields: [
		{
			name: 'player',
			type: 'Profile: Details, pronouns and flags',
			required: false,
			about:
				'Tag-line, details, pronouns, flags, links, laurel, name colour, and how your sheets look and print.'
		},
		{
			name: 'achievements',
			type: 'Profile: Achievements',
			required: false,
			about: 'The achievements on your Profile.'
		},
		{
			name: 'revealed',
			type: 'Profile: Achievements',
			required: false,
			about: 'The hidden achievements you chose to see.'
		},
		{ name: 'language', type: 'Settings: Language', required: false, about: 'The app’s language.' },
		{
			name: 'sounds',
			type: 'Settings: Storyteller sounds',
			required: false,
			about: 'Whether the Storyteller’s sounds play.'
		},
		{
			name: 'favourites',
			type: 'Settings: Starred games',
			required: false,
			about: 'The games you starred.'
		}
	]
};

const ANSWER: CallFields = {
	title: 'The answer',
	fields: [{ name: 'docs', type: 'list', required: true, about: 'Each one the account has saved.' }]
};

const profile = (rev: number): ProfileDoc => ({
	id: 'achievements',
	kind: 'profile',
	rev,
	updatedAt: AT,
	deleted: false,
	body: { store: 'achievements', item: [] }
});
const settings = (rev: number): ProfileDoc => ({
	id: 'settings',
	kind: 'settings',
	rev,
	updatedAt: AT,
	deleted: false,
	body: { schemaVersion: 1, values: { preferences: { boldText: true } } }
});

export const PROFILE_READ_CALL: ApiCall = {
	id: 'read-profile',
	name: 'Read your Profile',
	method: 'GET',
	path: `${DOCS_API}/profile`,
	about: 'Your Profile, and the choices kept with it.',
	needs: 'profile:read',
	also: [
		{ scope: 'settings.language:read', adds: 'language' },
		{ scope: 'settings.sounds:read', adds: 'sounds' },
		{ scope: 'settings.games:read', adds: 'favourites' }
	],
	notes: [BODY_NOTE],
	fields: [PROFILE_IDS, ANSWER, docFields],
	example: { path: `${DOCS_API}/profile`, answer: { docs: [profile(1)] } }
};

export const PROFILE_WRITE_CALL: ApiCall = {
	id: 'save-profile',
	name: 'Change your Profile',
	method: 'PUT',
	path: `${DOCS_API}/profile/<id>`,
	about: 'Saves one part of your Profile, or a choice kept with it. Your devices follow.',
	needs: 'profile:write',
	also: [
		{ scope: 'settings.language:write', adds: 'language' },
		{ scope: 'settings.sounds:write', adds: 'sounds' },
		{ scope: 'settings.games:write', adds: 'favourites' }
	],
	notes: [
		'Flags, pronouns, and who sees your profile, rating and Pro mark stay as they are. Only you can change those, in the app.',
		CLASH_NOTE,
		BODY_NOTE
	],
	fields: [saveFields, PROFILE_IDS, { ...docFields, title: 'The answer' }],
	example: {
		path: `${DOCS_API}/profile/achievements`,
		body: { baseRev: 0, body: profile(1).body } satisfies PutDocRequest,
		answer: profile(1)
	}
};

export const SETTINGS_READ_CALL: ApiCall = {
	id: 'read-settings',
	name: 'Read your settings',
	method: 'GET',
	path: `${DOCS_API}/settings`,
	about: 'The settings your devices share. Sizes stay on each device.',
	needs: 'settings.app:read',
	notes: [BODY_NOTE],
	fields: [ANSWER, docFields],
	example: { path: `${DOCS_API}/settings`, answer: { docs: [settings(1)] } }
};

export const SETTINGS_WRITE_CALL: ApiCall = {
	id: 'save-settings',
	name: 'Change your settings',
	method: 'PUT',
	path: `${DOCS_API}/settings/settings`,
	about: 'Saves the settings your devices share.',
	needs: 'settings.app:write',
	notes: [
		'Send back everything you read, with your change. Anything left out goes back to its default.',
		CLASH_NOTE,
		BODY_NOTE
	],
	fields: [saveFields, { ...docFields, title: 'The answer' }],
	example: {
		path: `${DOCS_API}/settings/settings`,
		body: { baseRev: 0, body: settings(1).body } satisfies PutDocRequest,
		answer: settings(1)
	}
};
