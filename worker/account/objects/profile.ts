/** An account's profile as its storage has it (user-tables.ts). */
import {
	PRIVACY_VERSION,
	type AccountUser as User
} from '../../../src/lib/core/protocol/account/account-protocol.ts';
import { moderationOf } from './moderation.ts';

/** `privacy` is the version of the policy it accepted. */
export function readProfile(
	sql: SqlStorage,
	id: string,
	privacy: string | undefined
): User | undefined {
	const row = sql
		.exec<{
			email: string;
			created_at: number;
			username: string | null;
			icon: string | null;
			has_password: number;
			adult_at: number | null;
		}>(
			`SELECT email, created_at, (SELECT name FROM username WHERE id = 1) AS username,
			   (SELECT character_id FROM icon WHERE id = 1) AS icon,
			   EXISTS (SELECT 1 FROM password) AS has_password,
			   (SELECT confirmed_at FROM adult) AS adult_at
			 FROM profile WHERE id = 1`
		)
		.toArray()[0];
	return (
		row && {
			id,
			email: row.email,
			username: row.username,
			icon: row.icon,
			hasPassword: row.has_password === 1,
			adult: row.adult_at !== null,
			adultAt: row.adult_at,
			createdAt: row.created_at,
			...moderationOf(sql, Date.now()),
			...(privacy !== PRIVACY_VERSION && { policyDue: PRIVACY_VERSION })
		}
	);
}
