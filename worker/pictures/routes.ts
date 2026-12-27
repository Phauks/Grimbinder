/**
 * The picture check's routes (core/protocol/pictures/picture-check.ts): asked as someone chooses
 * a picture, and for an admin to decide about one that didn't pass.
 */
import {
	MAX_CHECKED_BYTES,
	isPictureRule,
	parseReportPicturePath,
	PICTURE_ASK_API,
	PICTURE_CHECK_API,
	PICTURE_DECISIONS,
	PICTURE_LINK_API,
	type PictureAnswer,
	type PictureDecision,
	type PictureLink,
	type PictureLinkAnswer,
	type PictureState,
	type PictureVerdict
} from '../../src/lib/core/protocol/pictures/picture-check.ts';
import { sha256Hex } from '../../src/lib/core/codes/hash.ts';
import { readCappedBytes, readCappedJson } from '../../src/lib/core/sync/request-body.ts';
import { isRoomImageType } from '../../src/lib/core/sync/room-images.ts';
import { userStub } from '../account/objects.ts';
import { getUser } from '../account/routes.ts';
import { isAdmin } from '../admins.ts';
import { clientAddress, noStore, text } from '../http.ts';
import { accountById } from '../report-about.ts';
import { reportBox } from '../report-box.ts';
import { fromApp, tellAdmins, type ReportsEnv } from '../reports.ts';
import {
	parseTablePicturePath,
	tablePictureType
} from '../../src/lib/core/tabletop-simulator/pictures.ts';
import { normaliseRoomCode } from '../../src/lib/core/sync/room-code.ts';
import { parseRoomTablePath } from '../../src/lib/core/sync/room-table.ts';
import { findTablePicture } from '../table-pictures.ts';
import { pictureState } from './state.ts';
import { tellOwner } from './tell-owner.ts';
import type { PictureAction } from '../../src/lib/core/protocol/admin/act-protocol.ts';

export interface PictureRoutesEnv extends ReportsEnv {
	/** Per-address limit on pictures checked (wrangler.jsonc). */
	PICTURE_CHECKS: RateLimit;
}

const answer = (state: PictureState): Response =>
	Response.json({ state } satisfies PictureAnswer, { headers: noStore });

/** Handles `/api/pictures/` and `/api/reports/<id>/picture`; undefined for other paths. */
export async function handlePictures(
	request: Request,
	env: PictureRoutesEnv,
	url: URL,
	later: (work: Promise<unknown>) => void
): Promise<Response | undefined> {
	const report = parseReportPicturePath(url.pathname);
	if (report !== undefined) return adminPicture(request, env, url, report);
	if (url.pathname === PICTURE_LINK_API) return pictureByLink(request, env, url);
	const asks = url.pathname === PICTURE_ASK_API;
	if (!asks && url.pathname !== PICTURE_CHECK_API) return undefined;
	if (request.method !== 'POST') return text('Method not allowed', 405);
	if (request.headers.get('Origin') !== url.origin) {
		return text('This request must come from the app', 403);
	}
	const limit = asks ? env.REPORT_CREATES : env.PICTURE_CHECKS;
	if (env.SHARE_LIMITS !== 'off' && !(await limit.limit({ key: clientAddress(request) })).success) {
		return text('Slow down', 429);
	}
	const type = request.headers.get('Content-Type');
	if (!isRoomImageType(type)) return text('Not a picture', 415);
	const bytes = await readCappedBytes(request, MAX_CHECKED_BYTES);
	if (!bytes) return text('Too large', 413);
	const hash = await sha256Hex(bytes);
	const state = await pictureState(env, bytes.buffer, hash);
	if (!asks || state !== 'held') return answer(state);

	const box = reportBox(env);
	const sender = await getUser(request, env);
	const about = sender && (await accountById(env, sender.userId));
	const now = Date.now();
	const id = await box.askAboutPicture(
		{ hash, type, bytes: bytes.buffer },
		{
			kind: 'picture',
			title: `${about?.name || 'Someone'} asked about a picture`,
			body: 'The automatic check stopped this picture. Only the person who added it can see it until you decide.'
		},
		now,
		sender?.userId,
		about
	);
	if (id === undefined) return text('Full', 503);
	later(tellAdmins(env, url, box, id, now));
	return answer('asked');
}

interface LinkedPicture {
	hash: string;
	type: string;
	bytes: ArrayBuffer;
	/** Who put it online, or runs the room it is in; none when they aren't signed in. */
	account?: string;
}

/**
 * The picture at a link: one of an exported table (worker/table-pictures.ts), or one on the open
 * table of a room (worker/room-table.ts).
 */
