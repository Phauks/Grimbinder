/**
 * A scheduled game's cover picture (plan M240), kept in the game's own object so it goes with
 * it. The poster adds it; nobody else sees it until the picture check passes it (GDPR thread,
 * 2027-01-01); an admin may take it out, and the poster is told.
 */
import { type ScheduleChange, type ScheduleView } from '../src/lib/core/schedule/schedule.ts';
import { MAX_PICTURE_BYTES, pictureBytes } from '../src/lib/core/workshop/workshop-pictures.ts';
import { sha256Hex } from '../src/lib/core/codes/hash.ts';
import { isSuspended, userStub } from './account/objects.ts';
import { getUser, readBody } from './account/routes.ts';
import { isAdmin } from './admins.ts';
import { noStore, text } from './http.ts';
import { passedState, pictureState } from './pictures/state.ts';
import { reportBox } from './report-box.ts';
import { fail, json } from './friends/routes.ts';
import type { GameRecord, ScheduledGame } from './schedule.ts';
import type { ScheduleEnv } from './schedule-routes.ts';

/** A picture as a `data:` address, and room for the words around it. */
const MAX_BODY = Math.ceil(MAX_PICTURE_BYTES / 3) * 4 + 200;

/**
 * What a page shows of the cover: to others only one the check didn't hold, and to its poster a
 * held one too, saying so. With the check down it shows without it, as other pictures do, and is
 * checked the next time.
 */
export async function coverShown(
	env: ScheduleEnv,
	game: ScheduledGame,
	record: GameRecord,
	viewer: string | undefined
): Promise<Pick<ScheduleView, 'cover' | 'coverHeld'>> {
	const { cover } = record;
	if (!cover || record.cancelled !== undefined) return {};
	if (cover.passed) return { cover: cover.hash };
	const file = await game.cover(cover.hash);
	if (!file) return {};
	const state = await passedState(env, file.bytes, cover.hash);
	if (state === 'fine') await game.passCover(cover.hash);
	if (state === 'fine' || state === null) return { cover: cover.hash };
	const theirs = viewer === record.poster && state !== 'removed';
	return theirs ? { cover: cover.hash, coverHeld: true } : {};
}

/** `GET` the picture. */
export async function coverFile(
	request: Request,
	env: ScheduleEnv,
	url: URL,
	game: ScheduledGame,
	hash: string
): Promise<Response> {
	const record = await game.get(Date.now());
	const file =
		record?.cover?.hash === hash && record.cancelled === undefined
			? await game.cover(hash)
			: undefined;
	if (!record || !file) return text('Not found', 404);
	const state = await passedState(env, file.bytes, hash);
	const open = state === 'fine' || state === null;
	if (!open) {
		const auth = state === 'removed' ? undefined : await getUser(request, env);
		if (!auth || (auth.userId !== record.poster && !(await isAdmin(env, url, auth)))) {
			return text('Not found', 404);
		}
	}
	return new Response(file.bytes, {
		headers: {
			'Content-Type': file.type,
			'X-Content-Type-Options': 'nosniff',
			'Content-Security-Policy': "default-src 'none'",
			// Its address names its bytes; a day, so one taken out is soon gone.
			'Cache-Control': state === 'fine' ? 'public, max-age=86400' : noStore['Cache-Control']
		}
	});
}

/** `POST {picture}`: a `data:` address to show, or null to take it out. */
export async function setCover(
	request: Request,
	env: ScheduleEnv,
	url: URL,
	id: string,
	game: ScheduledGame
): Promise<Response> {
	const auth = await getUser(request, env);
	if (!auth) return fail(401, 'Sign in first.');
	const answer = (change: ScheduleChange) => json(change);
	const sent = (await readBody(request, MAX_BODY))?.picture;
	const now = Date.now();
	if (sent === null) {
		if (await game.setCover(auth.userId, null, now)) return answer({ ok: true, id });
		if (!(await isAdmin(env, url, auth))) return answer({ ok: false, reason: 'not-found' });
		const taken = await game.takeCover(now);
		if (!taken) return answer({ ok: false, reason: 'not-found' });
		await reportBox(env).addLog({
			at: now,
			admin: auth.userId,
			action: 'game-picture-removed',
			// The id only: the log outlives the game, and its name may hold anything.
			account: taken.poster
		});
		await userStub(env, taken.poster).moderate({ tell: { at: now, picture: 'removed' } });
		return answer({ ok: true, id });
	}
	const picture = typeof sent === 'string' ? pictureBytes(sent) : undefined;
	if (!picture) return fail(400, 'Bad picture.');
	// A suspended account puts nothing new in front of other people.
	if (await isSuspended(env, auth.userId)) return fail(403, 'Your account is suspended.');
	const bytes = picture.bytes.buffer;
	const hash = await sha256Hex(picture.bytes);
	// Judged as it comes, so most pages never wait for the checker.
	await pictureState(env, bytes, hash);
	const kept = await game.setCover(auth.userId, { hash, type: picture.type, bytes }, now);
	return answer(kept ? { ok: true, id } : { ok: false, reason: 'not-found' });
}

/** The poster's cover as a `data:` address, for "Download my data". */
export async function coverData(game: ScheduledGame, record: GameRecord) {
	const file = record.cover && (await game.cover(record.cover.hash));
	if (!file) return undefined;
	const letters = Array.from(new Uint8Array(file.bytes), (byte) => String.fromCharCode(byte));
	return `data:${file.type};base64,${btoa(letters.join(''))}`;
}
