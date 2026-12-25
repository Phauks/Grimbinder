import { handleAccount, type Env as AccountRoutesEnv } from './account/routes.ts';
import { handleAdminAct } from './admin-act.ts';
import { handleAdminAccounts } from './admin-accounts.ts';
import { handleAdminCopies } from './admin-copies.ts';
import { handleAdminKey, type AdminKeysEnv } from './admin-keys.ts';
import { handleAdminStatus } from './admin-status.ts';
import { handleCallDays, keepCallDays } from './call-days.ts';
import { handleCounts, type CountsEnv } from './counts.ts';
import { isFormerHost, retiringServiceWorkerResponse } from './former-domain.ts';
import { handleFriends, type FriendsEnv } from './friends/routes.ts';
import { handleProfiles } from './friends/scripts.ts';
import { bloodstarSource, handleBloodstarScript } from './bloodstar.ts';
import { foreignSocket, withAnswerHeaders } from './answer-headers.ts';
import { appPage } from './app-page.ts';
import { handleBotcScripts } from './botcscripts.ts';
import { collectionSource } from './collections.ts';
import { handleHomebrewScripts } from './homebrew-scripts.ts';
import { handleHomebrewWiki } from './homebrew-wiki.ts';
import type { RoomEnv } from './room-env.ts';
import { Room } from './room.ts';
import { handleScriptRating } from './script-ratings.ts';
import { handleForum } from './forum/routes.ts';
import { handleWorkshop } from './workshop-routes.ts';
import { handleDiscord } from './discord/routes.ts';
import { handleSchedule } from './schedule-routes.ts';
import { handleRoom } from './room-routes.ts';
import { handleTranscribe } from './transcribe/routes.ts';
import { handleRecordings } from './record/routes.ts';
import type { RecordEnv } from './room-record.ts';
import { RoomTranscriber } from './transcribe/room-transcriber.ts';
import { noStore } from './http.ts';
import { closedAnswer, tellMaintenance } from './maintenance.ts';
import { currentMaintenance } from './room-maintenance.ts';
import { handlePayments, type PaymentRoutesEnv } from './payments/routes.ts';
import { handleNarratorVoice, type VoiceRoutesEnv } from './voice/routes.ts';
import { handlePushKey, PushKeyStore } from './push.ts';
import { handleLiveGames, LiveGameIndex, type LiveGamesEnv } from './live-games.ts';
import { handleGameAlerts } from './game-alerts.ts';
import { handlePublicGames } from './public-games.ts';
import { logRefusal } from './security-log.ts';
import { handleReports, ReportBox, type ReportsEnv } from './reports.ts';
import { handleHelper, type HelperEnv } from './helper/routes.ts';
import { handleRecap, SharedRecap, type RecapEnv } from './recap.ts';
import { handleShare, SharedScript, type ShareEnv } from './share.ts';
import {
	mirrorStatus,
	refreshAll,
	ScriptMirror,
	serveMirrored,
	type MirrorEnv,
	type MirroredSource
} from './mirror.ts';
import { endOldData } from './time-limits.ts';
import { handleMessages, type MessagesRoutesEnv } from './messages/routes.ts';
import { handleRulings } from './rulings/routes.ts';
import { isWorldCupYear, worldCupSource } from './world-cups.ts';
import { COLLECTIONS } from '../src/lib/features/scripts/collection-api.ts';

export {
	LiveGameIndex,
	PushKeyStore,
	ReportBox,
	Room,
	RoomTranscriber,
	ScriptMirror,
	SharedRecap,
	SharedScript
};
export { AccountLine } from './messages/line.ts';
export { DiscordGroup } from './discord/group-posts.ts';
export { DiscordServerGroups } from './discord/server-groups.ts';
export { ScheduleRinger } from './schedule-ringer.ts';
export { AccountEmail, AccountName, AccountUser } from './account/objects.ts';
export { FriendBook } from './friends/book.ts';
export { FriendGroup } from './friends/group.ts';

