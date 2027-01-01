/**
 * What the API page says of one call (Trevor, 2026-12-26: "there should be a page for it here as
 * well"). As in the File guide, every field has a row or the type check fails (`rows`), and
 * `worker/api-guide.test.ts` sends each example to the server with only the permission it names.
 */
import type { GuideField } from '#lib/core/modes/guide-fields.ts';
import type { KeyScope } from '#lib/core/protocol/account/account-keys.ts';

/** Several fields under one heading. */
export interface CallFields {
	title: string;
	about?: string;
	fields: readonly GuideField[];
}

/** What a call needs: no key, any key that works, or a key with this permission. */
export type CallNeed = 'none' | 'key' | KeyScope;

export interface ApiCall {
	/** Its page: `/developer-api/<id>`. */
	id: string;
	name: string;
	method: 'GET' | 'POST' | 'PUT' | 'PATCH';
	/** Its versioned address after the site's, with `<…>` where something goes. */
	path: string;
	/** A second address that answers alike. */
	orAt?: string;
	about: string;
	needs: CallNeed;
	/** Permissions it can do without, each with what it adds. */
	also?: readonly { scope: KeyScope; adds: string }[];
	/** What the fields alone don't say, a paragraph each. */
	notes: readonly string[];
	/** What it is sent, then what it answers. */
	fields: readonly CallFields[];
	example: {
		/** `path` filled in. */
		path: string;
		body?: unknown;
		/** It is sent this file as it is, rather than JSON. */
		upload?: string;
		/** Left out when the answer is a file, or has nothing in it. */
		answer?: unknown;
	};
	/** A file it is sent has pages of its own in the File guide. */
	fileGuide?: true;
	/** It is sent a checksum: its page shows how to work one out (`publish-checksum.js`). */
	checksum?: true;
}

export interface ApiCallGroup {
	id:
		| 'open'
		| 'key'
		| 'scheduled'
		| 'events'
		| 'friends'
		| 'history'
		| 'profile'
		| 'library'
		| 'workshop'
		| 'issues'
		| 'admin';
	calls: readonly ApiCall[];
}
