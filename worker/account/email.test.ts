import { describe, expect, it } from 'vitest';
import { APP_NAME, BRAND } from '../../src/lib/core/brand.ts';
import {
	adminDeletedEmail,
	adminSignedOutEmail,
	adminStoppedEmail,
	backupRestoredEmail,
	changeEmailCode,
	confirmCode,
	emailChangedNotice,
	emailSender,
	deletedEmail,
	keptEmail,
	stepReplacedEmail,
	reportEmail,
	suspendedEmail,
	signInEmail,
	signUpEmail,
	unusedAccountEmail,
	type EmailBinding
} from './email.ts';

const UNTIL = Date.UTC(2027, 0, 4, 4, 17);
const LINK = 'https://example.com/account#sign-in=a%40example.com&token=abc';
const ALL = [
	signInEmail('a@example.com', '482913', LINK),
	signUpEmail('a@example.com', '350816'),
	changeEmailCode('a@example.com', '730284'),
	confirmCode('a@example.com', '615027'),
	emailChangedNotice('a@example.com', 'new@example.com'),
	reportEmail('a@example.com', 7),
	suspendedEmail('a@example.com', { until: null, rule: 'spam', reason: 'Adverts' }, true),
	deletedEmail('a@example.com', 'spam', 'Adverts', false, UNTIL),
	deletedEmail('a@example.com', 'asked', '', false, UNTIL),
	keptEmail('a@example.com'),
	unusedAccountEmail('a@example.com'),
	adminDeletedEmail('a@example.com', { account: 'ada-1' }, 'Boss', 'spam', UNTIL),
	adminDeletedEmail('a@example.com', { group: 'ABCD1234' }, null, 'asked', UNTIL),
	adminStoppedEmail('a@example.com', 'Boss'),
	adminSignedOutEmail('a@example.com', 'Other', 'Boss'),
	stepReplacedEmail('a@example.com', 'Boss'),
	backupRestoredEmail(
		'a@example.com',
		Date.UTC(2026, 11, 26, 9),
		{
			before: '',
			docs: 1,
			accounts: ['one'],
			items: [],
			reports: 2,
			games: 3,
			withoutUsername: [],
			problems: []
		},
		'Boss'
	)
];

describe('the emails the app sends', () => {
	it.each(ALL)('$subject: designed, with the name where the picture is not shown', ({ html }) => {
		expect(html).toContain(`src="cid:saloon" width="680" alt="${APP_NAME}"`);
		// Nothing is fetched when someone opens it.
		expect(html).not.toMatch(/src="(?!cid:)/);
		expect(html).toContain('prefers-color-scheme:dark');
	});

	it('gives the code whole and the link in both versions of the sign-in email', () => {
		const { text, html } = signInEmail('a@example.com', '482913', LINK);
		expect(text).toContain('482913');
		expect(text).toContain(LINK);
		expect(html).toContain('>482913<');
		expect(html).toContain(`href="${LINK.replaceAll('&', '&amp;')}"`);
	});

	it('shows what a person typed as text, never as HTML', () => {
		const { html } = emailChangedNotice('a@example.com', '"<b>x</b>"@example.com');
		expect(html).not.toContain('<b>');
		expect(html).toContain('&quot;&lt;b&gt;x&lt;/b&gt;&quot;@example.com');
	});

	it('tells someone whose address was changed where to write', () => {
		const { text, html } = emailChangedNotice('a@example.com', 'new@example.com');
		expect(text).toContain(`write to us at ${BRAND.supportEmail}`);
		expect(html).toContain(`href="mailto:${BRAND.supportEmail}"`);
	});
});

describe('sending', () => {
	type Sent = Parameters<EmailBinding['send']>[0];
	async function sent(message: Parameters<ReturnType<typeof emailSender>['send']>[0]) {
		const messages: Sent[] = [];
		const EMAIL: EmailBinding = {
			async send(each) {
				messages.push(each);
				return { messageId: '1' };
			}
		};
		const env = { EMAIL, EMAIL_FROM: 'sign-in@example.com' };
		await emailSender(env, new URL('https://example.com')).send(message);
		return messages[0];
	}

	it('sends both versions and the picture inside the email', async () => {
		const message = await sent(ALL[0]);
		expect(message.text).toBe(ALL[0].text);
		expect(message.html).toBe(ALL[0].html);
		expect(message.attachments).toMatchObject([{ contentId: 'saloon', disposition: 'inline' }]);
		// A PNG, by its first bytes.
		expect(atob(message.attachments![0].content).slice(1, 4)).toBe('PNG');
	});

	it('sends an email with no designed version as plain text', async () => {
		const message = await sent({ to: 'a@example.com', subject: 'Hello', text: 'Hi' });
		expect(message.html).toBeUndefined();
		expect(message.attachments).toBeUndefined();
	});
});
