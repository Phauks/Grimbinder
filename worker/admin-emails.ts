/** Emails to every admin about what one of them did, so a stolen admin account is noticed. */
import { emailSender, type Email, type EmailEnv } from './account/email.ts';
import { reportBox, type ReportBoxEnv } from './report-box.ts';

/** Sends each admin what `write` makes for their address. What it is about is done all the same. */
export async function emailAdmins(
	env: EmailEnv & ReportBoxEnv,
	url: URL,
	write: (to: string) => Email
): Promise<void> {
	try {
		const sender = emailSender(env, url);
		const sent = await Promise.allSettled(
			(await reportBox(env).adminEmails()).map((to) => sender.send(write(to)))
		);
		for (const one of sent) {
			if (one.status === 'rejected') console.error('An admin was not emailed', String(one.reason));
		}
	} catch (error) {
		console.error('The admins were not emailed', String(error));
	}
}