async function linkedPicture(
	env: PictureRoutesEnv,
	link: string
): Promise<LinkedPicture | undefined> {
	const text = link.trim();
	// As it stands in a table's file or a report, whichever address the site has.
	const path = URL.canParse(text) ? new URL(text).pathname : text;
	const exported = parseTablePicturePath(path);
	if (exported) {
		const found = await findTablePicture(env, exported);
		const type = found && tablePictureType(new Uint8Array(found.bytes));
		return type && { ...found, type, hash: exported.hash };
	}
	const { code: typed = '', hash } = parseRoomTablePath(path) ?? {};
	const code = normaliseRoomCode(typed);
	if (!code || !hash) return undefined;
	const found = await env.ROOMS.get(env.ROOMS.idFromName(code)).tablePicture(hash);
	return found && { ...found, hash };
}

/**
 * An admin opens a picture of a Tabletop Simulator table by the link someone reported: it is
 * hidden at once, and waits in a report about whoever put it online for the same decision as any
 * other. That account isn't the sender, so its Download my data never shows the report.
 */
async function pictureByLink(request: Request, env: PictureRoutesEnv, url: URL): Promise<Response> {
	const auth = await getUser(request, env);
	if (!auth || !(await isAdmin(env, url, auth))) return text('Not found', 404);
	if (request.method !== 'POST') return text('Method not allowed', 405);
	if (!fromApp(request, url)) return text('This request must come from the app', 403);
	const { link } = ((await readCappedJson(request, 1000)) ?? {}) as Partial<PictureLink>;
	const found = typeof link === 'string' ? await linkedPicture(env, link) : undefined;
	const box = reportBox(env);
	const reply = (report?: number) =>
		Response.json({ report } satisfies PictureLinkAnswer, { headers: noStore });
	if (!found || (await box.pictureState(found.hash)) === 'removed') return reply();
	const { hash, type, bytes, account } = found;
	const waiting = await box.askingReport(hash);
	if (waiting !== undefined) return reply(waiting);
	const id = await box.askAboutPicture(
		{ hash, type, bytes },
		{
			kind: 'picture',
			title: 'A Tabletop Simulator picture',
			body: 'An admin opened this picture by its link. Nobody else can see it until you decide.'
		},
		Date.now(),
		undefined,
		account ? await accountById(env, account) : undefined
	);
	if (id === undefined) return text('Full', 503);
	// Its report alone: the account must not read in its data that an admin is looking.
	await box.addLog({ at: Date.now(), admin: auth.userId, action: 'picture-opened', report: id });
	return reply(id);
}

const LOGGED = {
	allow: 'picture-allowed',
	remove: 'picture-removed',
	'child-abuse': 'picture-locked'
} as const satisfies Record<PictureVerdict, PictureAction>;

/** What a report asks an admin to look at, and the decision about it. Anyone else gets a 404. */
async function adminPicture(
	request: Request,
	env: PictureRoutesEnv,
	url: URL,
	report: number
): Promise<Response> {
	const auth = await getUser(request, env);
	if (!auth || !(await isAdmin(env, url, auth))) return text('Not found', 404);
	const box = reportBox(env);
	if (request.method === 'GET') {
		const found = await box.askedPicture(report);
		if (!found) return text('Not found', 404);
		return new Response(found.bytes, {
			headers: {
				...noStore,
				'Content-Type': found.type,
				'X-Content-Type-Options': 'nosniff',
				'Content-Security-Policy': "default-src 'none'"
			}
		});
	}
	if (request.method !== 'POST') return text('Method not allowed', 405);
	if (!fromApp(request, url)) return text('This request must come from the app', 403);
	const body = (await readCappedJson(request, 100)) as Partial<PictureDecision> | undefined;
	const decision = PICTURE_DECISIONS.find((each) => each === body?.decision);
	if (!decision) return text('Bad decision', 400);
	if (decision === 'remove' && !isPictureRule(body?.rule)) return text('Bad rule', 400);
	// The owner of one reported as child abuse must not learn that, so they read what most removals
	// say, whatever was sent.
	const rule = { allow: undefined, remove: body?.rule, 'child-abuse': 'sexual' as const }[decision];
	const now = Date.now();
	const answering = await box.answering(report);
	const [account, sender] = [answering?.about?.account, answering?.sender];
	const user =
		account && decision === 'child-abuse' ? await userStub(env, account).profile() : undefined;
	const hash = await box.decidePicture(report, decision, now, {
		rule,
		...(account && { sender: { account, username: user?.username, email: user?.email } })
	});
	if (!hash) return text('Not found', 404);
	// The log's lines about an account are in its Download my data, and someone reported to the
	// authorities must not learn it from us: that line names the report alone.
	const named =
		decision === 'child-abuse' ? {} : { ...(account && { account }), ...(rule && { rule }) };
	await box.addLog({ at: now, admin: auth.userId, action: LOGGED[decision], report, ...named });
	if (account && decision !== 'allow') {
		// Its owner asked about any other; one opened by its link has no sender.
		await tellOwner(env, hash, { account, ...(!sender && { table: true }) }, 'removed');
	}
	return new Response(null, { status: 204, headers: noStore });
}
