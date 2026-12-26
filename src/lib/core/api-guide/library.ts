/** The calls that read and change the Library kept with an account. */
import { FILES_PATH, MAX_FILE_BYTES } from '#lib/core/protocol/account/account-files.ts';
import {
	MAX_DOC_BYTES,
	type ProfileDoc,
	type PutDocRequest
} from '#lib/core/protocol/account/account-protocol.ts';
import { rows } from '#lib/core/workshop/file-guide/guide.ts';
import type { ApiCall, CallFields } from './guide.ts';
import { versioned } from './version.ts';

const DOCS_API = versioned('/api/account/docs');
const FILE_API = versioned(FILES_PATH);

/** Each kind a key reaches, with its permission's name (`LIBRARY_PARTS`; the test compares them). */
const KINDS: CallFields = {
	title: 'Kinds',
	about: 'What <kind> can be, and the part of the Library a key needs for it.',
	fields: [
		{ name: 'script', type: 'Scripts', required: false, about: 'Scripts saved or built.' },
		{
			name: 'game-file',
			type: 'Games',
			required: false,
			about: 'Games made in the Game designer.'
		},
		{ name: 'collection', type: 'Collections', required: false, about: 'Character collections.' },
		{
			name: 'library-labels',
			type: 'Labels',
			required: false,
			about: 'The labels on Library items.'
		},
		{
			name: 'library-item',
			type: 'Other items',
			required: false,
			about: 'Everything else in the Library, such as game modes, special rules and themes.'
		},
		{
			name: 'media',
			type: 'Pictures',
			required: false,
			about: 'Pictures and sounds added to the Library. file names each one’s own file.'
		}
	]
};

const BODY =
	'What the app keeps for it. Its shape depends on the kind, so read one the app saved first and send the same shape back.';

/** Version 1 says how a document is read and saved, not what the app keeps inside it. */
const BODY_NOTE = 'What’s inside body belongs to the app and can change in any version of it.';

const docFields: CallFields = {
	title: 'Each saved thing',
	fields: rows<ProfileDoc>({
		id: { type: 'text', about: 'Its ID, which goes in the address to change it.' },
		kind: { type: 'text', about: 'The kind you asked for.' },
		rev: {
			type: 'number',
			about: 'Goes up with every change. Send it back as baseRev to change this copy.'
		},
		updatedAt: { type: 'time', about: 'When it last changed, in milliseconds since 1970.' },
		deleted: { type: 'true or false', about: 'Whether it was deleted. If so, it has no body.' },
		body: { type: 'anything', optional: true, about: BODY }
	})
};

const doc = (rev: number, updatedAt: number): ProfileDoc => ({
	id: 'friday-mix',
	kind: 'script',
	rev,
	updatedAt,
	deleted: false,
	body: {
		schemaVersion: 1,
		scriptId: 'friday-mix',
		name: 'Friday Mix',
		json: [{ id: '_meta', name: 'Friday Mix' }],
		source: { kind: 'built' },
		addedAt: 1798243200000,
		lastUsedAt: 1798243200000,
		revision: 1
	}
});

export const LIBRARY_READ_CALL: ApiCall = {
	id: 'read-library',
	name: 'Read the Library',
	method: 'GET',
	path: `${DOCS_API}/<kind>`,
	about: 'Everything of one kind that’s saved to the account.',
	needs: 'library:read',
	notes: [BODY_NOTE],
	fields: [
		KINDS,
		{
			title: 'The answer',
			fields: [
				{ name: 'docs', type: 'list', required: true, about: 'Everything saved of that kind.' }
			]
		},
		docFields
	],
	example: { path: `${DOCS_API}/script`, answer: { docs: [doc(1, 1798243200000)] } }
};

export const LIBRARY_WRITE_CALL: ApiCall = {
	id: 'save-to-library',
	name: 'Save or delete',
	method: 'PUT',
	path: `${DOCS_API}/<kind>/<id>`,
	about: 'Saves one thing to the account’s Library, or deletes it. The person’s devices follow.',
	needs: 'library:write',
	notes: [
		'<id> is up to 64 letters, numbers, hyphens and underscores. Choose a new one for something new.',
		'If a device or another script changed it first, you get 409 with the newest copy. Make your change to that one, then send it with its rev.',
		BODY_NOTE
	],
	fields: [
		{
			title: 'What to send',
			fields: rows<PutDocRequest>({
				baseRev: {
					type: 'number',
					about: 'The rev of the copy you changed, or 0 for something new.'
				},
				body: {
					type: 'anything',
					optional: true,
					about: `${BODY} Up to ${MAX_DOC_BYTES / 1_000_000} MB of JSON. Leave it out only to delete.`
				},
				deleted: { type: 'true', optional: true, about: 'Deletes it.' }
			})
		},
		KINDS,
		{ ...docFields, title: 'The answer' }
	],
	example: {
		path: `${DOCS_API}/script/friday-mix`,
		body: { baseRev: 0, body: doc(1, 0).body } satisfies PutDocRequest,
		answer: doc(1, 1798243200000)
	}
};

const HASH = '9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08';
const HASH_NOTE = '<hash> is the SHA-256 of the file’s bytes, as 64 lowercase letters and numbers.';

export const FILE_READ_CALL: ApiCall = {
	id: 'read-file',
	name: 'Read a file',
	method: 'GET',
	path: `${FILE_API}<hash>`,
	about: 'The file that a saved picture or sound names.',
	needs: 'library.pictures:read',
	notes: [
		`${HASH_NOTE} “Read the Library” gives it as file, inside the body of each media.`,
		'The answer is the file itself, not JSON.'
	],
	fields: [],
	example: { path: `${FILE_API}${HASH}` }
};

export const FILE_WRITE_CALL: ApiCall = {
	id: 'upload-file',
	name: 'Upload a file',
	method: 'PUT',
	path: `${FILE_API}<hash>`,
	about: 'Uploads the file for a picture or sound you’re about to save.',
	needs: 'library.pictures:write',
	notes: [
		`${HASH_NOTE} Send the file itself, up to ${MAX_FILE_BYTES / 1_000_000} MB.`,
		'Then save a media that names it with “Save or delete”. A file that nothing names is deleted after a day.'
	],
	fields: [
		{
			title: 'The answer',
			fields: [{ name: 'ok', type: 'true', required: true, about: 'It’s saved.' }]
		}
	],
	example: { path: `${FILE_API}${HASH}`, upload: 'picture.webp', answer: { ok: true } }
};
