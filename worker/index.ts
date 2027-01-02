import { handleAccount, isKeyRequest, type Env as AccountRoutesEnv } from './account/routes.ts';
import { handleAdminAct } from './admin-act.ts';
import { versionedRequest, type ApiVersionEnv } from './api-version.ts';
import { handleAdminAccounts } from './admin-accounts.ts';
import { handleAdminGroups } from './admin-groups.ts';
import { handleTeam } from './team.ts';
import { handleModerator } from './moderator.ts';
import { handleAdminCopies } from './admin-copies.ts';
import { handleAdminKey, type AdminKeysEnv } from './admin-keys.ts';
import { handleAdminSiteStatus, type SiteStatusEnv } from './admin-site-status.ts';
import { handleAdminStatus } from './admin-status.ts';
import { handleCallDays, keepCallDays } from './call-days.ts';
import { checkLoad, LOAD_CRON } from './load-check.ts';
import { handleLoad } from './load.ts';
import { handleCounts, type CountsEnv } from './counts.ts';
import { isFormerHost, retiringServiceWorkerResponse } from './former-domain.ts';
import { handleFriends, type FriendsEnv } from './friends/routes.ts';
import { handleProfiles } from './friends/scripts.ts';
import { foreignSocket, withAnswerHeaders } from './answer-headers.ts';
import { appPage } from './app-page.ts';
import { handleHomebrewWiki } from './homebrew-wiki.ts';
import type { RoomEnv } from './room-env.ts';
import { Room } from './room.ts';
import { handleScriptRating } from './script-ratings.ts';
import { handleForum } from './forum/routes.ts';
import { handleAdminPromos } from './promo/admin.ts';
import { handlePromos, type PromoEnv } from './promo/routes.ts';
import { handleAdminSurveys } from './surveys/admin.ts';
import { handleSurveys, type SurveyEnv } from './surveys/routes.ts';
import { handleNews } from './news/routes.ts';
import { handleEvents } from './events/routes.ts';
import { handlePictureFetch, type PictureFetchEnv } from './table-picture-fetch.ts';
import { handleTablePicture } from './table-pictures.ts';
import { handleWorkshop } from './workshop-routes.ts';
import { handleDrafts } from './drafts/routes.ts';
import { handleDiscord } from './discord/routes.ts';
import { handleKeySchedule } from './schedule-keys.ts';
import { handleSchedule } from './schedule-routes.ts';
import { handleRoom } from './room-routes.ts';
import { handleAppFiles } from './app-files.ts';
import { handleAppLine } from './app-line.ts';
import { handleTranscribe } from './transcribe/routes.ts';
import { handleRecordings } from './record/routes.ts';
import type { RecordEnv } from './room-record.ts';
import { RoomTranscriber } from './transcribe/room-transcriber.ts';
import { handleHealth } from './health.ts';
import { closedAnswer, tellMaintenance } from './maintenance.ts';
import { currentMaintenance } from './room-maintenance.ts';
import { handlePayments, type PaymentRoutesEnv } from './payments/routes.ts';
import { handleNarratorVoice, type VoiceRoutesEnv } from './voice/routes.ts';
import { handlePushKey, PushKeyStore } from './push.ts';
import { handleLiveGames, LiveGameIndex, type LiveGamesEnv } from './live-games.ts';
import { handleGameAlerts } from './game-alerts.ts';
import { handlePublicGames } from './public-games.ts';
import { logRefusal } from './security-log.ts';
import { handlePictures, type PictureRoutesEnv } from './pictures/routes.ts';
import { handleReports, ReportBox, type ReportsEnv } from './reports.ts';
import { handleHelper, type HelperEnv } from './helper/routes.ts';
import { handleRecap, SharedRecap, type RecapEnv } from './recap.ts';
import { handleShare, SharedScript, type ShareEnv } from './share.ts';
import { handleSpeed, type SpeedEnv } from './speed.ts';
import { handleSteamGame } from './steam-game.ts';
import { handleTwitchPanel, type TwitchPanelEnv } from './twitch-panel.ts';
import { endOldData } from './time-limits.ts';
import type { MessagesRoutesEnv } from './messages/lines.ts';
import { countLimited } from './usage/limited.ts';
import { countNight } from './usage/nightly.ts';
import { handleAdminUsage } from './usage/routes.ts';
import { handleMessages } from './messages/routes.ts';
import { handleRulings } from './rulings/routes.ts';

