/**
 * Who works on a Workshop item (Trevor, 2026-12-18: "allow for multiple people to be
 * contributors and collaborators on a workshop item"; mockups-9, 2026-12-22, option A). An
 * item's owner invites collaborators, who publish its versions and close its issues. A team is
 * an account whose members publish as it from their own, and manage what it published. Nobody's
 * name shows anywhere until they accept.
 */
import { isObject } from '#lib/core/data/validate.ts';
import { plainText } from './plain-text.ts';
import { isItemId } from './item-id.ts';
import type { WorkshopKind } from './workshop.ts';
import { readShareRole, type ShareRole } from './workshop-share.ts';

/** `GET` lists the signed-in account's team; `POST` changes it (`PeopleChange`). */
export const WORKSHOP_TEAM_API = '/api/workshop/team';
/** `POST` answers an invitation, or leaves (`InvitationAnswer`). */
export const WORKSHOP_ANSWER_API = '/api/workshop/invitations';

/** The most people one item or team may have, invited ones too. */
export const MAX_PEOPLE = 100;

/**
 * What an account is to an item: the owner published it, a member is on the owner's team and a
 * collaborator was invited to this one item.
 */
export type WorkshopRole = 'owner' | 'member' | 'collaborator';

/** Whether a role invites and removes people and takes the item down; a collaborator doesn't. */
export const managesItem = (role: WorkshopRole | undefined): boolean =>
	role === 'owner' || role === 'member';

export interface WorkshopPerson {
	/** Their username. */
	name: string;
	/** False while they haven't answered; only those who invite see them until then. */
	accepted: boolean;
	/** What they may do with an item; a team's members are all collaborators. */
	role: ShareRole;
}

/** An invitation the signed-in account hasn't answered: to one item, or to a team. */
export type WorkshopInvitation = { from: string } & (
	{ item: { id: string; name: string; kind: WorkshopKind } } | { team: string }
);

/**
 * What the owner or a team does with one person; only an item is handed over. Inviting someone
 * already there as another `role` changes theirs.
 */
export interface PeopleChange {
	action: 'invite' | 'remove' | 'hand-over';
	name: string;
	/** What an invited person may do; a collaborator when left out. */
	role?: ShareRole;
}

/** Why an invitation or a change didn't happen. */
export type PeopleRefusal = 'not-found' | 'already' | 'full';

export type PeopleResult =
	{ ok: true; people: WorkshopPerson[] } | { ok: false; reason: PeopleRefusal };

/** Yes or no to an invitation; no after accepting is leaving. */
export type InvitationAnswer = { accept: boolean } & ({ item: string } | { team: string });

/** The longest username there is, with room to spare. */
const MAX_USERNAME = 40;

/** A username as a request names it; undefined when it can't be one. */
export function readName(value: unknown): string | undefined {
	return plainText(value, MAX_USERNAME) || undefined;
}

/** The change in `body`, checked; undefined when it isn't one. */
export function readPeopleChange(body: unknown): PeopleChange | undefined {
	if (!isObject(body)) return undefined;
	const { action } = body;
	const name = readName(body.name);
	if (!name || (action !== 'invite' && action !== 'remove' && action !== 'hand-over')) {
		return undefined;
	}
	if (body.role === undefined) return { action, name };
	const role = readShareRole(body.role);
	return role && action === 'invite' ? { action, name, role } : undefined;
}

/** The answer in `body`, checked: to one item or one team, never both. */
export function readAnswer(body: unknown): InvitationAnswer | undefined {
	if (!isObject(body) || typeof body.accept !== 'boolean') return undefined;
	const { accept, item } = body;
	if (item !== undefined) {
		return isItemId(item) && body.team === undefined ? { accept, item } : undefined;
	}
	const team = readName(body.team);
	return team ? { accept, team } : undefined;
}
