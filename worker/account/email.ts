/**
 * The emails the app sends, what each one says, and how they go out. Each is a function here
 * that returns `designed(...)`; the look they share is email-design.ts.
 *
 * Production sends real email through Cloudflare Email Service: the `send_email` binding
 * `EMAIL` and the var `EMAIL_FROM` in wrangler.jsonc. It only sends from a domain onboarded
 * in Email Service on the same account (developers.cloudflare.com/email-service/platform/limits/).
 * - local runs use `PreviewSender`: nothing is sent; the code and link go to the Worker log
 *   and back to the page, which shows them on screen;
 * - production and previews without the binding or var have no sender, so sign-in is
 *   switched off there.
 *
 * The link in the email is built from the address the request came in on (routes.ts), so the
 * only domain-specific value here is `EMAIL_FROM`.
 */
import { BRAND, SITE_URL } from '../../src/lib/core/brand.ts';
import { SWEEP_DAYS, UNUSED_YEARS } from '../../src/lib/core/protocol/account/unused-accounts.ts';
import {
	KEY_AREAS,
	partScope,
	scopesAllow,
	type AccountKey,
	type KeyAccess
} from '../../src/lib/core/protocol/account/account-keys.ts';
import type { EmailDelivery } from '../../src/lib/core/protocol/account/account-protocol.ts';
import { apiKeys } from '../../src/lib/i18n/messages/en/api-keys.ts';
import { reports } from '../../src/lib/i18n/messages/en/reports.ts';
import { shell } from '../../src/lib/i18n/messages/en/shell.ts';
import {
	DELETIONS_PER_DAY,
	DELETIONS_PER_HOUR,
	type ActReason
} from '../../src/lib/core/protocol/admin/act-protocol.ts';
import { SUSPENSIONS_PER_HOUR } from '../../src/lib/core/protocol/admin/moderator-protocol.ts';
import type { GivenRole } from '../../src/lib/core/protocol/admin/team-protocol.ts';
import type { RestoreResult } from '../../src/lib/core/protocol/account/admin-copies-protocol.ts';
import type { Suspension } from '../../src/lib/core/protocol/account/notices.ts';
import type { ReportRule } from '../../src/lib/core/protocol/reports/report-rules.ts';
import type { AccountEnv } from './objects.ts';
import { countEmail } from '../usage/count.ts';
import {
	EMAIL_PICTURE,
	emailHtml,
	emailText,
	type EmailBlock,
	type EmailContent
} from './email-design.ts';

/** The app's name as users see it, shared with the header. */
const APP_NAME = shell['shell.appName'];

/** One email: who it goes to, and what it says. */
export interface Email {
	to: string;
	subject: string;
	text: string;
	/** The designed version. Without it the email goes out as plain text. */
	html?: string;
}

export interface EmailSender {
	readonly delivery: EmailDelivery;
	send(message: Email): Promise<void>;
}

/** The Email Service binding (developers.cloudflare.com/email-service/api/send-emails/workers-api/). */
export interface EmailBinding {
	send(message: {
		to: string;
		from: string | { email: string; name?: string };
		subject: string;
		text: string;
		html?: string;
		attachments?: (typeof EMAIL_PICTURE)[];
	}): Promise<{ messageId: string }>;
}

export interface EmailEnv {
	ENVIRONMENT?: string;
	EMAIL?: EmailBinding;
	/** The sending address alone, for example `sign-in@themidnightsaloon.com`. */
	EMAIL_FROM?: string;
}

/** An email in the app's look, with its plain text version (email-design.ts). */
export function designed(to: string, content: EmailContent): Email {
	return { to, subject: content.subject, text: emailText(content), html: emailHtml(content) };
}

/**
 * The code that makes an account. No link: the account needs the password typed on the device
 * that asked for the code (Trevor, 2026-12-23).
 */
export function signUpEmail(to: string, code: string): Email {
	return designed(to, {
		subject: `${APP_NAME} code to create your account: ${code}`,
		preview: 'Works for 10 minutes.',
		heading: 'Create your account',
		blocks: [
			{ text: `Type this code in to finish making your account at ${APP_NAME}.` },
			{ code },
			{ note: 'The code works for 10 minutes. If you didn’t ask for this, ignore this email.' }
		]
	});
}

