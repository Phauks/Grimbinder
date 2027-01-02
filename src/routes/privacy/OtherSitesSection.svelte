<!-- The Privacy policy's part on the other sites that the app loads things from. -->
<script lang="ts">
	import PageSection from '#lib/ui/layout/PageSection.svelte';
</script>

<PageSection title="Other sites the app contacts">
	<ul>
		<li>
			<strong>Have I Been Pwned.</strong> When you set a password, our server checks it against passwords
			that leaked from other sites. It sends 5 of the 40 characters of a scrambled form of it, never the
			password, and nothing about you.
		</li>
		<li>
			<strong>Connectors from the Workshop.</strong> A connector you add reads scripts from the site its
			page names. Our server asks that site and keeps the answer for up to an hour. If the connector searches
			the site, your search words and filters are sent too, and they appear in our request logs. The site
			sees our server, not you.
		</li>
		<li>
			<strong>The BotC Homebrew Wiki.</strong> When you add characters from it in the Script builder,
			our server reads botchomebrew.wiki and keeps the answers for up to a day. The site sees our server,
			not you, and nothing about you is sent.
		</li>
		<li>
			<strong>A link you load a script from.</strong> "Load from a link" downloads the script straight
			from the site you name (without cookies), so that site sees your request like any page visit (links
			to the sites of connectors go through our server instead, as above). Pasted and uploaded scripts
			never leave your device unless you share them.
		</li>
		<li>
			<strong>Homebrew images and script logos.</strong> A homebrew script's character images, and a script's
			logo or background, load from the sites the script names (logos without telling that site which
			page asked), which see your request like any page visit. The three base editions' logos come with
			the app.
		</li>
		<li>
			<strong>Tables from Tabletop Simulator.</strong> If you paste a Steam Workshop link, our server
			asks Steam about that item, and Steam sees our server, not you. Your browser then loads the game's
			picture and file straight from Steam, which sees your request like any page visit. If you choose
			Tabletop Simulator's folder instead, the app reads the games in it on your device, and nothing is
			sent to us. When you import a table, its cards load straight from the sites the table names, often
			Steam's, so those sites see your request like any page visit. A few sites show their pictures but
			don't let your browser copy them. If you're signed in, our server asks those sites for them and
			passes them on without keeping them. They see our server as well as you, and a picture's address
			can stay in our logs for up to 7 days. We don't get the table's file. The draft you make from it,
			with small copies of its pictures, is saved like your other drafts. If you choose "Open on table",
			your device copies the table's pieces and pictures to your room, so everyone there loads them from
			our server and not from those sites. If the table has scripts and you let them run, they run on
			your device only. While they run, your device is sent every card, the ones in other people's hands
			too, because scripts work on every piece, and everyone at the table is told so. The buttons and
			messages they make go to your room, but the scripts themselves aren't sent. What people press, or
			write in the scripts' boxes, goes to your device, and the scripts can show it to everyone. Your
			device keeps the file of the last table with scripts you imported, and what its scripts save, so
			they can run again. The copies are deleted when you put the table away or open another one, and
			with the room.
		</li>
		<li>
			<strong>GitHub.</strong> If the app fails to start, its error screen links to GitHub's list of issue
			forms on github.com instead of the report form. Nothing is sent until you submit a form there, under
			your GitHub account.
		</li>
		<li>
			<strong>GitHub's public API.</strong> When an update is ready, the update card may ask api.github.com
			which changes it brings, sending only the two version numbers (commit ids). It sends no game data,
			settings or account details.
		</li>
	</ul>
</PageSection>
