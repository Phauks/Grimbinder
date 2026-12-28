import type { ChatHeading } from '../../src/lib/core/protocol/messages/messages-protocol.ts';

export interface Channel {
	id: number;
	/** Empty for none: the app then calls it by a name of its own. */
	name: string;
	/** The heading it is under. */
	heading?: number;
	/** A voice channel (voice-channels.ts): nothing is written in it. */
	voice?: true;
}

/** Channels under one heading, or under none. */
export interface PlacedSection {
	heading: number | null;
	channels: number[];
}

/** A group's channels and the headings they are under, in its chat's own tables (CHAT_TABLES). */
export class Layout {
	private readonly sql: SqlStorage;

	constructor(sql: SqlStorage) {
		this.sql = sql;
	}

	/** As the owner put them in order; those never placed come after, the oldest first. */
	channels(): Channel[] {
		return this.sql
			.exec<{ id: number; name: string; heading: number | null; voice: number }>(
				`SELECT every.id, every.name, placed.heading,
					every.id IN (SELECT channel FROM voice_channel) AS voice FROM (
					SELECT id, name FROM channel
					UNION ALL SELECT 0, '' WHERE NOT EXISTS (SELECT 1 FROM channel WHERE id = 0)
				) AS every LEFT JOIN placed ON placed.channel = every.id
				ORDER BY placed.position IS NULL, placed.position, every.id`
			)
			.toArray()
			.map(({ id, name, heading, voice }) => ({
				id,
				name,
				...(heading === null ? {} : { heading }),
				...(voice ? { voice: true as const } : {})
			}));
	}

	headings(): ChatHeading[] {
		return this.sql
			.exec<{ id: number; name: string }>('SELECT id, name FROM heading ORDER BY position, id')
			.toArray();
	}

	/** Adds a heading after the others; false when there are `most` already. */
	addHeading(name: string, most: number): boolean {
		if (this.headings().length >= most) return false;
		this.sql.exec(
			`INSERT INTO heading (name, position)
			VALUES (?, (SELECT COALESCE(MAX(position), 0) + 1 FROM heading))`,
			name
		);
		return true;
	}

	nameHeading(heading: number, name: string): void {
		this.sql.exec('UPDATE heading SET name = ? WHERE id = ?', name, heading);
	}

	/** A heading goes; the channels under it stay, with none. */
	deleteHeading(heading: number): void {
		this.sql.exec('UPDATE placed SET heading = NULL WHERE heading = ?', heading);
		this.sql.exec('DELETE FROM heading WHERE id = ?', heading);
	}

	/** Puts channels and headings in the order, and under the headings, of `sections`. */
	arrange(sections: PlacedSection[]): void {
		this.sql.exec('DELETE FROM placed');
		let position = 0;
		for (const { heading, channels } of sections) {
			position++;
			this.sql.exec('UPDATE heading SET position = ? WHERE id = ?', position, heading);
			for (const channel of channels) {
				this.sql.exec(
					'INSERT INTO placed (channel, heading, position) VALUES (?, ?, ?)',
					channel,
					heading,
					++position
				);
			}
		}
	}

	/** Adds a channel to write in, or a voice one; undefined when there are `most` of its kind. */
	addChannel(name: string, most: number, voice = false): number | undefined {
		if (this.channels().filter((channel) => !!channel.voice === voice).length >= most)
			return undefined;
		const { id } = this.sql
			.exec<{ id: number }>('INSERT INTO channel (name) VALUES (?) RETURNING id', name)
			.one();
		if (voice) this.sql.exec('INSERT INTO voice_channel (channel) VALUES (?)', id);
		return id;
	}

	nameChannel(channel: number, name: string): void {
		this.sql.exec(
			`INSERT INTO channel (id, name) VALUES (?, ?)
			ON CONFLICT (id) DO UPDATE SET name = excluded.name`,
			channel,
			name
		);
	}

	/** Takes a channel out of the list; what was written in it is the chat's to delete. */
	deleteChannel(channel: number): void {
		this.sql.exec('DELETE FROM placed WHERE channel = ?', channel);
		this.sql.exec('DELETE FROM voice_channel WHERE channel = ?', channel);
		this.sql.exec('DELETE FROM channel WHERE id = ?', channel);
	}
}