/** The sign-in code and link. */
export function signInEmail(to: string, code: string, link: string): Email {
	return designed(to, {
		subject: `${APP_NAME} sign-in code: ${code}`,
		preview: 'Works for 10 minutes. You can also sign in with the button inside.',
		heading: 'Your sign-in code',
		blocks: [
			{ code },
			{
				text: 'Type it in where you’re signing in, or press Sign in there.'
			},
			{ button: 'Sign in', url: link, lead: 'Sign in:' },
			{
				note: 'Both work for 10 minutes. If you didn’t ask to sign in, ignore this email.'
			}
		]
	});
}

/** The code that confirms a new address for an existing account. */
export function changeEmailCode(to: string, code: string): Email {
	return designed(to, {
		subject: `${APP_NAME} code to confirm your new email: ${code}`,
		preview: 'Works for 10 minutes.',
		heading: 'Confirm your new email',
		blocks: [
			{ text: `Type in this code to make this the email address of your account at ${APP_NAME}.` },
			{ code },
			{ note: 'The code works for 10 minutes. If you didn’t ask for this, ignore this email.' }
		]
	});
}

/** The code that confirms the person signed in is the account's owner, before a big change. */
export function confirmCode(to: string, code: string): Email {
	return designed(to, {
		subject: `${APP_NAME} code to confirm it’s you: ${code}`,
		preview: 'Works for 10 minutes. Was this you?',
		heading: 'Confirm it’s you',
		blocks: [
			{
				text: `Type this in to change how you sign in to ${APP_NAME}, or delete your account.`
			},
			{ code },
			{ text: 'The code works for 10 minutes.' },
			{
				note: 'If it isn’t you, don’t share this code. Sign in and use "Sign out other devices" on your Account page.'
			}
		]
	});
}

/** Sent to the old address once an account's email has changed, so a takeover is noticed. */
export function emailChangedNotice(to: string, newEmail: string): Email {
	return designed(to, {
		subject: `Your email address at ${APP_NAME} was changed`,
		preview: `It is now ${newEmail}. Was this you?`,
		heading: 'Your email address was changed',
		blocks: [
			{
				text: `You can’t sign in to ${APP_NAME} with this address any more.`
			},
			{ facts: [['New address', newEmail]] },
			{ text: `If you didn’t do this, write to us at ${BRAND.supportEmail}.` }
		]
	});
}

/** To the admins, about a report only they read: its number, and none of what it says. */
export function reportEmail(to: string, id: number): Email {
	return designed(to, {
		subject: `${APP_NAME} report #${id}`,
		preview: 'Only admins can read it.',
		heading: `Report #${id}`,
		blocks: [
			{ text: 'Someone sent a report that only admins can read.' },
			{ button: 'Open the report', url: `${SITE_URL}/reports#${id}`, lead: 'Open the report:' }
		]
	});
}

/** To every admin, when an admin key is made or changed: whose it is, what it may do and until when. */
export function adminKeyEmail(
	to: string,
	key: Pick<AccountKey, 'name' | 'scopes' | 'expiresAt'>,
	by: string | null,
	isNew: boolean
): Email {
	const done = isNew ? 'made' : 'changed';
	const parts = (access: KeyAccess) =>
		KEY_AREAS.admin
			.filter((part) => scopesAllow(key.scopes, partScope('admin', part, access)))
			.map((part) => apiKeys[`api-keys.part.admin.${part}`]);
	const list = (names: string[]) => names.join(', ') || 'None';
	return designed(to, {
		subject: `${APP_NAME} admin key ${done}: ${key.name}`,
		preview: 'If no admin did this, revoke it.',
		heading: `An admin key was ${done}`,
		blocks: [
			{ text: 'It opens admin data without 2-Factor Authentication until it ends or is revoked.' },
			{
				facts: [
					['Name', key.name],
					[isNew ? 'Made by' : 'Changed by', by ? `@${by}` : 'An admin'],
					['Read', list(parts('read'))],
					['Write', list(parts('write'))],
					['Ends', key.expiresAt === null ? 'Never' : new Date(key.expiresAt).toUTCString()]
				]
			},
			{ button: 'Open API keys', url: `${SITE_URL}/account/api-keys`, lead: 'Open API keys:' },
			{
				text: `If no admin ${isNew ? 'made' : 'changed'} this key, revoke it and sign out every device.`
			}
		]
	});
}

/** To the admins, who asked to hear when a code they hand out is used up (worker/promo/). */
export function usedUpEmail(to: string, name: string): Email {
	return designed(to, {
		subject: `${APP_NAME} code used up: ${name}`,
		preview: 'Nobody else can use it.',
		heading: 'A code is used up',
		blocks: [
			{ text: `Everyone “${name}” was for has used it.` },
			{ button: 'Open Codes', url: `${SITE_URL}/codes`, lead: 'Open Codes:' }
		]
	});
}

