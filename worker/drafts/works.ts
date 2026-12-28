/**
 * Who may be where a Workshop item is edited together: in its draft, and in the call beside it
 * (voice-channel/place.ts). Both ask here, so the two never let in different people.
 */
import { editsTogether } from '../../src/lib/core/drafts/draft-protocol.ts';
import { workshop, type WorkshopEnv, type WorksOn } from '../workshop-api.ts';

/** What `account` works on it as; undefined for anyone else, those who only test it too. */
export const worksOn = async (
	env: WorkshopEnv,
	account: string,
	item: string
): Promise<WorksOn | undefined> => workshop(env)?.worksOn(account, item);

/** Whether a draft or a call of it can start: someone else works on it, on a kind edited together. */
export const startsTogether = ({ others, kind }: WorksOn): boolean => others && editsTogether(kind);