export { LiveGameIndex, PushKeyStore, ReportBox, Room, RoomTranscriber, SharedRecap, SharedScript };
export { AccountLine } from './messages/line.ts';
export { AppLine } from './app-line.ts';
export { ItemDraft } from './drafts/item-draft.ts';
export { DiscordGroup } from './discord/group-posts.ts';
export { DiscordServerGroups } from './discord/server-groups.ts';
export { ScheduleRinger } from './schedule-ringer.ts';
export { VoiceChannel } from './voice-channel/voice-channel.ts';
export { WebhookBook } from './webhooks/book.ts';
export { WebhookNews } from './webhooks/news-list.ts';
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
		PictureRoutesEnv,
		PictureFetchEnv,
		CountsEnv,
		AdminKeysEnv,
		PaymentRoutesEnv,
		HelperEnv,
		RecordEnv,
		MessagesRoutesEnv,
		VoiceRoutesEnv,
		PromoEnv,
		SurveyEnv,
		TwitchPanelEnv,
		SiteStatusEnv,
		SpeedEnv,
		ApiVersionEnv {
	ASSETS: Fetcher;
	/** The last few builds' app files (kept-build-files.ts) and the news (news/); previews have none. */
	BUILD_FILES?: R2Bucket;
	/**
	 * What a caller may have Workshop connectors ask their sites (`workshop-connector.ts`), and
	 * Steam about a game (`steam-game.ts`).
	 */
	CONNECTOR_ASKS: RateLimit;
	CLOSE_UPS: RateLimit;
	/** "off" only in the local e2e server, like SHARE_LIMITS: no route here asks another site. */
	OTHER_SITES?: string;
}

/** The routes that answer from another site, for OTHER_SITES. */
const OTHER_SITE_ROUTES = /^\/api\/(homebrew-wiki|table-picture-fetch)(\/|$)/;

