/** How the app Worker reaches the forum (forum.ts) in the shared data Worker. */
import { remote, type DataBinding } from '../shared-data.ts';
import type { Forum } from './forum.ts';

/** What the app Worker calls: the object's own methods, as plain data over the binding. */
export type ForumApi = Pick<
	Forum,
	| 'list'
	| 'thread'
	| 'accept'
	| 'start'
	| 'reply'
	| 'editPost'
	| 'editReply'
	| 'remove'
	| 'settle'
	| 'pin'
	| 'close'
	| 'mark'
	| 'requestWords'
	| 'accountOf'
	| 'reported'
	| 'flag'
	| 'keep'
	| 'waiting'
	| 'written'
	| 'show'
	| 'forget'
	| 'dropBefore'
>;

/** The one forum; undefined where the shared data Worker isn't bound. */
export function forum(env: { DATA?: DataBinding }): ForumApi | undefined {
	return env.DATA ? remote<ForumApi>(env.DATA, 'forum', 'all') : undefined;
}