const byline = (username: string | null) => (username ? `@${username}` : 'An admin');
/** What to do about an act nobody meant, at the end of each email about one. */
const notThem = (username: string | null): EmailBlock => ({
	text: `If ${username ? `@${username}` : 'they'} didn’t do this, someone else has their account. Choose Sign out everywhere on it in Accounts.`
});
const openAccounts: EmailBlock = {
	button: 'Open Accounts',
	url: `${SITE_URL}/accounts`,
	lead: 'Open Accounts:'
};

/**
 * To every admin: one of them deleted an account or a group, which any of them can undo until
 * `until`. It names the id alone, so no mailbox keeps a name once that is erased.
 */
export function adminDeletedEmail(
	to: string,
	what: { account: string } | { group: string },
	by: string | null,
	rule: ActReason | undefined,
	until: number
): Email {
	const thing = 'group' in what ? 'A group' : 'An account';
	return designed(to, {
		subject: `${APP_NAME}: ${thing.toLowerCase()} was deleted`,
		preview: `By ${byline(by)}. Any admin can undo it.`,
		heading: `${thing} was deleted`,
		blocks: [
			{
				facts: [
					'group' in what ? ['Group code', what.group] : ['Account ID', what.account],
					['Deleted by', byline(by)],
					['Rule broken', rule && rule !== 'asked' ? ruleText(rule) : 'None, they asked for it'],
					['Erased on', new Date(until).toUTCString()]
				]
			},
			'group' in what
				? {
						text: 'Any admin can keep the group until then, from its report.'
					}
				: {
						text: 'Any admin can keep the account until then, in Accounts.'
					},
			openAccounts,
			notThem(by)
		]
	});
}

/** To every admin: one of them reached the most an admin may delete (worker/admin-turns.ts). */
export function adminStoppedEmail(to: string, by: string | null): Email {
	return designed(to, {
		subject: `${APP_NAME}: an admin was stopped from deleting more`,
		preview: `${byline(by)} deleted ${DELETIONS_PER_HOUR} in an hour, or ${DELETIONS_PER_DAY} in a day.`,
		heading: 'An admin was stopped from deleting more',
		blocks: [
			{ facts: [['Admin', byline(by)]] },
			{
				text: `An admin can delete ${DELETIONS_PER_HOUR} accounts and groups an hour, and ${DELETIONS_PER_DAY} a day.`
			},
			openAccounts,
			notThem(by)
		]
	});
}

/** To every admin: one of them put something back from a backup (worker/admin-copies.ts). */
export function backupRestoredEmail(
	to: string,
	at: number,
	{ accounts, items, reports: count, games }: RestoreResult,
	by: string | null
): Email {
	return designed(to, {
		subject: `${APP_NAME}: a backup was restored`,
		preview: `By ${byline(by)}.`,
		heading: 'A backup was restored',
		blocks: [
			{
				facts: [
					['Backup from', new Date(at).toUTCString()],
					['Restored by', byline(by)],
					['Accounts', String(accounts.length)],
					['Workshop items', String(items.length)],
					['Reports', String(count)],
					['Games', String(games)]
				]
			},
			openAccounts,
			notThem(by)
		]
	});
}

/** To every admin: one of them signed another out of every device, to stop a thief or as one. */
export function adminSignedOutEmail(to: string, who: string | null, by: string | null): Email {
	return designed(to, {
		subject: `${APP_NAME}: an admin was signed out everywhere`,
		preview: `By ${byline(by)}.`,
		heading: 'An admin was signed out everywhere',
		blocks: [
			{
				facts: [
					['Admin', byline(who)],
					['Signed out by', byline(by)]
				]
			},
			openAccounts,
			notThem(by)
		]
	});
}

/** To every admin: a moderator reached the most they may suspend (worker/admin-turns.ts). */
export function suspendingStoppedEmail(to: string, by: string | null): Email {
	const heading = 'A moderator was stopped from suspending more';
	return designed(to, {
		subject: `${APP_NAME}: a moderator was stopped from suspending more`,
		preview: `${by ? `@${by}` : 'A moderator'} suspended ${SUSPENSIONS_PER_HOUR} people in an hour.`,
		heading,
		blocks: [
			{ facts: [['Moderator', by ? `@${by}` : 'No username']] },
			{ text: `A moderator can suspend ${SUSPENSIONS_PER_HOUR} people an hour.` },
			openTeam,
			{
				text: `If ${by ? `@${by}` : 'they'} didn’t do this, someone else has their account. Remove it from the team.`
			}
		]
	});
}

