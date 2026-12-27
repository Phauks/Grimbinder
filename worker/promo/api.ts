/** How the app Worker reaches the codes admins hand out (book.ts) in the shared data Worker. */
import { remote, type DataBinding } from '../shared-data.ts';
import type { PromoBook } from './book.ts';

export type PromoBookApi = Pick<
	PromoBook,
	| 'list'
	| 'make'
	| 'change'
	| 'turn'
	| 'details'
	| 'handedOver'
	| 'look'
	| 'claim'
	| 'settle'
	| 'usedBy'
	| 'forget'
	| 'dropBefore'
>;

/** The one book of codes; undefined where the shared data Worker isn't bound. */
export function promoBook(env: { DATA?: DataBinding }): PromoBookApi | undefined {
	return env.DATA ? remote<PromoBookApi>(env.DATA, 'promos', 'all') : undefined;
}
