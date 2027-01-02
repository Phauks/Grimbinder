<!-- The Privacy policy's part on accounts: what one holds, where it is kept and how it goes. -->
<script lang="ts">
	import SupportEmail from '#lib/features/about/SupportEmail.svelte';
	import { ADULT_AGE, AGES } from '#lib/core/ages.ts';
	import { SWEEP_DAYS } from '#lib/core/protocol/account/unused-accounts.ts';
	import { RATING_NEEDS } from '#lib/core/feedback/index.ts';
	import { MIN_SHARING } from '#lib/core/workshop/workshop-achievements.ts';
	import { BRAND } from '#lib/core/brand.ts';
	import { resolve } from '$app/paths';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
</script>

<PageSection title="Accounts (optional)">
	<p>
		Signing in is optional. Without an account you can still run games and join a room by its code;
		public games, friends, groups, the forum and publishing need one. When you sign in, we store, in
		Cloudflare Durable Object storage (pictures and sounds in Cloudflare R2, under your account):
	</p>
	<ul>
		<li>Your email address.</li>
		<li>
			Which version of this policy you accepted, and when. Accepting it also says you are
			{AGES.account} or over.
		</li>
		<li>
			When you said you are {ADULT_AGE} or over, if you did. The app asks once, before the first thing
			that needs it, such as a public game. You can also say it, or take it back, in your Profile or in
			Account.
		</li>
		<li>
			Your sign-in sessions: a random token, stored only as a hash, with a short device description
			such as "Chrome on Android", the rough place it was last used from (the city and country
			Cloudflare estimates from your IP address; the address itself is not kept), and when the
			session was created and last used. A session ends when you sign out, after 180 days unused, or
			a year after you signed in. "Keep me signed in" keeps you signed in on that device; without
			it, the session ends when the browser closes, or after 12 hours unused.
		</li>
		<li>
			Up to five accounts can stay signed in on a browser. Anyone who can use it can see their email
			addresses and switch between them without signing in again. What each account keeps there
			stays on the device, also after you sign out of it, and its notifications keep arriving until
			you sign out of it.
		</li>
		<li>
			Your password, which you choose when you make your account (older accounts may have none, and
			a sign-in code always works). It is stored only as a salted PBKDF2-SHA256 hash, never as the
			password itself. After 10 wrong passwords for one address in an hour, that address has to wait
			or use a code.
		</li>
		<li>
			Your username, and the ones you changed it from. An old username stays yours for 90 days, so
			nobody else can take it and pass for you, and then it is forgotten. We keep at most five.
		</li>
		<li>
			Your profile icon, if you choose one: only the id of an official character (such as "imp"),
			never an image.
		</li>
		<li>
			Pro an admin gave you free, to thank you for helping the app: until when, what it thanks you
			for and the date. It shows on your Account page. We delete it when an admin takes it back, or
			within {SWEEP_DAYS} days after it ends. The log of what admins did has it too, for a year.
		</li>
		<li>
			Codes you use, such as one on a card we handed out: which code, when, what it gave you, and
			whether an admin has handed over anything you had to collect. Admins see your username beside
			it. So that nobody uses a code twice, we also keep a scrambled form of your email address and
			account that works for that code alone. We delete who used a code a year after they used it,
			and the scrambled form a year after the code stops working. Deleting your account removes
			both. Pro, storage or a word by your name that a code gave you stays listed in your account,
			also after it ends. Others see the word only if you choose to show it.
		</li>
		<li>
			Your scripts: every script you add while signed in, and, if you choose to when you first sign
			in on a device, the scripts already in its Recent list. Every device you sign in on keeps them
			in step; you can remove them on the Account page, or stop a device syncing them in Settings,
			Data.
		</li>
		<li>
			Your Library's folders, tags and the names you give items there, and your character
			collections, including the first time you sign in on a device. Every device you sign in on
			keeps them in step; you can stop a device syncing either in Settings, Data.
		</li>
		<li>
			Players' feedback on games you told: when a player sends a rating, accolades or a comment
			after a game in a live room, the room keeps a copy on the account of each signed-in
			Storyteller of that game. It holds the player's name and seat only if they turned Anonymous
			off, never their account. If you let an app read it with an API key, the app gets the stars,
			accolades and comment, never the player's name. Deleting the game on a device removes it from
			your account; you can stop a device syncing it in Settings, Data.
		</li>
		<li>
			The games you save on a device you sign in on, being played or ended: the whole game and its
			history, with the names you gave the players, your notes in it, how it ended, and the link and
			delete key of a recap or result you shared. Also your campaigns, and the records of games
			played without a board and of games you joined as a player: the script, the Storyteller's
			name, who won, your character and team, the other players' names and, once the grimoire is
			shared, their teams, and what achievements ask about: how many people played, which characters
			were in the game, and whether it came down to the last three players. Players you were in a
			game with keep the name you used in the same way, even if you delete your account. Only you
			can open them, and an app you give an API key for Game history can read a short list of the
			games you joined, without other people's names. Every device you sign in on keeps them in
			step; the first time, you choose whether the games already there are added. Deleting a game
			removes it from your account; you can stop a device syncing them in Settings, Data.
		</li>
		<li>
			The rest of your Library: the characters, info tokens and rooms you make, the info token sets,
			achievements, backgrounds, laurels, themes, connectors and converters you add, and which of
			these came from the Workshop.
		</li>
		<li>
			Your pictures and sounds: the art packs, sound packs and nomination clocks you add, the
			backgrounds you choose for a game or every game, your own picture for your seat with the whole
			picture it was cut from, and your QR code picture. Only you can open them, but for the copies
			a live room gets, as above.
		</li>
		<li>
			The cards and tokens of a game you download for Tabletop Simulator, as pictures with the
			game's own names and words. Tabletop Simulator loads them from links nobody can guess and that
			don't say whose they are, but anyone who has the file or a link can see them. We keep them
			until you delete them, with the trash can where you download a game, or delete your account.
			Tabletop Simulator can also save copies on the computers of people who open the table, and we
			can't delete those. We keep your account's id with each picture, so an admin can find who put
			it online.
		</li>
		<li>
			The notes you write as a player, one set for each game you play in a room, or for each script
			outside one, with whatever you write in them, such as other players' names. Only you can open
			them, unless you let spectators who follow you see the ones from that game.
		</li>
		<li>
			Your Profile, who may see it, and choices about you: your pronouns, flags with the date you
			chose them, tag-line, details, links to your pages on other sites and what else you say about
			yourself there, your character token, name colour, laurel and the achievements you show, your
			print and sheet settings, language, starred games, and whether the Storyteller's sounds play
			on your devices.
		</li>
		<li>
			You can stop a device syncing any of these in Settings, Data, and deleting one on a device
			removes it from your account.
		</li>
		<li>
			Script ratings are public: when players rate a game told by a signed-in Storyteller, the
			ratings and accolade counts of players in a seat are added to that script's rating, which
			anyone can see in the script's details. Only the numbers are kept, under a code made from the
			script's name and author; never a comment, a name or an account.
		</li>
		<li>
			How players rated you as a Storyteller: after a game, each signed-in player in a seat can give
			you stars and accolades. Your account keeps them with the game and a code made from both
			accounts, which tells us that two ratings came from the same person. We never show anyone the
			code or whose it is, and your download leaves it out. You see each rating with its game, but
			not who gave it unless they turned Anonymous off, though in a small group you might guess. We
			delete a rating within
			{SWEEP_DAYS} days after it turns two years old. Nobody else sees your rating unless you turn on
			"Show my Storyteller rating" in your Profile, which is for people {AGES['storyteller-rating']} or
			over. Then anyone can see your average, how many players and games it is from, and the accolades,
			on your profile page and your public games, once
			{RATING_NEEDS.players} players have given {RATING_NEEDS.ratings} ratings over {RATING_NEEDS.games}
			games. Comments are never part of it. Turning it off hides it at once, and deleting your account
			deletes every rating you were given.
		</li>
		<li>
			Ratings you give as a player: if you are signed in and in a seat, your stars and accolades
			count towards that Storyteller's rating as above. They see them with the game, and your name
			only if you turned Anonymous off, though in a small group they might guess. They stay after
			you delete your account. We then keep nothing with them that says which account gave them, so
			ask us before deleting it if you want them removed. A Storyteller can let an app read your
			stars, accolades and comment with an API key, never your name. A comment can still show who
			wrote it.
		</li>
		<li>
			What you publish in the Workshop is public unless you share it privately: the game, game mode,
			special rule, script or character, its name, description, tags and notes, each version you
			publish, its download and favourite counts, and your username as its author. Anyone can find
			it in Search and download it. An item for people with its link, or only for people you add, is
			in no list, and opens for them, for anyone you gave its beta code, and for our admins. Who you
			add and what they may do are kept with the item, as are its beta code and how often it was
			entered, but not who entered it. Each version names who published it. People you invite to
			work on an item, or to publish as your account, are kept with it, and an item's page names
			those who accepted. The people you credit on an item, and any links you add for them, are
			public too. Credits on a character or a sound are also in the file people download. If someone
			credited you and you want your name taken off, report the item or write to <SupportEmail />,
			with or without an account. If someone credits your username, the item keeps your account with
			the credit. Your name shows and links to your profile only after you accept, and you can
			remove the link or your name at any time. If you do, the item keeps a code made from your
			account, or your name on a list nobody is shown, only so that it can't be added again. Your
			favourites are kept on your account and only their count is shown. The creators you follow are
			kept too, and nobody else sees them, the creators included. A review, issue or reply you write
			there is public too, with your username and its date; you can delete what you wrote at any
			time. Apps can read public issues too, and we can't delete what an app has already copied.
			Taking an item down, or deleting your account, removes it and every version of it from the
			Workshop straight away, and its files within 30 days.
		</li>
		<li>
			Events you suggest for the Events page: the name, words, dates, venue, city, price, age rule,
			website, links and pictures. While one waits, admins see it with your username, and nobody
			else does. If we edit it, we ask you to approve the changes, and it isn't posted until you do.
			Once it's posted, everyone can see it, signed in or not. We then stop keeping who suggested
			it, so it stays if you delete your account, and we can't ask you about later corrections. If
			we don't add it, we delete it. Either way your account keeps a notice that says so until you
			close it. One that waits is deleted after 90 days, or when the event is over, or with your
			account. Events and their pictures are deleted within a week of the event ending. The app
			doesn't ask or keep who is going. To have an event changed or taken down, report it or write
			to <SupportEmail />, with or without an account.
		</li>
		<li>
			When people work on a Workshop item together, its unpublished draft is kept on our server.
			Everyone who works on the item, its author's team included, sees the draft and each other's
			changes as they are typed. While you have it open, they also see your username, your name's
			colour, your picture and which part you are in. That is gone when you leave. The draft doesn't
			keep who wrote what. Our admins see a draft only when someone reports it. It is deleted with
			the item, or with its author's account. If you stop working on the item, you can't open the
			draft any more, and what you wrote in it stays.
		</li>
		<li>
			If you turn on Count my achievements, when you did and which achievements you have in each
			public Workshop set, without games or when you earned them. Only percentages are shown, once {MIN_SHARING}
			people share theirs. Turning it off deletes it.
		</li>
		<li>
			Your settings: theme, fonts, icons, board, token, Storyteller and sound settings, from the
			first device you sign in on. Sizes, such as text and token sizes, stay on each device. You can
			stop a device syncing them in Settings, Data.
		</li>
		<li>
			API keys you make, which let another app use your account: each key's name, what it may do,
			any Workshop items and network addresses you limit it to, when it was made, starts and ends,
			and when it was last used. An app with your key gets what the key covers. That can include
			other people's details: the usernames of the people going to a scheduled game, waiting for a
			seat or who might go and, only if you choose them, your friends' usernames, your friend
			requests and the feedback players sent you, without their names. If you choose it, the app can
			also write Workshop issues and replies under your username. The key itself is stored only as a
			hash. Revoking a key deletes it.
		</li>
		<li>
			Webhooks you set up: the address, what you want to hear about, a secret stored so we can sign
			what we send, and whether the last one arrived, which we keep for 30 days. We send that
			address what changed and its id, never names or what anyone wrote. Deleting the webhook
			deletes all of this, though its address can stay in our logs for up to 7 days.
		</li>
	</ul>
	<p>
		Your browser keeps the session in a cookie that is sent only to our server and read only when
		you sign in or use your account; it is not used for tracking. Sign-in codes are kept as hashes
		and expire after 10 minutes, and one email address can be sent at most 5 codes an hour. Sign-in
		requests are limited per network address using Cloudflare's rate limiter; we do not store the
		address. Checking a code is limited in the same way. The <a href={resolve('/account')}
			>Account</a
		> page lets you download a copy of everything your account holds, or delete the account. Deleting
		it also removes your friends, messages, what you wrote in slow games, rulings, forum posts, group
		memberships, scheduled games, Workshop items, the reports you sent, the recordings made with your
		Pro plan, and what was recorded of you while you were signed in. All of it is gone from the app immediately
		and from our copies within 30 days (below). A report about a Workshop item or harmful content stays
		until we have dealt with it, with nothing left in it that says who sent it.
	</p>
	<p>
		An account nobody has used for two years is deleted, with everything in it. We email you 30 days
		before, and signing in once keeps it. An account with items in the Workshop stays, because other
		people use them.
	</p>
	<p>
		To look after the service, the site's admins can see a list of every account. For each one they
		see its email address, username, whether it has a password, how many devices are signed in and
		when it was made and last used, never its scripts or games. They can sign it out of every
		device, remove a username that breaks the rules, or delete the account when you ask them to.
	</p>
	<p>
		So we can see what the service costs and stop abuse, we also keep a few numbers for each account
		and month: how many rooms you opened and how much call data they used, how much you store, how
		many times you asked the Helper, how many emails we sent you, and how often a sign-in failed or
		a limit stopped you. They don't say what you did, who was with you or where you were. To work
		out the call data, we keep the ids of the call connections in your rooms for a week at most.
		Admins see the numbers with a rough cost, and a mark if a number is unusual or people reported
		you. We note which marks an admin has checked, and how much there was then. A person decides
		what happens then, never the app alone. Each month's numbers are deleted after six months, or
		with your account. "Download my data" holds them.
	</p>
	<p>
		When you sign in, we email a one-time sign-in code and link to the address you entered, sent
		from {BRAND.signInEmail} through Cloudflare Email Service. We also email a code when you change your
		email address or confirm a big change to your account, a notice when your address changes, a warning
		before we delete an account nobody uses, and the reason if we suspend or delete your account. Admins
		also get an email when a private report arrives, when an admin key is made or changed, when a code
		they hand out is used up, and, so that a stolen admin account is noticed, when an admin deletes an
		account or a group (with its id and the day it is erased), reaches the limit on deletions, restores
		a copy, replaces or resets 2-Factor Authentication or signs another admin out, when a moderator reaches
		the limit on suspensions, and when someone's role changes. We send no other email.
	</p>
</PageSection>