/** The answer to a request, whichever part of the app it is for; `inApi` at a versioned address. */
async function route(
	request: Request,
	env: Env,
	ctx: ExecutionContext,
	url: URL,
	inApi: boolean
): Promise<Response> {
	// Listed in run_worker_first so a former address can retire its service worker.
	if (url.pathname === '/service-worker.js') {
		return isFormerHost(url.hostname) ? retiringServiceWorkerResponse() : env.ASSETS.fetch(request);
	}
	const health = await handleHealth(request, env, url);
	if (health) return health;
	const speed = await handleSpeed(request, env, url);
	if (speed) return speed;
	const app = await handleAppFiles(request, env, url);
	if (app) return app;
	const line = await handleAppLine(request, env, url);
	if (line) return line;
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
	const adminUsage = await handleAdminUsage(request, env, url);
	if (adminUsage) return adminUsage;
	const adminGroups = await handleAdminGroups(request, env, url);
	if (adminGroups) return adminGroups;
	const team = await handleTeam(request, env, url);
	if (team) return team;
	const moderator = await handleModerator(request, env, url);
	if (moderator) return moderator;
	const adminCopies = await handleAdminCopies(request, env, url);
	if (adminCopies) return adminCopies;
	const adminAct = await handleAdminAct(request, env, url);
	if (adminAct) return adminAct;
	const adminStatus = await handleAdminStatus(request, env, url);
	if (adminStatus) return adminStatus;
	const siteStatus = await handleAdminSiteStatus(request, env, url);
	if (siteStatus) return siteStatus;
	const adminPromos = await handleAdminPromos(request, env, url);
	if (adminPromos) return adminPromos;
	const promos = await handlePromos(request, env, url, ctx);
	if (promos) return promos;
	const adminSurveys = await handleAdminSurveys(request, env, url);
	if (adminSurveys) return adminSurveys;
	const surveys = await handleSurveys(request, env, url, ctx);
	if (surveys) return surveys;
	const news = await handleNews(request, env, url);
	if (news) return news;
	const events = await handleEvents(request, env, url);
	if (events) return events;
	const load = await handleLoad(request, env, url);
	if (load) return load;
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
	const steamGame = await handleSteamGame(request, env, url);
	if (steamGame) return steamGame;
	if (url.pathname.startsWith('/api/homebrew-wiki/')) {
		if (request.method !== 'GET') return new Response('Method not allowed', { status: 405 });
		return handleHomebrewWiki(url);
	}
	if (url.pathname === '/api/share' || url.pathname.startsWith('/api/share/')) {
		return handleShare(request, env);
	}
	if (url.pathname === '/api/recap' || url.pathname.startsWith('/api/recap/')) {
		return handleRecap(request, env);
	}
	const rating = await handleScriptRating(request, env, url);
	if (rating) return rating;
	const pictures = await handlePictures(request, env, url, (p) => ctx.waitUntil(p));
	if (pictures) return pictures;
	const reports = await handleReports(request, env, url, (p) => ctx.waitUntil(p));
	if (reports) return reports;
	const fetched = await handlePictureFetch(request, env, url);
	if (fetched) return fetched;
	const tablePicture = await handleTablePicture(request, env, url);
	if (tablePicture) return tablePicture;
	const shop = await handleWorkshop(request, env, url);
	if (shop) return shop;
	const drafts = await handleDrafts(request, env, url);
	if (drafts) return drafts;
	const forum = await handleForum(request, env, url);
	if (forum) return forum;
	const schedule = inApi || isKeyRequest(request) ? handleKeySchedule : handleSchedule;
	const scheduled = await schedule(request, env, url, (p) => ctx.waitUntil(p));
	if (scheduled) return scheduled;
	const twitchPanel = await handleTwitchPanel(request, env, url);
	if (twitchPanel) return twitchPanel;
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

/** The answer to a request at one of the app's own addresses, with the headers every answer has. */
async function answerTo(
	request: Request,
	env: Env,
	ctx: ExecutionContext,
	inApi: boolean
): Promise<Response> {
	const url = new URL(request.url);
	if (foreignSocket(request, url)) {
		logRefusal(request, url.pathname, 403);
		return withAnswerHeaders(new Response('Not from another site', { status: 403 }));
	}
	const maintenance = url.pathname.startsWith('/api/') ? await currentMaintenance(env) : undefined;
	const closed = maintenance && (await closedAnswer(request, env, url, maintenance));
	if (closed) return tellMaintenance(withAnswerHeaders(closed), maintenance);
	const answer = await route(request, env, ctx, url, inApi);
	logRefusal(request, url.pathname, answer.status);
	if (answer.status === 429) countLimited(request, env);
	return tellMaintenance(withAnswerHeaders(answer), maintenance);
}

export default {
	async fetch(asked, env, ctx): Promise<Response> {
		const versioned = await versionedRequest(asked, env, new URL(asked.url));
		if (!versioned) return answerTo(asked, env, ctx, false);
		const { request, anySite } = versioned;
		let answer: Response;
		if (request instanceof Response) {
			logRefusal(asked, new URL(asked.url).pathname, request.status);
			answer = withAnswerHeaders(request);
		} else answer = await answerTo(request, env, ctx, true);
		if (anySite) answer.headers.set('Access-Control-Allow-Origin', '*');
		return answer;
	},

	/** Every five minutes, and each night (`triggers` in wrangler.jsonc). */
	async scheduled(controller, env, ctx): Promise<void> {
		if (controller.cron === LOAD_CRON) return checkLoad(env, controller.scheduledTime);
		ctx.waitUntil(endOldData(env, controller.scheduledTime));
		// Cloudflare drops its own figures after 32 days.
		ctx.waitUntil(keepCallDays(env, controller.scheduledTime));
		ctx.waitUntil(countNight(env, controller.scheduledTime));
	}
} satisfies ExportedHandler<Env>;
