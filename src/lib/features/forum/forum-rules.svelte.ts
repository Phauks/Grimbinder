/**
 * What someone needs before their first words in the forum, asked when they start to write: being
 * 18 or over, once for the account (account/adult-check.svelte.ts), then the forum's rules, again
 * whenever they change. `ForumRules.svelte` shows the rules, on each of the forum's screens.
 */
import { ensureAdult } from '#lib/features/account/adult-check.svelte.ts';

class ForumRulesState {
	/** Whether the rules are on screen. */
	open = $state(false);
	/** This account accepted them as they are now; the server says so with every page. */
	accepted = $state(false);
	/** They are on screen to be accepted, not only read. */
	asking = $state(false);
	private answer: ((accepted: boolean) => void) | undefined;

	read(): void {
		this.asking = false;
		this.open = true;
	}

	/** True once the person may write, asking what is still missing. */
	async ready(): Promise<boolean> {
		if (!(await ensureAdult('forum'))) return false;
		if (this.accepted) return true;
		this.settle(false);
		this.asking = true;
		this.open = true;
		return new Promise((resolve) => (this.answer = resolve));
	}

	/** Ends the question: accepted, or closed without. */
	settle(accepted: boolean): void {
		if (accepted) this.accepted = true;
		this.open = false;
		this.answer?.(accepted);
		this.answer = undefined;
	}
}

export const forumRules = new ForumRulesState();
