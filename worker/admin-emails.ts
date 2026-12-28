/** Emails to every owner and admin about what one of them did, so a stolen admin account is noticed. */
import { emailSender, type Email } from './account/email.ts';
import { teamEmails, type AdminsEnv } from './admins.ts';

/** Sends each admin what `write` makes for their address. What it is about is done all the same. */
export async function emailAdmins(
	env: AdminsEnv,
	url: URL,
	write: (to: string) => Email,
	/** Who else hears of it: someone who just left the team. */
	also: string[] = []
): Promise<void> {
	try {
		const sender = emailSender(env, url);
		const sent = await Promise.allSettled(
			[...new Set([...(await teamEmails(env)), ...also])].map((to) => sender.send(write(to)))
		);
		for (const one of sent) {
			if (one.status === 'rejected') console.error('An admin was not emailed', String(one.reason));
		}
	} catch (error) {
		console.error('The admins were not emailed', String(error));
	}
}
