import { DurableObject } from 'cloudflare:workers';

/**
 * The groups connected to one Discord server (plan M179), named by the server's id, so a command
 * typed there finds them. Each group's own object (group-posts.ts) says which server it is
 * connected to; this only says where to look.
 */
export class DiscordServerGroups extends DurableObject {
	async add(group: string): Promise<void> {
		const groups = await this.groups();
		if (!groups.includes(group)) await this.ctx.storage.put('groups', [...groups, group]);
	}

	async remove(group: string): Promise<void> {
		const left = (await this.groups()).filter((code) => code !== group);
		if (left.length) await this.ctx.storage.put('groups', left);
		else await this.ctx.storage.deleteAll();
	}

	async groups(): Promise<string[]> {
		return (await this.ctx.storage.get<string[]>('groups')) ?? [];
	}
}