/** The team member an email is about, by account ID where they have no username. */
interface OnTeam {
	id: string;
	username: string | null;
}
const teamName = ({ id, username }: OnTeam) => (username ? `@${username}` : id);
const openTeam: EmailBlock = {
	button: 'Open Team',
	url: `${SITE_URL}/team`,
	lead: 'Open Team:'
};
const notThisOwner = (username: string | null): EmailBlock => ({
	text: `If ${username ? `@${username}` : 'they'} didn’t do this, someone else has an owner’s account. Take its address out of OWNER_EMAILS in Cloudflare.`
});

/** To every owner and admin, and who it is about: someone was given a role, or it ended. */
export function roleEmail(
	to: string,
	who: OnTeam,
	role: GivenRole,
	by: string | null,
	ended = false
): Email {
	const named = role === 'admin' ? 'an admin' : 'a moderator';
	const heading = `Someone is ${ended ? 'no longer' : 'now'} ${named}`;
	return designed(to, {
		subject: `${APP_NAME}: ${heading.charAt(0).toLowerCase()}${heading.slice(1)}`,
		preview: `${teamName(who)}, by ${byline(by)}.`,
		heading,
		blocks: [
			{
				facts: [
					['Who', teamName(who)],
					[ended ? 'Removed by' : 'Chosen by', byline(by)]
				]
			},
			...(ended
				? []
				: [
						{
							text: `${teamName(who)} sets up 2-Factor Authentication in Account before it starts.`
						}
					]),
			openTeam,
			role === 'admin' ? notThisOwner(by) : notThem(by)
		]
	});
}

/** To every owner and admin: an owner cleared the second step of one who lost it. */
export function stepResetEmail(to: string, who: OnTeam, by: string | null): Email {
	return designed(to, {
		subject: `${APP_NAME}: 2-Factor Authentication was reset`,
		preview: `${teamName(who)}’s, by ${byline(by)}.`,
		heading: '2-Factor Authentication was reset',
		blocks: [
			{
				facts: [
					['Whose', teamName(who)],
					['Reset by', byline(by)]
				]
			},
			{ text: `${teamName(who)} signs in again and sets it up again in Account.` },
			openTeam,
			notThisOwner(by)
		]
	});
}

/** To every admin: one of them moved their second step to another authenticator app. */
export function stepReplacedEmail(to: string, by: string | null): Email {
	return designed(to, {
		subject: `${APP_NAME}: an admin replaced their 2-Factor Authentication`,
		preview: `${byline(by)} set up another authenticator app.`,
		heading: 'An admin replaced their 2-Factor Authentication',
		blocks: [{ facts: [['Admin', byline(by)]] }, openAccounts, notThem(by)]
	});
}

/** Whether a report led to a decision (never whose), and how to have it looked at again. */
const lookAgain = (reported: boolean): EmailBlock => ({
	text: `${reported ? 'Someone reported this.' : 'We found this ourselves.'} A person decided this. If you think it’s wrong, write to ${BRAND.supportEmail} and we’ll look again.`
});
const ruleText = (rule: ReportRule) => reports[`reports.rule.${rule}`];

/** An admin suspended the account; the app says the same (features/account/NoticeDialog.svelte). */
export function suspendedEmail(
	to: string,
	{ until, rule, reason }: Pick<Suspension, 'until' | 'rule' | 'reason'>,
	reported: boolean
): Email {
	return designed(to, {
		subject: `Your ${APP_NAME} account is suspended`,
		preview: 'What happened, how long it lasts, and how to ask us to look again.',
		heading: 'Your account is suspended',
		blocks: [
			{
				facts: [
					['Until', until === null ? 'No end date' : new Date(until).toUTCString()],
					['Rule broken', ruleText(rule)],
					['What happened', reason]
				]
			},
			{
				text: 'No messages, rulings, calls, public games, posts or uploads until then.'
			},
			{
				text: 'You can still play on your own device, and download or delete your account.'
			},
			lookAgain(reported)
		]
	});
}

/**
 * An admin deleted the account, for a rule it broke or because its person asked: it is closed now
 * and erased at `until`.
 */