export interface Env
	extends
		ShareEnv,
		RecapEnv,
		AccountRoutesEnv,
		FriendsEnv,
		RoomEnv,
		LiveGamesEnv,
		ReportsEnv,
		CountsEnv,
		AdminKeysEnv,
		MirrorEnv,
		PaymentRoutesEnv,
		HelperEnv,
		RecordEnv,
		MessagesRoutesEnv,
		VoiceRoutesEnv {
	ASSETS: Fetcher;
	/** The last few builds' app files (kept-build-files.ts); previews have none. */
	BUILD_FILES?: R2Bucket;
	/** What a caller may have Workshop connectors ask their sites (`workshop-connector.ts`). */
	CONNECTOR_ASKS: RateLimit;
	/** "off" only in the local e2e server, like SHARE_LIMITS: no route here asks another site. */
	OTHER_SITES?: string;
}

/** The routes that answer from another site (or our copy of one), for OTHER_SITES. */
const OTHER_SITE_ROUTES =
	/^\/api\/(botcscripts|homebrew-wiki|homebrew-scripts|bloodstar|collections|world-cups)(\/|$)/;

/** The sources we keep our own copy of (`mirror.ts`), refreshed nightly. */
const MIRRORED_SOURCES: readonly MirroredSource[] = [
	...COLLECTIONS.map(collectionSource),
	worldCupSource('2023'),
	worldCupSource('2025'),
	bloodstarSource
];

