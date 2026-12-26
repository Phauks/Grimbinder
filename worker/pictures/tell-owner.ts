/**
 * Tells the owner of a picture others could already see that it is hidden from them now, and who
 * decided it: the check, which looks at pictures from before it the next time someone opens them,
 * or an admin, with the rule it broke. Once each; nothing is said of one its owner is deciding about, or that waits.
 */
import type { PictureState } from '../../src/lib/core/protocol/pictures/picture-check.ts';
import { userStub, type AccountEnv } from '../account/objects.ts';
import { reportBox, type ReportBoxEnv } from '../report-box.ts';

export interface PictureOwner {
	account: string;
	/** The name of the Workshop item it is on; else it is their profile picture. */
	item?: string;
	/** It is from a Tabletop Simulator table (worker/table-pictures.ts, worker/room-table.ts). */
	table?: true;
}

export async function tellOwner(
	env: AccountEnv & ReportBoxEnv,
	hash: string,
	{ account, item, table }: PictureOwner,
	state: PictureState
): Promise<void> {
	if (state !== 'held' && state !== 'removed') return;
	const at = Date.now();
	const box = reportBox(env);
	try {
		// Nobody asked them about it, so they must not learn from us that it was reported to the
		// authorities.
		if (table && (await box.isLocked(hash))) return;
		// Noted first, as several people may open the picture at once.
		if (!(await box.firstTold(hash, account, state, at))) return;
		const rule = state === 'removed' ? await box.brokenRule(hash) : undefined;
		const named = {
			...(item === undefined ? {} : { item }),
			...(table && { table }),
			...(rule && { rule })
		};
		try {
			await userStub(env, account).moderate({ tell: { at, picture: state, ...named } });
		} catch (error) {
			await box.untell(hash, account, state);
			throw error;
		}
	} catch (error) {
		console.error('Picture check: owner not told', String(error));
	}
}