export function deletedEmail(
	to: string,
	rule: ActReason | undefined,
	reason: string,
	reported: boolean,
	until: number
): Email {
	const broken = rule && rule !== 'asked' ? rule : undefined;
	const erased: [string, string] = ['Erased on', new Date(until).toUTCString()];
	return designed(to, {
		subject: `Your ${APP_NAME} account was deleted`,
		preview: broken ? 'What happened, and how to ask us to look again.' : 'As you asked.',
		heading: 'Your account was deleted',
		blocks: broken
			? [
					{
						text: `Your ${APP_NAME} account is closed, and everything saved to it will be erased.`
					},
					{ facts: [['Rule broken', ruleText(broken)], ['What happened', reason], erased] },
					lookAgain(reported)
				]
			: [
					{
						text: `Your ${APP_NAME} account is closed, as you asked, and everything saved to it will be erased.`
					},
					{ facts: [erased] },
					{
						text: `If you didn’t ask for this, or want to keep it, write to ${BRAND.supportEmail} before then.`
					}
				]
	});
}

/** An admin undid the deletion before the account was erased. */
export function keptEmail(to: string): Email {
	return designed(to, {
		subject: `Your ${APP_NAME} account is open again`,
		preview: 'You can sign in again.',
		heading: 'Your account is open again',
		blocks: [
			{ text: 'We looked again and kept your account. You can sign in and use it as before.' },
			{
				text: 'Some things didn’t come back: your paid plan, scheduled games, rulings, alerts, notifications and slow game chat.'
			},
			{ text: 'Please set up again what you need.' },
			{ button: 'Open the app', url: SITE_URL, lead: 'Open the app:' }
		]
	});
}

/** An account nobody used for two years: it goes unless someone signs in (time-limits.ts). */
export function unusedAccountEmail(to: string): Email {
	return designed(to, {
		subject: `Your account at ${APP_NAME} will be deleted in ${SWEEP_DAYS} days`,
		preview: 'Sign in once to keep it.',
		heading: `Your account will be deleted in ${SWEEP_DAYS} days`,
		blocks: [
			{
				text: `Nobody has used it for ${UNUSED_YEARS} years. Sign in once to keep it and everything in it.`
			},
			{ button: 'Keep my account', url: `${SITE_URL}/account`, lead: 'Keep my account:' },
			{ note: 'If you don’t want it, do nothing.' }
		]
	});
}

class CloudflareSender implements EmailSender {
	readonly delivery = 'email';
	constructor(
		private readonly binding: EmailBinding,
		private readonly from: string
	) {}

	async send(message: Email): Promise<void> {
		await this.binding.send({
			to: message.to,
			from: { email: this.from, name: APP_NAME },
			subject: message.subject,
			text: message.text,
			...(message.html ? { html: message.html, attachments: [EMAIL_PICTURE] } : {})
		});
	}
}

/** Previews and local runs: no email; what would be sent is logged (and the code shown on screen). */
class PreviewSender implements EmailSender {
	readonly delivery = 'preview';
	async send(message: Email): Promise<void> {
		console.log(`[preview email] ${message.to}: ${message.subject}\n${message.text}`);
	}
}

/** Sign-in is off: there's no way to deliver a code. */
class NoSender implements EmailSender {
	readonly delivery = 'unavailable';
	async send(): Promise<void> {
		throw new Error('Email sign-in is not set up yet.');
	}
}

function isLocal(url: URL): boolean {
	return url.hostname === 'localhost' || url.hostname === '127.0.0.1';
}

/**
 * The sender for this request: preview mode only for local runs, else real email when set
 * up. Local runs come first because `wrangler dev` gives them a simulated `EMAIL` binding too.
 *
 * Every preview sends real email, whatever its address: accounts live in the shared data
 * Worker, so a sign-in on any preview is a sign-in to the same account everywhere, and a
 * code shown on screen would let anyone in. The beta preview is served on more than
 * `beta.grimbinder.com` (its workers.dev and per-deployment addresses), so the host name
 * can't tell a safe preview apart. A preview without the binding has no sign-in.
 */
export function emailSender(env: EmailEnv & Partial<AccountEnv>, url: URL): EmailSender {
	if (isLocal(url)) return counted(new PreviewSender(), env);
	if (env.EMAIL && env.EMAIL_FROM)
		return counted(new CloudflareSender(env.EMAIL, env.EMAIL_FROM), env);
	return new NoSender();
}

/** Each email that went out is counted for the account it went to (usage/count.ts). */
const counted = (sender: EmailSender, env: Partial<AccountEnv>): EmailSender => ({
	delivery: sender.delivery,
	async send(message) {
		await sender.send(message);
		if (env.DATA || env.ACCOUNT_EMAILS) countEmail(env as AccountEnv, message.to);
	}
});
