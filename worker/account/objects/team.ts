/**
 * Who runs the site, kept in the directory (objects/directory.ts). The OWNER_EMAILS setting names
 * the owners; the admins and moderators chosen in the app are a list here, by account, so one who
 * changes their email stays one. Until an owner is named, the addresses in ADMIN_EMAILS are the admins, as before the
 * list. From then on each of those is put on the list once and the setting counts no more for it,
 * so removing them in the app lasts and nobody has to be typed again.
 */
import { normaliseEmail } from '../../../src/lib/core/protocol/account/account-protocol.ts';
import type { GivenRole, TeamRole } from '../../../src/lib/core/protocol/admin/team-protocol.ts';
import { sha256 } from '../crypto.ts';

/** The two settings, each a comma-separated list of sign-in emails. */
export interface TeamSettings {
	OWNER_EMAILS?: string;
	ADMIN_EMAILS?: string;
}

/** What the list keeps about one account. `by` is whose account gave it: none for the settings', null once erased. */
export interface TeamEntry {
	role: GivenRole;
	by?: string | null;
	at: number;
	/** Their yes to the rules: which wording, and when. */
	agreed?: { rules: number; at: number };
}

interface NamedAddress {
	email: string;
	/** The account that has it, if any. */
	id?: string;
}

export interface TeamList {
	owners: NamedAddress[];
	listed: (TeamEntry & { id: string })[];
	/** The admins ADMIN_EMAILS still names: all of them until there is an owner, then those with no account. */
	named: NamedAddress[];
}

const LISTED = 'team:';
/** An address of ADMIN_EMAILS that counts no more, as a hash. */
const MOVED = 'team-moved:';

const addresses = (list: string | undefined): string[] => [
	...new Set((list ?? '').split(',').flatMap((each) => normaliseEmail(each) ?? []))
];
const movedKey = async (email: string) => MOVED + (await sha256(email));

export class TeamStore {
	constructor(
		private readonly storage: DurableObjectStorage,
		/** This Worker's own settings, then those the app has, as on the local server. */
		private readonly settings: TeamSettings,
		private readonly ownerOf: (email: string) => Promise<string | undefined>
	) {}

	private get owners(): string[] {
		return addresses(this.settings.OWNER_EMAILS);
	}

	/** Whether OWNER_EMAILS names the address, whoever has it. */
	owns(email: string): boolean {
		const address = normaliseEmail(email);
		return !!address && this.owners.includes(address);
	}

	/**
	 * The role of an account. An owner's needs nothing stored, so an owner gets in when the list
	 * can't be read; anyone else then has none.
	 */
	async roleOf(id: string, email: string): Promise<TeamRole | undefined> {
		const address = normaliseEmail(email);
		const { owners } = this;
		const owner = this.owns(email);
		try {
			const listed = await this.storage.get<TeamEntry>(LISTED + id);
			const named =
				!!address &&
				addresses(this.settings.ADMIN_EMAILS).includes(address) &&
				!(await this.storage.get(await movedKey(address)));
			if (named && owners.length) await this.move(address, id);
			if (!owner) return listed?.role ?? (named ? 'admin' : undefined);
		} catch (error) {
			console.error('The team list was not read', String(error));
		}
		return owner ? 'owner' : undefined;
	}

	/** ADMIN_EMAILS counts no more for this address; its account goes on the list, unless an owner's. */
	private async move(email: string, id: string): Promise<void> {
		if (!this.owners.includes(email) && !(await this.storage.get(LISTED + id))) {
			await this.storage.put(LISTED + id, { role: 'admin', at: Date.now() } satisfies TeamEntry);
		}
		await this.storage.put(await movedKey(email), true);
	}

	async list(): Promise<TeamList> {
		const { owners } = this;
		const find = async (email: string): Promise<NamedAddress> => {
			const id = await this.ownerOf(email);
			return { email, ...(id && { id }) };
		};
		const admins = addresses(this.settings.ADMIN_EMAILS);
		const keys = await Promise.all(admins.map(movedKey));
		const moved = await this.storage.list({ prefix: MOVED });
		const named: NamedAddress[] = [];
		for (const [n, email] of admins.entries()) {
			if (moved.has(keys[n])) continue;
			const found = await find(email);
			if (owners.length && found.id) await this.move(email, found.id);
			else if (!owners.includes(email)) named.push(found);
		}
		// An address gone from the setting needs no mark.
		const old = [...moved.keys()].filter((key) => !keys.includes(key));
		for (const key of old) await this.storage.delete(key);
		const listed = await this.storage.list<TeamEntry>({ prefix: LISTED });
		return {
			owners: await Promise.all(owners.map(find)),
			listed: [...listed].map(([key, entry]) => ({ id: key.slice(LISTED.length), ...entry })),
			named
		};
	}

	async entry(id: string): Promise<TeamEntry | undefined> {
		return this.storage.get<TeamEntry>(LISTED + id);
	}

	async give(id: string, entry: TeamEntry): Promise<void> {
		await this.storage.put(LISTED + id, entry);
	}

	/** The account is erased: its own role goes, and its name from the roles it gave. */
	async forget(id: string): Promise<void> {
		await this.end(id);
		for (const [key, entry] of await this.storage.list<TeamEntry>({ prefix: LISTED })) {
			if (entry.by === id) await this.storage.put(key, { ...entry, by: null });
		}
	}

	/** Whether it had a role here to end. */
	async end(id: string): Promise<boolean> {
		return this.storage.delete(LISTED + id);
	}
}
