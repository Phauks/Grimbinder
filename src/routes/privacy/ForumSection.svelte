<!-- The Privacy policy's part on the forum: who reads it, what is kept and how it goes. -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { AGES } from '#lib/core/ages.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
</script>

<PageSection title="Forum">
	<p>
		The forum is for people of {AGES.forum} or over with an account. Everyone signed in who said they
		are that old can read it, so don't write anything there you want kept private. It is not shown to
		people without an account or to search engines. Our server keeps:
	</p>
	<ul>
		<li>
			Each post and reply: who wrote it, its words, its board and game, when it was written and
			whether it was changed. We don't keep what it said before a change.
		</li>
		<li>
			On the App requests board, also what kind of request it is and what we decided about it. You
			can keep a request between you and the admins instead: then it is not in the forum at all, and
			Reports above covers it.
		</li>
		<li>Which version of the forum's rules you accepted.</li>
		<li>
			Reports about a post or reply, with a copy of its words as they were when it was reported.
		</li>
		<li>
			Which accounts reported a post or reply, until an admin or a moderator has looked at it, so
			that three reports mean three people. Whoever wrote it never sees who.
		</li>
	</ul>
	<p>
		Others see your username and profile icon beside what you write. A post and its replies are
		deleted two years after the last reply. Deleting your own post deletes its words at once, and
		from Cloudflare's own history of our storage within 30 days. Replies other people wrote under it
		stay, under "Deleted post". A report keeps its copy as long as other reports are kept.
	</p>
	<p>
		When three people report a post or reply as harmful, only its writer, the admins and the
		moderators see it until one of them has looked at it. A person decides whether it comes back.
		They can also delete a post, and we tell its writer why.
	</p>
	<p>
		"Download my data" on the <a href={resolve('/account')}>Account</a> page holds what you wrote there.
		Deleting your account deletes all of it. If something you wrote was reported, the report keeps its
		copy of the words but stops naming your account.
	</p>
</PageSection>

<style>
	p,
	ul {
		margin: 0;
	}
	li + li {
		margin-top: var(--space-2);
	}
</style>
