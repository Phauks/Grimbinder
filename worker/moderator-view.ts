/** Which reports a moderator reads, and what of them (worker/moderator.ts). */
import { teamList, type AdminsEnv } from './admins.ts';
import type { StoredReport } from './report-box.ts';
import { workshop, type WorkshopEnv } from './workshop-api.ts';

/** Every account on the team: a report about one of them is for the admins. */
async function teamIds(env: AdminsEnv): Promise<Set<string>> {
	const team = await teamList(env);
	// Not knowing who they are, nothing is shown.
	if (!team) throw new Error('The team list was not read');
	return new Set(
		[...team.owners, ...team.named, ...team.listed].flatMap(({ id }) => (id ? [id] : []))
	);
}

/** Whose each reported Workshop item is; an item that is gone, or not found, has nobody. */
async function itemOwners(env: WorkshopEnv, all: StoredReport[]): Promise<Map<string, string>> {
	const ids = new Set(all.flatMap(({ about }) => (about?.kind === 'item' ? [about.id] : [])));
	if (!ids.size) return new Map();
	const items = await workshop(env)
		?.named([...ids])
		.catch((error: unknown) =>
			console.error('Moderators: whose items were not read', String(error))
		);
	return new Map((items ?? []).map(({ id, author }) => [id, author]));
}

/** The words, or else the account, game, group, post or item; undefined when it names none. */
function thingOf({ words, about }: StoredReport): string | undefined {
	return words ?? (about?.id ? `${about.kind}:${about.id}` : undefined);
}

/**
 * Whether what a report is about is for the admins alone, whoever else reported it. Children and
 * intimate pictures wait for no moderator, and calls, streams and unpublished drafts are the
 * admins' too, as is anything of the team's.
 */
function forAdminsAlone(
	{ rule, forAdmins, message, about }: StoredReport,
	team: ReadonlySet<string>,
	owners: ReadonlyMap<string, string>
): boolean {
	const owner = about?.kind === 'item' ? owners.get(about.id) : about?.account;
	return (
		rule === 'minors' ||
		rule === 'intimate' ||
		!!forAdmins ||
		message?.about === 'recording' ||
		message?.about === 'stream' ||
		!!about?.draft ||
		(about?.kind === 'item' && !owner) ||
		(!!owner && team.has(owner))
	);
}

/** Security problems, held pictures and the app's own faults are never a moderator's. */
const forModerators = ({ kind }: StoredReport) => kind === 'removal' || kind === 'workshop';

/**
 * The reports a moderator reads, by number. One report for the admins alone keeps every other
 * about the same thing from them, or they would read the same words there. One that names nothing
 * in the app stays with the admins: it may be a legal request, with its sender's name in it.
 */
export function readableReports(
	all: StoredReport[],
	reader: string,
	team: ReadonlySet<string>,
	owners: ReadonlyMap<string, string>
): Set<number> {
	const reports = all.filter(forModerators);
	const kept = new Set(
		reports.filter((each) => forAdminsAlone(each, team, owners)).map((each) => thingOf(each))
	);
	return new Set(
		reports
			.filter((each) => {
				const thing = thingOf(each);
				return thing !== undefined && !kept.has(thing) && each.userId !== reader;
			})
			.map(({ id }) => id)
	);
}

/** The same, looked up; with who is on the team. */
export async function moderatorReads(
	env: AdminsEnv & WorkshopEnv,
	all: StoredReport[],
	reader: string
): Promise<{ readable: Set<number>; team: Set<string> }> {
	const [team, owners] = await Promise.all([teamIds(env), itemOwners(env, all)]);
	return { readable: readableReports(all, reader, team, owners), team };
}

/** Only what the decision takes: never who sent it, or what it was sent with. */
export function forModerator(report: StoredReport): StoredReport {
	const { id, kind, title, body, status, createdAt, rule, message, about } = report;
	return {
		id,
		kind,
		title,
		body,
		status,
		createdAt,
		...(rule && { rule }),
		...(message && { message }),
		...(about && { about })
	};
}
