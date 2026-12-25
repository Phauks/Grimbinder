/**
 * Player groups for admins, who give a group free Pro licenses (core/payments/given-plan.ts).
 * 404 unless an admin account asks.
 *
 *   POST /api/admin/groups {}       -> { groups }, every group that has licenses, by name
 *   POST /api/admin/groups { code } -> { groups }, the one with that join code, or none
 */
import type { GroupLicenses } from '../../core/payments/given-plan.ts';

export const ADMIN_GROUPS_API = '/api/admin/groups';

export interface AdminGroup {
	code: string;
	name: string;
	/** Its owner's username; null without one. */
	owner: string | null;
	members: number;
	/** Its licenses while they last, with the members who hold one. */
	licenses?: GroupLicenses & { holders: { id: string; username: string | null }[] };
}
export interface AdminGroups {
	groups: AdminGroup[];
}
