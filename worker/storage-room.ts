/**
 * The space an account has for its own pictures and sounds (account/objects/files.ts) and its
 * items in the Workshop (workshop-room.ts) together: one space, as big as its plan says
 * (core/payments/plans.ts `FILE_ROOM`; Trevor, 2026-12-22: "One shared space for both"). Each
 * side is told what the other leaves it. Recordings of games are not part of it.
 */
import { userStub, type AccountEnv } from './account/objects.ts';
import { fileRoom, type PaymentEnv } from './payments/providers.ts';
import { workshop } from './workshop-api.ts';
import type { TakesRoom } from './workshop-room.ts';

type RoomEnv = AccountEnv & PaymentEnv & Parameters<typeof workshop>[0];

/** The most bytes of its own pictures and sounds the account may keep. */
export async function roomForFiles(env: RoomEnv, url: URL, account: string): Promise<number> {
	const [room, items] = await Promise.all([
		fileRoom(env, url, userStub(env, account)),
		workshop(env)?.bytesOf(account) ?? 0
	]);
	return room - items;
}

/** The most bytes the items of whoever `change` takes space from may hold in the Workshop. */
export async function roomForItems(env: RoomEnv, url: URL, change: TakesRoom): Promise<number> {
	const account = await workshop(env)?.whoseRoom(change);
	// Nobody's: the change is refused for that, whatever this says.
	if (account === undefined) return 0;
	const user = userStub(env, account);
	const [room, files] = await Promise.all([fileRoom(env, url, user), user.fileBytes()]);
	return room - files;
}
