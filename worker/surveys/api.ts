/** How the app Worker reaches the admins' surveys (book.ts) in the shared data Worker. */
import { remote, type DataBinding } from '../shared-data.ts';
import type { SurveyBook } from './book.ts';

export type SurveyBookApi = Pick<
	SurveyBook,
	| 'live'
	| 'seen'
	| 'answer'
	| 'claim'
	| 'settle'
	| 'list'
	| 'details'
	| 'make'
	| 'change'
	| 'turn'
	| 'remove'
	| 'dropAnswer'
	| 'keptOf'
	| 'forget'
	| 'dropBefore'
>;

/** The one book of surveys; undefined where the shared data Worker isn't bound. */
export function surveyBook(env: { DATA?: DataBinding }): SurveyBookApi | undefined {
	return env.DATA ? remote<SurveyBookApi>(env.DATA, 'surveys', 'all') : undefined;
}