/** The answer to a request, whichever part of the app it is for. */
async function route(
	request: Request,
	env: Env,
	ctx: ExecutionContext,
	url: URL
): Promise<Response> {
	// Listed in run_worker_first so a former address can retire its service worker.
	if (url.pathname === '/service-worker.js') {
		return isFormerHost(url.hostname) ? retiringServiceWorkerResponse() : env.ASSETS.fetch(request);
	}
	if (url.pathname === '/api/health') {
		return Response.json({ ok: true }, { headers: noStore });
	}
	const room = await handleRoom(request, env, url);
	if (room) return room;
	const transcribe = await handleTranscribe(request, env, url);
	if (transcribe) return transcribe;
	const narratorVoice = await handleNarratorVoice(request, env, url);
	if (narratorVoice) return narratorVoice;
	const recordings = await handleRecordings(request, env, url);
	if (recordings) return recordings;
	// Before the admins' own routes: a request with a key reaches only what this lists.
	const adminKey = await handleAdminKey(request, env, url);
	if (adminKey) return adminKey;
	const liveGames = await handleLiveGames(request, env, url);
	if (liveGames) return liveGames;
	const gameAlerts = await handleGameAlerts(request, env, url);
	if (gameAlerts) return gameAlerts;
	const publicGames = await handlePublicGames(request, env, url);
	if (publicGames) return publicGames;
	const adminAccounts = await handleAdminAccounts(request, env, url);
	if (adminAccounts) return adminAccounts;
	const adminCopies = await handleAdminCopies(request, env, url);
	if (adminCopies) return adminCopies;
	const adminAct = await handleAdminAct(request, env, url);
	if (adminAct) return adminAct;
	const adminStatus = await handleAdminStatus(request, env, url);
	if (adminStatus) return adminStatus;
	const callDays = await handleCallDays(request, env, url);
	if (callDays) return callDays;
	const counts = await handleCounts(request, env, url);
	if (counts) return counts;
	const pushKey = await handlePushKey(request, env, url);
	if (pushKey) return pushKey;
	// Tests fake these answers; the sites themselves refuse CI machines (BotC Scripts: 403).
	if (env.OTHER_SITES === 'off' && OTHER_SITE_ROUTES.test(url.pathname)) {
		return new Response('Other sites are off', { status: 503 });
	}
	if (url.pathname.startsWith('/api/botcscripts/')) {
		if (request.method !== 'GET') return new Response('Method not allowed', { status: 405 });
		return handleBotcScripts(url);
	}
	if (url.pathname.startsWith('/api/homebrew-wiki/')) {
		if (request.method !== 'GET') return new Response('Method not allowed', { status: 405 });
		return handleHomebrewWiki(url);
	}
	if (
		url.pathname === '/api/homebrew-scripts' ||
		url.pathname.startsWith('/api/homebrew-scripts/')
	) {
		if (request.method !== 'GET') return new Response('Method not allowed', { status: 405 });
		return handleHomebrewScripts(url);
	}
	if (url.pathname === '/api/bloodstar') {
		if (request.method !== 'GET') return new Response('Method not allowed', { status: 405 });
		return serveMirrored(env, ctx, bloodstarSource);
	}
	if (url.pathname.startsWith('/api/bloodstar/')) {
		if (request.method !== 'GET') return new Response('Method not allowed', { status: 405 });
		return handleBloodstarScript(url);
	}
	const collectionId = url.pathname.match(/^\/api\/collections\/([a-z0-9-]+)$/)?.[1];
	if (collectionId) {
		if (request.method !== 'GET') return new Response('Method not allowed', { status: 405 });
		const collection = COLLECTIONS.find((c) => c.id === collectionId);
		if (!collection) return new Response('Not found', { status: 404 });
		return serveMirrored(env, ctx, collectionSource(collection));
	}
	const year = url.pathname.match(/^\/api\/world-cups\/(\d{4})$/)?.[1];
	if (year && isWorldCupYear(year)) {
		if (request.method !== 'GET') return new Response('Method not allowed', { status: 405 });
		return serveMirrored(env, ctx, worldCupSource(year));
	}
	if (url.pathname === '/api/mirror') {
		if (request.method !== 'GET') return new Response('Method not allowed', { status: 405 });
		return mirrorStatus(env);
	}
	if (url.pathname === '/api/share' || url.pathname.startsWith('/api/share/')) {
		return handleShare(request, env);
	}
	if (url.pathname === '/api/recap' || url.pathname.startsWith('/api/recap/')) {
		return handleRecap(request, env);
	}
	const rating = await handleScriptRating(request, env, url);
	if (rating) return rating;
	const reports = await handleReports(request, env, url, (p) => ctx.waitUntil(p));
	if (reports) return reports;
	const shop = await handleWorkshop(request, env, url);
	if (shop) return shop;
	const forum = await handleForum(request, env, url);
	if (forum) return forum;
	const scheduled = await handleSchedule(request, env, url, (p) => ctx.waitUntil(p));
	if (scheduled) return scheduled;
	const discord = await handleDiscord(request, env, url);
	if (discord) return discord;
	const profile = await handleProfiles(request, env, url);
	if (profile) return profile;
	const friends = await handleFriends(request, env, url);
	if (friends) return friends;
	const messages = await handleMessages(request, env, url, (p) => ctx.waitUntil(p));
	if (messages) return messages;
	const rulings = await handleRulings(request, env, url, (p) => ctx.waitUntil(p));
	if (rulings) return rulings;
	const payments = await handlePayments(request, env, url);
	if (payments) return payments;
	const helper = await handleHelper(request, env, url);
	if (helper) return helper;
	const account = await handleAccount(request, env, url);
	if (account) return account;
	if (url.pathname.startsWith('/api/')) {
		return new Response('Not found', { status: 404 });
	}
	return appPage(request, env, url);
}

export default {
	async fetch(request, env, ctx): Promise<Response> {
		const url = new URL(request.url);
		if (foreignSocket(request, url)) {
			logRefusal(request, url.pathname, 403);
			return withAnswerHeaders(new Response('Not from another site', { status: 403 }));
		}
		const maintenance = url.pathname.startsWith('/api/')
			? await currentMaintenance(env)
			: undefined;
		const closed = maintenance && (await closedAnswer(request, env, url, maintenance));
		if (closed) return tellMaintenance(withAnswerHeaders(closed), maintenance);
		const answer = await route(request, env, ctx, url);
		logRefusal(request, url.pathname, answer.status);
		return tellMaintenance(withAnswerHeaders(answer), maintenance);
	},

	/** Each night (`triggers` in wrangler.jsonc). */
	async scheduled(controller, env, ctx): Promise<void> {
		ctx.waitUntil(refreshAll(env, MIRRORED_SOURCES));
		ctx.waitUntil(endOldData(env, controller.scheduledTime));
		// Cloudflare drops its own figures after 32 days.
		ctx.waitUntil(keepCallDays(env, controller.scheduledTime));
	}
} satisfies ExportedHandler<Env>;
