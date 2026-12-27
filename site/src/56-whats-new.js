  // ---- what's new in each update: once after it comes out (for those who had the app before), and from Settings or
  // the version in the status bar any time
  const NEWS = [
    [276, 'December 27: Every matchup on a champion’s page', [
      'Open a champion from Stats or the tier list: all its lane opponents are on one map. Further right it wins more, further up it’s ahead at 10 minutes. In a small window it’s a list from hard to easy.',
      'Click one for its win rate and gold, the runes people take against it, your own games against it, and your note, which you write right there.',
      'Under it, a line from early to late with the champions of that role, and what high elo and you take, now in pictures.',
      'The list of your matchup notes and “Against your lane opponents” are gone from the page: both are on the map now.',
    ]],
    [275, 'December 27: Friends and open rooms change the moment they do', [
      'A friend’s green dot now comes on when they open Premade and goes off when they close it, instead of up to a minute and a half later. The Open voice rooms list changes by itself the moment a room opens, fills or closes.',
      'Both work once our new server file is up; until then it’s as before. The server then has far less to do, so it should no longer run out of its free day in the evening and take voice rooms with it.',
    ]],
    [274, 'December 27: Matchups in gold, and no more waiting for our server', [
      'League’s numbers are now counted on GitHub, from Emerald up to Challenger, and Premade reads them from there. The pick helper, tier list, runes, builds and champion pages keep working when our server is down, and no longer use up its free day.',
      'Matchups is now for winning lane. Each champion’s number is its gold lead at 10 minutes over their laner, like +220, or over the 10 picked most there while theirs isn’t picked. For an ADC or a support it counts both of you, so the Bot lane first switch is gone.',
      'Balanced is for winning the game: win rate, games against their laner, what your team lacks, and your own games. How a champion does with a certain teammate is gone from both lists: on 35,000 real games it was luck.',
      'When both teams are in and it’s clear, champ select says who wins early and who wins after 30 minutes.',
      'Below Master the pick helper goes by Emerald and Diamond games. The box beside a teammate’s card shows only for your duo, by your own games together.',
      'The lane bar in the pick helper’s top 3 is grey again, with only the lead coloured. Since December 4 all of it was red.',
      'Remote help always shows your friend’s name. Now and then it said “Your friend” instead.',
    ]],
    [273, 'December 27: Premade says why it closed, and small fixes', [
      'When Premade ends without you closing it, the next start writes in its log whether it crashed or something else ended it. Nothing is sent anywhere: Settings, App, Copy connection log has it. It needs the app’s update, 1.60.',
      'Unplug the speaker you picked and voice moves to the default one, then goes back by itself when you plug it in again. Before, Premade forgot your pick.',
      '“Voice chat needs a microphone” now shows only when it’s really about your mic.',
      'The first time Premade reads your League friends, Profile’s Friend filter lists them right away.',
      'Past sessions and room chat, hidden since November, are no longer saved on your PC, and what’s left of them goes after 30 days. The hidden link downloader and file converter are gone from the app.',
    ]],
    [272, 'December 27: The pick helper and tier list stay good after a new patch', [
      'A champion’s win rate now starts from last patch’s and moves as new games come in, instead of starting over at 50%. That goes for the pick helper, bans, squad picks and tier list, so their first days are no longer mostly luck. The tier list shows that win rate; point at it for the games behind it.',
      'Fewer lucky numbers: Best win rate says about how often a build wins, the rising and falling arrows and Wins more need clearer proof, and a tip about an item against their champion needs 15 games.',
    ]],
    [271, 'December 26: Aion 2 Season 2 classes and Daevanion', [
      'The Aion 2 tracker knows the Brawler: its own class guide with three builds, all its Daevanion boards, and its colour on the DPS meter.',
      'Every class guide shows the new Marchutan board with a numbered path to its Weapon Damage Boost corners, and a character that opened it gets its next node there.',
      'Every build has six stigmas for the new sixth slot. The main builds use the ones strong level 45 characters wear now, read from NC’s character pages; Gladiator’s skills are now Game8’s own list.',
    ]],
    [270, 'December 26: Champion numbers stay on your PC for 12 hours', [
      'Premade now keeps our server’s high elo numbers for each champion on your PC for up to 12 hours, also after a restart. Before, Pregame asked for all of them again every 10 minutes while it was open, which used up our server’s free day by the evening and took voice rooms down with it.',
    ]],
    [269, 'December 26: Rooms keep working when our server is down', [
      'When our server is down, creating or joining a room uses a backup server instead of “Could not reach the voice server”, and a room you’re already in moves there too. It goes back by itself once our server answers. Everyone needs this update. On the backup, send friends the code or invite link: the room isn’t in Open voice rooms. Hidden rooms and rooms with a password still need our server.',
    ]],
    [268, 'December 22: No more +0.0 when our server is down', [
      'In champ select, when our server stops answering, the pick helper now says so instead of ranking every champion +0.0 from the numbers it had before. It comes back by itself once our server answers again.',
    ]],
    [267, 'December 21: ARAM: Mayhem augments are back', [
      'DeepARAM changed its champion pages again, so Mayhem augment cards showed no tiers or pick rates. They’re back for patch 26.24. DeepARAM no longer gives a champion’s augments a DeepScore, only a tier, so each card’s bar now shows its tier and the card says its pick rate.',
    ]],
    [266, 'December 12: Valorant clips', [
      'Playing Valorant with Premade open? Press the clip key (Ctrl+Shift+K) or say “Premade, clip that” in a match, and the last part of your screen saves as a clip, even with Clip anywhere off. Valorant clips get their own Valorant page in the menu, under Aion 2, a row each time you play. The page shows only on a PC where Valorant has run. It needs the app’s update, 1.59.',
    ]],
    [265, 'December 12: The pick helper says why it’s missing', [
      'In champ select, when the pick helper can’t show (our server’s high elo numbers haven’t loaded yet or it didn’t answer), the Picks tab now says so instead of showing only the bans. Premade’s log notes when our server stops answering.',
    ]],
    [264, 'December 4: Matchups ranks by the draft alone', [
      'In champ select, Matchups no longer counts your games with your duo. They counted in every role, at twice the size of your own games, so the champions you play the most topped the list.',
      'Balanced still counts your own games and your games with your duo, but only for your own role and only the games you played in it. On a teammate’s role, their list no longer counts your games.',
      'Every champion in the draft rows now shows the same number as in its role’s list, not just yours. What your team lacks now counts your champion when you look at a teammate’s role.',
      'Bans for you ranks the strongest champions in your role by the pick helper’s own number, so one with a lucky few high elo games (like Rammus with 20 wins in 28) no longer comes first.',
    ]],
    [263, 'December 3: Refresh on every profile, and a new Live game', [
      'Every League profile has a Refresh button next to the three dots, yours and anyone you look up. On yours with League open it asks League right away. Otherwise it asks Riot again, so a game they just finished shows up.',
      'The Voice room button is gone from profiles. Rooms is still in the sidebar.',
      'Live game shows both teams side by side: champion art, runes, spells, rank with its emblem, the season win rate and one of Riot’s tags like Hot streak. Each team shows its average rank, and the favored team says by how much.',
      'Don’t want it? Turn Show off at the right of Live game. It stays off on every profile until you turn it back on.',
    ]],
    [262, 'December 3: timers from chat pings', [
      'When you or a teammate pings an enemy’s spell in chat, like “Teemo used Flash” or “Lulu used R - Wild Growth”, that timer starts on your enemy spell strip by itself, counted from the time on the chat line, and on Premade friends’ strips in your game.',
      'Its letter is blue: the first letter of who pinged it. Hover it to see who and when, and click it to turn it off for everyone.',
      'Only the first ping counts. Spam, old lines that show again when you open chat, and timers already running (Auto enemy Flash’s too) change nothing.',
      'Turn it on in Settings, Overlay, In game, under Enemy spell strip. Each line it reads is saved under Flash marks, so your next games can tune it.',
    ]],
    [261, 'December 2: Stats counts every game Riot keeps', [
      'League’s client only ever gave Premade your last 20 games. Premade now loads every game Riot keeps for each of your accounts, about 2 years back, in the background while it’s open, and keeps them on your PC. It stops in champ select and games, and after the first load it only asks for your new games.',
      'Stats opens on All, with a This season button (since the January rank reset), and says how many games and from when. While the first load runs, a line shows how far it got.',
      'When you win, Highlights, Your champions, In your lane and on your team, With your friends, your collection and the recap follow the switch.',
      'The pick helper and the other helpers count your last 100 games again, and Show more games on Profile shows the loaded games first.',
    ]],
    [260, 'December 1: the pick helper’s Meta tab is gone', [
      'In champ select, the pick helper ranks by Matchups or Balanced. Meta ranked champions only by their high elo win rate in your role, whatever the draft. Matchups ranks by how each champion does in high elo games with your team and against theirs, plus what your team lacks and your games with your duo. If you had Meta picked, you’re on Matchups now.',
    ]],
    [259, 'November 30: Just League skips the rooms setup at start', [
      'With Just League on, Premade no longer asks our server for rooms’ relay passwords each time it starts. It asks only when you join a room. Nothing else from Rooms, Aion 2 or RE4 was running for Just League: their code only runs once you open them.',
    ]],
    [258, 'November 30: faded faces go when the enemy shows up', [
      'An enemy’s faded face could stay on your minimap while they were plainly on it somewhere else. Premade only counted a red icon as theirs on a sure match two frames in a row, and an icon half under a teammate’s, under a ping or there for a moment often isn’t one.',
      'Now a red icon that’s likely them takes their faded face off until Premade is sure where they are again. On one of your recorded games, faces stayed up over an enemy who was on the minimap for 12 seconds in all; now 3. The callouts still wait for a sure match.',
    ]],
    [257, 'November 30: auto enemy Flash names the enemy more often', [
      'Your marks showed it spotted enemy Flashes well but could seldom tell whose. It now also looks at where the light was on your screen and which enemy icon was there on the minimap, so more Flashes start their timer by themselves instead of asking.',
    ]],
    [256, 'November 30: the Runes tab works on an account with no free rune page', [
      'On an account with no rune page free, League said no to every page Premade made: the one when you lock in and the ones you tap in the Runes tab. League’s own champ select makes a new page for each game there, so now Premade asks League for a page for that game only.',
      'If League still says no, the note saying so is at the top of the Runes tab. It used to sit under the rune editor, which hides while League has no page for you, so a tap seemed to do nothing.',
    ]],
    [255, 'November 30: the spell strip takes your clicks all game', [
      'With the app update (1.58), a click on the enemy spell strip works for the whole game. The overlay saw your mouse over the strip through a Windows mouse hook, and Windows can switch such a hook off for good when the app is busy for a moment; after that your clicks went through to League. The app now checks where your mouse is itself, 33 times a second, and only while the overlay has something to point at.',
      'The same goes for the What to buy pills, the names and stats on everyone’s rank, and the Scoreboard button after a game.',
    ]],
    [254, 'November 30: the pick helper stops pushing one champion', [
      'Your own games on a champion now count only in the role you’re picking for, and half as much as before: 3 points at most instead of 6. Games with a champion in the jungle no longer make it your best top or middle too, and having played it 10 times no longer outweighs the whole draft. A champion new to you still counts −5.',
      'So your lane, their picks and your team decide between the champions you play again, instead of the one you played most lately.',
    ]],
    [253, 'November 28: lucky games count less in the pick helper', [
      'The pick helper’s numbers now count a part only as much as its games can show. In our server’s games, teammates and enemies in other lanes turned out to be mostly luck, lane matchups real but needing about 250 games, and champions’ win rates this patch about 1 point apart once luck is taken out. A few lucky games with Zac used to add 7.6 points to Gwen; now they add almost nothing.',
      'So the numbers are smaller and closer, the lane matchup and your own games decide most of them, and every part that counts is listed when you hold the mouse on a champion.',
    ]],
    [252, 'November 28: skip through clips with the arrows', [
      'In the clip player, Left and Right skip 5 seconds back or forward, in full screen too. Full screen’s timeline has a round handle now, and you can grab it a little above or below the line, then drag through the video.',
    ]],
    [251, 'November 28: one number for your champion', [
      'In champ select, your champion in the draft rows now shows the same number as in the list under them. The rows showed only its score in the draft, while the list also counts your own games on it, your games with your duo, what your team lacks and the Meta, Balanced or Matchups tab, so one Gwen said −4.8 on top and −1.8 below. Your team’s total adds up the numbers you see. Teammates and the other team keep the draft’s score, as the list is yours.',
    ]],
    [250, 'November 27: a still screen says so', [
      'A friend’s screen tile now says “their screen is still” when nothing on it moves, like League’s loading screen or a page they’re reading. A still screen sends only a frame or two a second, so it showed “1 fps” and looked broken. When their upload or their PC holds a moving screen back, the tile still says that instead.',
    ]],
    [248, 'November 27: Ask Premade', [
      'In a game, say “Premade” and a word, like “Premade, when’s Dragon?”, and hear the answer out loud in your callouts’ voice, even while you’re muted: Dragon, Baron, Herald, their Flash, their ults, jungler, buy, winning, lane or dead. Nothing new on your screen.',
      'Only what Premade already shows, and when it doesn’t know it says so, like “No Flash timers running”. Settings, Callouts, Ask Premade: off until you tick it, and Test says one now.',
    ]],
    [247, 'November 27: your squad goal in the game', [
      'In a game with your squad, the goal joins the game plan’s line on League’s loading screen: “Squad goal: no two of us die to one gank before 14:00”.',
      'After the game, the report’s Game plan card gets a row for it: what happened (“You and Twitch died to their Lee Sin at 8:12”) with Done or Missed, and this week’s blocks.',
      'On Monday the Squad page shows how last week’s goal went: the week before against last week, and your win rate together (“54%, was 45%: +9 points”).',
      'One goal for the whole squad: in your first game together each week, your Premades share their goals and all keep the one picked from the most games.',
    ]],
    [246, 'November 27: your squad’s goal this week', [
      'Every Monday, Premade looks at last week’s games with your squad (Summoner’s Rift with a friend from Your squad on your team) and picks the one habit that cost you the most games: two of you dying to one gank before 14:00, dying alone after 20:00, dying in the minute before their objective, or fighting for one with 2 or fewer ults up. That becomes your goal for the week, like “No two of us die to one gank before 14:00”.',
      'The Squad page shows it at the top with how often it happened (“in 7 of 10 losses, and 2 of 12 wins”), a block for each game together this week (green when you kept it), and your 3 worst moments with it, cut from your match videos and kept as clips. A habit needs 3 losses and to show 15 points more often in losses than in wins, so some weeks there’s no goal, never a filler.',
      'Settings, Champ select: Squad coach, on to start with.',
    ]],
    [245, 'November 27: your game plan, checked', [
      'A minute before the objective your game plan names, its words join the fight check line at the top of your screen: “Dragon in 1:00. Plan: fight for first Dragon. Their Flash 1 of 5 down”. Still one line, and nothing new out loud.',
      'After the game, the report has a Game plan card: each part with what happened (“The game lasted 34:10”, “They took it at 5:20”) and Done or Missed.',
      'The Squad page shows how your plan works: “Plan followed: you won 6 of 7” and “Plan missed: you won 3 of 9”. A game counts as followed when 2 of its 3 parts are Done.',
    ]],
    [244, 'November 27: your game plan', [
      'Playing with friends from your League lobby? Premade reads League’s timeline of your games together while you’re not playing and turns them into a game plan: when you win (“You win late games: play safe early, Baron after 25”), what to fight for (“Fight for first Dragon: group bot before 5:00”) and who to play around (“Play around Twitch”), each with your wins and losses in those games.',
      'It shows in champ select once all 5 have locked in (in Squad comp’s card when you have a squad) and as one line on the loading screen, between your team and the matchup line. It needs 20 games together, and a part shows only when it really makes a difference. Each friend’s Premade makes its own; nothing is sent.',
      'Settings, Champ select: Game plan, on to start with.',
    ]],
    [243, 'November 27: the fight check', [
      'A minute before Dragon, the Herald and Baron, the line at the top of your screen says for 8 seconds: “Dragon in 1:00. Ults 2 of 5 up, their Flash 2 of 5 down”. In every Summoner’s Rift game, friends or not.',
      'Ults up are the green dots League shows above your teammates’ portraits, read from your screen, plus your own R; their Flash down are the Flash timers on your enemy spell strip. Read out only with Read them out loud.',
      'On by itself; Settings, Callouts, From the game, Fight check turns it off.',
    ]],
    [242, 'November 27: your squad on the strip', [
      'With Auto enemy Flash on, an enemy Flash it catches also starts on the strips of your Premade friends in the game, with the gold A, and theirs come to yours. Turn a wrong one off and it goes off for everyone.',
      'Each friend in your game whose Premade reads their screen gets a row under the enemies on your strip: their face, their Flash and their ultimate, with the time left while it’s down. Your Premade sends yours the same way.',
      'With Teammates’ callouts on, say “Premade, group mid”, “Premade, go Dragon”, “Premade, back off” or “Premade, reset”: your face and the words show at the top of your friends’ overlays for 5 seconds. Never read out loud.',
    ]],
    [241, 'November 27: your lane report', [
      'With the lane box on, a game’s report has Your lane, 0:00 to 14:00 at the top of Laning: CS at 14:00 and the gold in your items against your lane opponent, the level 2 race, each of your deaths (when, who, where, and whether it was a gank) and your backs with the gold you had. Nothing pops up in the game.',
      'Stats, You has Your lane this week: your level 2 races won and lost, your CS at 14:00 against theirs on average, your deaths in lane and how many were ganks, and one line on what to work on.',
    ]],
    [240, 'November 27: your jungler coming', [
      'With the lane box showing and a minimap callout on, the box says when your own jungler walks toward you, like “Jarvan IV coming bot, about 6 s”, from their walk round the walls at their speed. Nothing while they farm near you, and nothing out loud.',
    ]],
    [239, 'November 27: a fuller Game page in your games', [
      'In a game, the Game page shows the build What to buy is on, in pictures: start, core in order, boots, later and your skill order, with how often it’s picked and won. Items you have are dimmed, and your next one has a bar your gold fills. Best win rate or Vs their team here switches the overlay too, and the other way round. Hover an item for why.',
      'Change it opens your build to edit, starting from the build shown. Once you change it, What to buy goes by Yours for that game.',
      'Below it: your lane (how high elo players do in your matchup, their gold and CS at 10 minutes, Riot’s tips and your notes), your team’s chance to win over the game with dragons, Herald and towers marked, and both teams side by side from each player’s last 20 games.',
    ]],
    [238, 'November 27: the lane box', [
      'For the first 14 minutes of a Summoner’s Rift game, My lane on the overlay is a box: everyone in your lane (bot: all four, mid and top: you and your lane opponent) with their level, Flash, the gold in their items and CS. At 14:00 it’s one line again.',
      'Under them, one line: “You hit 2 first: trade now” or “They hit 2 first: back off” (also at the top of the screen for 5 seconds), “Both went back: about 30 s till they’re in lane”, or who’s stronger, like “You’re stronger: level 5 vs 4, their Flash is down”.',
      'Settings, Overlay, In game: Lane box, on with My lane.',
    ]],
    [237, 'November 27: the gank clock', [
      'Settings, Callouts has a Gank clock: when their jungler drops off your minimap, a small box by League’s minimap says “Safe 12 s”, the soonest they could walk to you round the walls at their move speed, a second sooner while their Flash is up. It turns red under 5 seconds and says “Could be here” at 0.',
      'With Faded faces on, their jungler’s faded face gets a grey outline of everywhere they could have walked since you lost them.',
    ]],
    [236, 'November 27: less memory outside your games', [
      'With Clip anywhere on, “Premade, clip that” listens in League games and while a game or another app fills your screen, and for 5 minutes after. The rest of the time its speech recognition is no longer kept in memory, about 160 MB less on your desktop, in Discord or a browser. The clip key still saves a clip in any app.',
      'Saving a clip takes less memory for a moment: the seconds it’s cut from are no longer copied twice.',
    ]],
    [235, 'November 27: five League helpers', [
      'The game report’s Their jungler checks Premade’s jungler callouts against Riot’s copy of the game: “18 of 20 jungler calls matched”, with an orange ring for each that didn’t. Spots that keep missing wait 2 seconds longer before their call.',
      'In champ select, once both teams lock in, the draft verdict adds Dodge or stay? from your own saved drafts. Until 50 are saved it says how many. It never dodges for you.',
      'Stats, You has What wins for you: the habits that win you the most games, from your last 100 on Summoner’s Rift.',
      'Premade’s loading screen names their weak side when one lane clearly stands out, and outlines its cards.',
      'League’s window stuck? Fix it, on Pregame, restarts only League’s window. Your party and your place in the queue stay (app 1.57).',
    ]],
    [234, 'November 26: Premade is lighter while you play', [
      'In a game, Premade follows your champion on the minimap only while something uses it: a friend in your room, a callout or the live map. With none of those, it no longer reads your screen five times a second, and it looks for League’s surrender vote box once a second until one shows.',
      'While you share your screen, the filter that keeps Premade’s voices and Discord out of its sound runs only while a friend is listening. With nobody watching, or Share my screen’s sound off, it sleeps after 10 seconds and starts again the moment someone listens (app 1.56).',
      'Outside games, the app checks your keys 20 times a second instead of 66, unless you use push to talk, and its connection log looks for Riot’s apps every 5 minutes instead of every 30 seconds (app 1.56).',
    ]],
    [233, 'November 26: matches accepted with 3 seconds left', [
      'Accept matches for me waits until 3 seconds are left on the match found timer. Until then you can still accept or decline yourself, here, on your phone or in League, and Premade won’t accept over your Decline.',
    ]],
    [232, 'November 25: callouts name the right spot', [
      'Where the river meets top or bot lane is called top river or bot river now, not your or their jungle, so an enemy laner standing there no longer sets off an invade callout.',
      'A lane is called by its name even right by a camp: a jungler walking up top lane next to your gromp is in top lane, not at your gromp.',
      'Away from camps, a jungle callout says which half: “Vi in their top jungle”, “Vi in your bot jungle”.',
    ]],
    [231, 'November 25: only banned and picked champions greyed out', [
      'In champ select the pick helper greys out only banned and picked champions. Champions League won’t let you pick, like ones you don’t own, are left out of its list, as in League’s own grid and on your phone.',
    ]],
    [230, 'November 25: auto enemy Flash, if you want it', [
      'Off unless you turn it on (Settings, Overlay, In game, under Enemy spell strip): Premade watches your screen for enemy Flashes and starts their Flash on your strip by itself, for you only, with a gold A. Click it to take it off.',
      'After each game, a Flash check replays every Flash-like light it saw. Answer each with a click or keys 1 to 5, and it learns from your games.',
    ]],
    [229, 'November 24: Settings on League’s pages too', [
      'Settings is at the bottom of League’s list in the sidebar now as well, one click away on Profile, Pregame or Game, and the sidebar stays on League’s pages.',
    ]],
    [228, 'November 24: your next items on the overlay', [
      'All game, your next 3 items show as pictures under League’s score, the first with a bar your gold fills and a white ring once you can buy it. Two pills switch the build: Best win rate, where every game starts, and Vs their team, with the faces of the enemies an item is for. Yours shows up once you change your build. Hover an item for why.',
      'With Alt+X in a game, a panel beside everyone’s rank shows the whole build, your first levels and skill order, and Their team and Your team from their last 20 games: win rate, kills, deaths, assists, damage and front line.',
      'What to buy moved to Settings, Overlay, In game.',
    ]],
    [227, 'November 24: Game shows only what the overlay doesn’t', [
      'In a game, the Game page keeps your build to edit, your matchup notes and Mayhem’s augments. Everyone’s rank, the timers, the gold difference, your lane and the tips are gone from it: the overlay shows them.',
    ]],
    [226, 'November 24: your own loading screen background', [
      'Settings, Overlay, Loading screen has Background: keep it plain, pick any champion’s skin, or choose a picture of your own. It shows darkened behind everyone’s rank cards, on the loading screen and with Alt+X in a game. Your picture stays on your PC.',
    ]],
    [225, 'November 24: size the overlay in a game', [
      'Move it on my screen has a corner now: drag it to make the overlay bigger or smaller right on the League screen. Settings’ Size goes with it.',
    ]],
    [224, 'November 24: everyone’s last games on the loading screen', [
      'The loading screen cards, Alt+X and the Game page no longer say “Match history hidden” for players whose games League has. League’s client reads one player’s games at a time, about 10 seconds each as a game starts, and Premade gave up after 8. Now Premade asks one player at a time and again until League answers, so ranks show at once and each player’s last games fill in after.',
      'A player with no games says “No recent games”, and one League never answers for says “Match history didn’t load”.',
    ]],
    [223, 'November 24: your squad’s best comp', [
      'Squad has its own page, right after Profile: add up to 4 friends you play with, and Premade works out the best team comp you can play together from your games together, with 2 other comps.',
      'Plan it on the draft board puts the comp on Your team, each card showing who plays it. Click a friend’s card for their swaps that keep the comp; a ban or their pick moves them to their next best.',
      'In champ select each squad friend still choosing gets a plan in the role League gave them. Invite your squad in Pregame’s Invite friends asks the ones who are online.',
      'The old squad’s Call the squad, In 10 and Not tonight and its phone pings are gone, and so is the Squad at the foot of Profile’s friends column.',
    ]],
    [222, 'November 24: no banned champions in your picks', [
      'In champ select a banned champion is never suggested or shown as one you can pick. The pick helper, Bans for you, auto hover and the phone remote read both teams’ bans from League’s own ban lists too, and Premade asks League again what you can pick after every ban and pick.',
    ]],
    [221, 'November 24: your games with a friend', [
      'Profile’s Recent games has a Friend filter: pick one of your Friends you play with and only your games with them on your team show.',
    ]],
    [220, 'November 24: a smaller friends list', [
      'Friends you play with on Profile is smaller now: just their faces, each in a ring coloured by your win rate together. Click the arrow at its top for the whole list, and again to make it small. Premade remembers which you left it on.',
      'Pregame’s Invite friends rows keep your friends’ names and win rates in a smaller window too.',
    ]],
    [219, 'November 23: a new look at how you played', [
      'After a game the scoreboard is lane against lane: your laner facing theirs, one tag each, and an arrow to who won the lane. The gold difference is on top, with dragons, Barons, towers and big fights above it and your deaths on its line.',
      'Press yourself for Your game: rings for how many high elo games on your champion and role you beat, overall and in Fighting, Damage, Farming, Vision and Laning, with your best number, your biggest leak and a target for next game. Press a ring for its numbers, and where you rank among the 10 in this game.',
      'It replaces the How you played tab and the strip of numbers under your row. Turret plates are now your own, not your team’s. Everyone else’s side shows their rings too.',
    ]],
    [218, 'November 23: open a player’s profile from your game', [
      'Click a player’s name in a game’s report, on the Game page after a game or wherever a game opens, for their profile. The rest of their row still opens their extra numbers, Copy runes and Avoid.',
    ]],
    [217, 'November 23: tags stay inside the cards', [
      'On the loading screen and with Alt+X, a card’s 2 tags no longer spill past its edges. When they don’t fit side by side, the second goes under the first.',
    ]],
    [216, 'November 23: picks only for your role', [
      'The pick helper and Bans for you only suggest champions that play your role: the roles League lists for each champion (with League closed, a fifth of its high elo games or more). A few off-role games in high elo, like Katarina’s as an ADC, no longer count.',
      'The draft board and the tier list go by the same rule.',
    ]],
    [215, 'November 23: a new phone remote', [
      'The phone remote follows League on your PC one screen at a time, in your colours: Play, Finding a match, Match found, champ select and your game, with Chat and Settings in a menu along the bottom.',
      'Play from your phone: pick the game and your two roles, invite your League friends who are online, then Find match or Leave.',
      'Your League as pictures: your rank crests with your LP, today’s wins and losses, and your last 10 games as their champions.',
      'Champ select as League shows it, with Great and Good on the picks for you and the Runes tab’s pages to tap. In a game: the score, the objectives, your lane, their Flash and ultimates to time, and a tap on a face to call them missing.',
      'On your PC, the QR code sits under the Phone remote switch with Copy link, and New code asks first.',
    ]],
    [214, 'November 23: friends you play with', [
      'Profile has a column on the right with the League friends you played with this season, most games first, with your games together and your win rate with each.',
      'Click a friend for their profile. Point at one for Invite, Control their PC and Copy Riot ID. Room invites show at the top of it.',
      'Your squad is at the foot of the column now. The Friends page, Add a friend and the Premade code are gone.',
      'Pregame’s Invite friends rows look the same, with your win rate together.',
    ]],
    [213, 'November 23: a new Runes tab in champ select', [
      'The Runes tab is a list of pages to tap. Against your laner on top: what high elo players take on your champion against them, most taken first, with how many of those games won. Tap another enemy’s face to see theirs.',
      'A page that wins clearly more than the most taken one gets a Wins more tag (it needs 30 games each, so it’s not luck).',
      'Then the most taken page for your champion, your usual and Riot’s pick, and your own pages. A tap puts it on in League at once, with its spells (Flash on your key, never over spells you picked). The page that’s on has a check.',
      'Below, the rune editor shows big icons with names, what the picked rune does, and a card with any rune’s text when you rest on it. Save turns red once something changed.',
      'Our server now counts the runes taken in many more high elo games against each champion. Until it has enough, the tab uses the games it kept before.',
    ]],
    [212, 'November 23: only your version along the bottom', [
      'The status bar shows only your version. Your room’s connection and your tracking are in your room. On a phone it keeps your mic.',
      'Compact is gone, so the window no longer shrinks to a strip during a game.',
    ]],
    [211, 'November 23: a new clip editor', [
      'Opening a clip or a match video shows the editor straight away: the video, the timeline, then one row of tools (Cut, Speed, Shape, Text, Sound) with Reset and Save clip, and the picked tool’s options on one line under it.',
      'Type the cut’s start and end, or set them at the playhead with Start here and End here. On a match video the pictures zoom in around the cut, with a thin line for the whole match over them.',
      'Drag the picture inside its frame and drag your caption on the video. Speed plays at that speed right away, and Sound changes the saved clip’s volume.',
      'With the app update (1.54.0), Save clip is about 3 times faster and keeps full quality. It shows its % and keeps going if you close the window.',
      'The Clips page buttons have the same line icons. Watch the match is gone (click the match’s picture), and a match’s Show in folder and Bin are under ⋯.',
    ]],
    [210, 'November 23: ban ideas for your team', [
      'Your bans at the top of the draft board: its 3 ideas are what beats the team you’re building.',
      'Click an idea to ban it: it greys out everywhere and the next one moves up.',
      'Every slot is now a card with the champion’s art.',
      'Both laners filled: the matchup shows both champions side by side.',
    ]],
    [209, 'November 23: a cleaner Clips page', [
      'Game rows on the Clips page no longer show a line of highlight marks, and an opened game no longer lists a button for each highlight. They’re still on the timeline when you watch the match.',
    ]],
    [208, 'November 23: nothing on top of everyone’s rank', [
      'The box with the win chance and the enemy spell strip no longer covers the cards at the top, on the loading screen or with Alt+X. They come back when the cards go. Who’s talking and room chat still show.',
    ]],
    [207, 'November 23: one Settings page for everything', [
      'Settings has every setting, League’s too, in sections down the left: Overlay, Callouts, Champ select, Clips, Voice, League, Look and App. It opens on the one you used last.',
      'The overlay’s keys (Alt+V and Alt+X) are at the top of Settings, Overlay. Callouts have a section of their own, with the Dragon and Baron sound under Sound.',
      'Pregame, Clips and Rooms no longer have settings at the top or bottom: they’re in Settings, Champ select, Clips and Voice.',
      'Proximity voice and Overlay are gone from League’s list, and the League button opens Profile. In a room with League mode on, the live map, ready check, game modes, room games, customs and your tracking are under the room.',
      'Just League has no voice: no mic button, no game rooms and no mic test in setup. A friend’s invite link still opens their room, with your mic.',
    ]],
    [206, 'November 23: enemy cards as tall as your team’s', [
      'In champ select, the enemy team’s cards are now as tall as your teammates’ cards, so both sides match.',
    ]],
    [205, 'November 23: everyone’s rank as loading screen cards', [
      'Premade’s loading screen looks like League’s: a tall card for each player with their skin, runes, rank emblem and spells, then their rank, last 10 games, champion and role, and 2 tags. Smaller than before, with one tip line between the teams.',
      'Alt+X in a game shows the same cards at half size, about 720 by 510 pixels on a 1080p screen (the old board was 1173 by 600). Drag and resize it as before.',
      'Rest the mouse on a name for their mini profile: Flex rank, last season and top mastery. A click still opens their profile.',
      'The Rows and Your lane first looks are gone, with the Look picker on the Overlay page.',
    ]],
    [204, 'November 23: a new TFT page', [
      'Build a team like TFT’s Team Planner: 10 slots over the champions in their cost rows, the traits with their breakpoints beside, and a tap on a trait shows only its champions. Paste code reads your clipboard.',
      'Shop odds and the roll calculator are one Rolling card: tap your level for the odds as bars, and a champion from your board for its 2 and 3 star chances as rings.',
      'Item recipes: tap a component to see the items it makes, big and named.',
    ]],
    [203, 'November 23: a new Stats page', [
      'Stats has two tabs, You and Champions, and shows the account Profile shows. With League closed it keeps your games and numbers instead of “0 games”.',
      'You: your last 20 games as five numbers with a line each, your Ranked climb with your goal and today’s games, When you win (time of day, when to stop, game length) and Highlights that open their game.',
      'Champions: one table with Keep, Practice or Drop on each champion, your lane and team matchups, your friends, the patch for your champions and your collection.',
      'Match history moved to Profile’s Recent games, with its search, filters and Export. Profile has no TFT tab.',
      'Gone, as copies of what other pages have or not needed: Player lookup (use Profile), Rank watch, talk time, the talk map, the voice game history and Champions to try (on each champion’s page).',
    ]],
    [202, 'November 23: Pregame: a draft board for every role', [
      'Both teams and every champion are always there: click a slot, then a face or any champion.',
      'Every role shows its 3 best picks, and their roles show what beats your team.',
      'Fill both laners for that lane’s matchup: record, runes, first items and tips.',
      'The tier list starts with S tier: See more for the rest.',
    ]],
    [200, 'November 22: a cleaner Game page', [
      'The Game page has no title, status line or CS drill: your game, or your last game’s report, starts at the top.',
      'Your last game’s report opens on Overview instead of How you played.',
    ]],
    [199, 'November 22: pages stay in the window', [
      'Scrolling down a long page, like a profile with its match history, no longer slides the whole of Premade up out of the window with the status bar. Only the page scrolls.',
    ]],
    [198, 'November 22: a cleaner champ select, profiles from the overlay in front', [
      'Pregame has no title, and in champ select no status box, heading or status line above your team: the cards and the pick helper start at the top. Whose turn it is stays on the cards.',
      'Hover and Lock in sit on a bar along the bottom of the window, with Dodge at its left, instead of floating above the cards.',
      'A name clicked on everyone’s rank opens their profile in front of League: everyone’s rank was over Premade’s window. It steps aside while you read and comes back when you go back to League.',
    ]],
    [197, 'November 22: Recording in Just League', [
      'With Just League on, Recording now sits at the bottom of the sidebar next to Settings, so you can record your whole screen, clip any app or game with Clip anywhere, and find your recordings.',
    ]],
    [196, 'November 22: Premade is lighter', [
      'A friend’s screen you can’t see right now is paused: with Premade on another page, as the strip in a game, minimized or under a full-screen game, their PC stops sending it to you and yours stops showing it. It’s back the moment you look. During a game with Premade behind League, that’s every screen in the room. Minimized and under a game need the app update (1.53).',
      'Clips keep the last seconds of your game on your disk instead of in memory: up to 157 MB less during every game at 1080p 60 fps (app 1.53).',
      'The overlay, the pointer window and the Find a video window close once they’ve been unused for a while, and open again when they’re needed (app 1.53).',
      'Outside a room, Premade’s sound engine sleeps until you join, test your mic or a sound plays.',
      'If one part of Premade hits an error, the rest keeps running: voices still fade with distance.',
    ]],
    [195, 'November 21: open a player’s profile from the overlay', [
      'Click a player’s name on everyone’s rank, on the loading screen or with Alt+X in a game, and Premade comes to the front with their profile.',
    ]],
    [194, 'November 21: real win rates for other players', [
      'Everyone showed a 100% win rate this season on the overlay: League’s client gives other players’ ranked wins but not their losses. Their wins and losses now come from Riot, so the Season ring, the rank line, Maybe a smurf and Climbing are right on the overlay, the Game page, champ select and Profile.',
      'Until Riot answers, or without it, their rank shows with no win rate.',
    ]],
    [193, 'November 21: no joining from your League lobby, no callout log', [
      'Being in a League lobby with a friend no longer puts you in each other’s voice room by itself, and the box for it under Friends is gone. Invite friends from the Friends page instead. Join my game’s room by itself, for the game you’re in, stays as it was.',
      'The Game page no longer lists last game’s callouts, and its switch on the Overlay page is gone.',
    ]],
    [192, 'November 21: Lock in fixed', [
      'Lock in in champ select now tells League your champion and locks it in one step, with the older way as a backup: from the bar at the bottom, a second click on a top 3 pick or the grid, your phone, and Lock in before time runs out.',
      'If League still says no, a note tells you why where you can see it, and the same when it isn’t your turn yet or nothing is hovered.',
    ]],
    [191, 'November 21: your skin on every page', [
      'Background on your profile has Your skin covers: Top of Profile as before, All of Profile, or Every page, with the skin behind the whole of Premade and its colors on every page.',
    ]],
    [190, 'November 21: try any draft', [
      'Try a draft on Pregame: fill both teams by hand and see the pick helper.',
      'Mock draft: each side sees the pick helper for their own team.',
    ]],
    [189, 'November 21: champ select, your top 3 first', [
      'The Picks tab starts with your top 3 for this draft, in words (Great, Good, OK, Risky) and pictures: your lane, your team, your own games and your games with your duo.',
      'Hold the mouse on a teammate for your best picks with their champion, in every lane.',
      'ADC or support? Bot lane first counts your lane with your partner 4 times the rest.',
      'See who is picking: their card lights up with the time left, and the time now matches League’s clock.',
    ]],
    [188, 'November 21: the spell strip while you play', [
      'The enemy spell strip takes your click any time in a game: move your mouse onto a spell and click, no Alt+X first. The rest of the overlay still lets your clicks through to League.',
      'With the app update (1.52), the strip shows each enemy’s second summoner spell from League itself, from the first second of the game and after an Unsealed Spellbook swap.',
    ]],
    [187, 'November 21: game reports redrawn', [
      'An opened game grows into a head with the skin you played behind Victory or Defeat, your LP, the queue, length and patch, and Watch the match, Your clips and the replay.',
      'Four tabs: Overview, How you played, Laning and Builds. After a game, the Game page opens on How you played.',
      'Overview puts your team on top with a score ring for each player and a strip that sets kills, gold, towers, dragons, Barons and Voidgrubs side by side. Press a player for Riot’s extra numbers, how they compare with high elo, and Copy runes, Copy items or Avoid.',
      'How you played shows each number as a bar, with a white line for your usual and a gold diamond for high elo.',
      'Lead charts fill blue while your side is ahead and red while behind, with minute marks.',
      'Builds shows yours and your lane opponent’s by shop trip, finished items ringed in gold. Everyone shows all 10.']],
    [186, 'November 21: game reports fixed', [
      'Opened games show both teams again: the players’ rows had slipped off to the side since the scoreboard came in.',
      'Builds show what everyone bought and when. When League’s copy of the game has no buy times, Premade asks Riot’s.',
      'The patch shows as League names it: 26.23, not 16.23.',
      'Nothing runs off the side in a smaller window.']],
    [185, 'November 21: no Features page, and updates in the middle', [
      'The Features page is gone from the menu, with its Get set up list. Run setup again is still in Settings, App.',
      'What’s new no longer pops up after an update. It’s still in Settings, App, and behind your version in the status bar.',
      'A new desktop app version now shows as a pop-up in the middle of the app, with Restart and Later, instead of a button at the bottom.',
    ]],
    [184, 'November 21: Just League, and only the games you play', [
      'Only here for League? Turn on Just League in Settings, App: the sidebar holds only League’s pages, with Settings at the bottom. Voice still works in your League games.',
      'Setup now asks how you’ll use Premade: With friends in rooms, or Just League.',
      'Aion 2 and RE4 co-op show in the sidebar only if you play them. Change it in Settings, App: What you play.',
    ]],
    [183, 'November 21: timers and callouts shared with your team', [
      'The enemy spell strip: their 5 faces above your minimap with Flash, their other spell and their ultimate. Click one and the countdown starts for you and every Premade teammate in your game, with the letter of who started it.',
      'Cooldowns count Cosmic Insight, Ultimate Hunter and Transcendence from their runes, as well as their level and items.',
      'Teammates’ callouts: say “Premade, mid missing” or tap Missing on your phone, and every Premade teammate in your game sees “Kai: Zed missing from mid”.',
      'After a game, the Game page lists every callout with a small picture of your minimap at that moment, and a Wrong button.',
    ]],
    [182, 'November 21: smarter callouts and the 2026 Rift', [
      'Ganks come from anyone but your lane opponents, with “2 coming” when two head your way, and their jungler walking toward a teammate’s lane is called: “Vi heading top”.',
      'No missing call when a laner went back to buy (their faded face moves to their base), and “Zed back mid” when a missing laner returns.',
      'Their jungler dead with an objective up: “Vi dead for 40 seconds. Dragon is up.” Voidgrubs and the Herald join the timers and get a callout 30 seconds before, soul point says its element, and the jungle clock comes about 35 seconds sooner for 2026’s camps.',
      'A short sound before each callout, sharp for ganks and invades, soft for the rest, with its own volume.',
    ]],
    [181, 'November 21: callouts you read at a glance', [
      'Every callout on Summoner’s Rift is faces and signs with a word or two: Vi’s face, a pin and “your red”. With Read them out loud on you still hear the whole sentence.',
      'Callouts say exactly where: your red, their raptors, Dragon, Baron, top scuttle, top river, mid lane and the rest, never just topside or botside.',
      'Up to 3 callouts show at once, newest on top, so one waiting behind another isn’t lost.',
      'An enemy you lose sight of stays on your minimap as a faded grey face with the seconds since, until you see them again, they die, or 45 seconds pass. It replaces the list of who’s off your minimap.',
    ]],
    [180, 'November 21: ARAM: Mayhem for patch 26.23', [
      'Mayhem’s augment cards are rated right with 4 cards (Maestro), with a pick at level 21 (Superfans) and with an extra pick while you’re dead (K/DA). When a reroll comes back a higher rarity, Best pick goes by the win rate points each card adds.',
      'The 4 new augments say New in 26.23 until DeepARAM has numbers for them.',
      'With the app update (1.51), Premade knows the card you click: at your next pick, a card that makes one of DeepARAM’s best pairs with one you have says Goes with, and a card that fits the build you’re on says Fits your build.',
      'Game in a Mayhem game: your augments, your champion’s best as pictures with their tier, DeepARAM’s top 5 pairs with why, both core builds with the one you’re on marked, and your champion’s Mayhem changes. What to buy on the overlay follows the build you’re on.',
      'Stats, Games: each Mayhem game shows the augments you took, in order.',
      'Callouts now run only on Summoner’s Rift: nothing is called or read out loud in ARAM: Mayhem, ARAM, URF or Arena.',
    ]],
    [179, 'November 21: move and resize everyone’s rank', [
      'Everyone’s rank is cleaner: no dark band behind each player’s name and no summoner spells, and their rank sits beside the three rings, which are closer together.',
      'In a game, drag everyone’s rank (Alt+X) by its top line anywhere on your screen, and drag its bottom right corner to make it bigger or smaller. It stays where you left it; double-click its top line to put it back.',
      'Champ select cards show the name and skin straight over the splash, with no dark band behind them.',
    ]],
    [178, 'November 21: a sidebar you can shrink, and League in it', [
      'Drag the sidebar’s right edge to the left for icons only, or click it. Hover an icon for its name. Premade remembers the size.',
      'League’s pages now sit in the sidebar: press League and the list slides over, press Premade to come back.',
    ]],
    [177, 'November 21: your profile with your skin', [
      'Your profile is one big splash of your skin: the background you set in League (desktop app 1.50), or any skin you pick with Background at the top. The page takes the skin’s colors, and a switch there turns that off.',
      'Your ranks and mastery sit as pictures along the bottom of it. Friends who use Premade show the skin they picked; anyone else shows their top mastery champion.',
      'Premade opens on Rooms or Profile, whichever you used last.',
    ]],
    [176, 'November 21: your League numbers as pictures', [
      'Profile, Stats and the Game page after a game each lead with your champion’s splash. Win rates are rings, your last 20 are green and red blocks, games played are bars.',
      'Game rows read like Porofessor’s: Victory or Defeat over the queue, your K/D/A with deaths in red, CS and items.',
    ]],
    [175, 'November 21: a new look on every page', [
      'Every page has the calmer look of champ select and Clips: no shouting capitals, one red button a screen, and selected tabs and chips in white.',
      'Rooms and Friends show faces: a green ring on whoever talks, and a green dot on friends who are online. Open rooms show a slot for each player.',
    ]],
    [174, 'November 20: player stats as pictures', [
      'Each player on the loading screen has three rings: Last 20 and Season with the win % inside, green or red, and their main role’s icon in the middle, red when they play another role this game.',
      'Hover Last 20: a green or red block a game, then the newest 10 as rows with the champion, Victory or Defeat, queue, K/D/A and items. Hover the role or Season: blue bars for games played and green or red bars for win rate, their rank, peak and last season, and top mastery. Alt+X in a game shows them too.',
    ]],
    [173, 'November 20: Alt+X for everyone’s rank', [
      'Everyone’s rank has a key of its own: Alt+X in a game shows it or hides it, and on the loading screen it hides Premade’s loading screen or brings it back. Alt+V now only hides or brings back the whole overlay.',
      'Change either in Settings, Keyboard shortcuts. Alt+X needs desktop app 1.49, which updates itself; until then Alt+V still shows everyone’s rank first.',
    ]],
    [172, 'November 20: champ select as it was drawn', [
      'Each player in champ select is a short card with their champion’s splash in full color: champion and role, their rank and last 20 games (your skin on yours), their spells, and only their one most important tag.',
      'Click a teammate’s card for everything else: their Riot ID, both ranks, every tag, Avoid and the swaps. A teammate who asks you for a swap has their card open by itself.',
      'Enemy cards show their role too, and your lane opponent’s abilities are open from the start. Bans are grey pictures in the Picks tab, the draft verdict is a colored pill, and the tabs are buttons.',
    ]],
    [171, 'November 20: a simpler Overlay page', [
      'The Overlay page goes in game order: Voice, Loading screen, In game, Callouts, While you’re dead, After the game, and TFT and ARAM: Mayhem, each a card that says how many of its switches are on. Each switch has a short name and one grey line.',
      'Light, Full and Learning are cards at the top, over your most played champion’s splash, and “Your own mix” shows when your switches match none of them.',
      'Extra choices show only while their switch is on, like the rank look under Everyone’s rank or the voice under Read them out loud.',
      'One Minimap callouts switch turns on their jungler, ganks, missing laners, invaders and who’s off your minimap together, and each still has its own switch under it.',
      'Where it sits is a small picture of your screen. Edit layout makes it big, with size, see-through and where the rest goes.',
    ]],
    [170, 'November 20: pro players and top 10s', [
      'A pro player’s account gets a Pro player tag with their team and name, on the loading screen and the Game page.',
      'Top 10: a player among the 10 with the most high elo games on the champion they play gets “Top 10 Zed in high elo”. Both come once our server is updated.',
    ]],
    [169, 'November 20: the scoreboard after a game', [
      'Every game report is now a full scoreboard: Victory or Defeat with the queue, length and patch, your LP, then both teams the way they sat on the map (red side on top), each with its kills, gold, towers, dragons and Barons.',
      'Each player: champion and level, spells, keystone and second tree, You or Your lane, their rank, K/D/A with KDA and share of kills, damage with a bar, CS a minute, gold, vision, all items with the trinket, and tags for this game like Most damage or First blood.',
      'Watch the match and Your clips take you to the game on the Clips page, each game there has a Scoreboard button, and so does the card over League’s end screen.',
    ]],
    [168, 'November 20: only the tags that matter on the overlay, and 10 new ones', [
      'The overlay shows at most 2 tags a player on the loading screen and 1 in a game: on your avoid list, Autofill, First time on a champion, Millionaire, Pro player, One-trick, Maybe a smurf, Beat you, Premade with, then a streak.',
      'New tags: Beat you 2 of 2 (or You beat them), Almost promoted, last season’s tier, Rusty on a champion, Off-meta pick, Patch pick: S tier, Counter pick, On Premade voice, Pro player and Top 10. Every tag shows on the Game page’s player list.',
    ]],
    [167, 'November 20: three stats on every player, with more on hover', [
      'Each player on the loading screen has Last 20 (wins and losses), Main role and Season (this season’s ranked record).',
      'Hover one: Last 20 lists each game with its champion, result, K/D/A, CS and when; Main role their games in each role; Season their peak, last season, their champions from the last 20 and their top mastery. Alt+V in a game shows them too.',
    ]],
    [166, 'November 20: a loading screen of Premade’s own', [
      'Premade’s loading screen now covers League’s: a big card for each player over their champion’s art in the skin they picked, with their spells, rank and record, and the tips for your lane between the teams.',
      'Your team sits where your base is on the map: on top on the red side, at the bottom on the blue side. Alt+V in a game shows the same, smaller, in the middle of your screen.',
      'The Overlay page picks how it looks: Cards (the usual), Rows, or Your lane first with you and your lane opponent big in the middle.',
    ]],
    [165, 'November 20: Light, Full and Learning, and the HUD check', [
      'Three buttons at the top of the Overlay page set what it shows in one click: Light (who’s talking, your mic, popups, timers and gold), Full (almost everything) and Learning (tips and reminders for new players). Change any box after.',
      'The layout picture now has League’s score, abilities and minimap where your own HUD settings put them, and a part that covers one turns red and says what it covers.',
    ]],
    [164, 'November 20: power spikes as pictures, dragon soul and Baron', [
      'Power spikes on the line at the top are now pictures: their champion and the item they finished, or their champion and the level they reached. Read out loud, they’re still words.',
      'With callouts on: “You’re on soul point” or “They’re on soul point” when a team has 3 dragons, and “Their Baron ends in 0:30” (or Elder) before a buff runs out.',
    ]],
    [163, 'November 20: the draft in words, and each enemy’s abilities', [
      'Once both teams have locked in, the top of champ select says whether you’re ahead, even or behind on the draft, and what each team lacks: a frontline, magic damage, crowd control or engage. No percentages.',
      'Click an enemy’s card to see their passive and Q, W, E and R, with each cooldown and a short line from Riot, their ultimate marked Watch this, and Riot’s tips for playing against them.',
    ]],
    [162, 'November 20: a new champ select', [
      'Champ select on Pregame is new: each player is a card over their champion’s art in the skin they picked, with Picks, Runes, Spells, Skins, Build and Tips in the middle.',
      'Change your rune page right here: pick one of yours, start from high elo’s or Riot’s page, change any rune, then Save or Save as a new page.',
      'Spells: pick D or F, then a spell. Skins: click a skin or a chroma, or Random skin. Make it my favorite puts that skin on by itself the next time you lock in that champion.',
      'A rune page or spells you pick yourself, here or on your phone, stay when you lock in: Premade’s own runes and spells don’t replace them.',
    ]],
    [161, 'November 19: fewer Aion 2 extras', [
      'Gone, as you asked: the Aion 2 overlay page and everything Premade put over Aion 2 (the Aion 2 card, the dungeon guide and its callouts, the progression panels and the run card), raid roles in your room, and the Aion 2 dungeons and Aion 2 boss practice tables on the Recording page.',
      'Kept: each Aion 2 dungeon run is still recorded with its boss fights, with the strip under each run, and Live fight, the DPS pop-up and the DPS in your voice room work as before.',
    ]],
    [160, 'November 18: a new look for Clips', [
      'Each game on the Clips page is now a row over your champion’s splash art, in the skin you played: win or loss, your K/D/A, the queue, the time, how long the match was, your clips’ pictures and the full match’s highlights along a thin line. Games are under Today, Yesterday and the day you played them.',
      'Open a game and its full match sits big beside its clips, with a chip for each highlight that plays it.',
      'Record every match, Keep only the highlights and your clip key are in one strip at the top; All settings opens the rest.',
      'Click a clip’s picture to play or cut it. Copy and Save are on the card; Rename and Bin are under ⋯. Saved clips stay in their game: press Saved, beside This week, to see only them.',
    ]],
    [159, 'November 17: a tidier Clips page', [
      'Clip settings is now at the top of the Clips page, so you don’t scroll past all your clips to change one. Record every match, Keep only the highlights and how long match videos stay are in it too, under Whole matches.',
      'Download from a link and Convert a file are gone from the Clips page.',
      'Your games are grouped: click a game to open it, with its full match on top (Watch the match, Highlights) and its clips under it. Games recorded without clips, and older match videos, get a row too.',
      'Only seeing highlights? Keep only the highlights (on unless you untick it) cuts each game’s video down to them when it ends. Untick it in Clip settings, Whole matches, to keep whole games, highlights marked in them.',
    ]],
    [158, 'November 17: Discord filter on or off', [
      'The Discord filter on your screen share’s sound now has its own box: in your room, under Screen share, Discord filter. It’s on, as before: friends don’t hear themselves or your Discord calls. Turn it off and your share sends all of your PC’s sound.',
    ]],
    [157, 'November 16: Clips rebuilt', [
      'The Clips page now has a row for each game: your champion, win or loss, your K/D/A and that game’s clips, plus its match video when Record every match made one.',
      'More moments clip by themselves: your solo kills and first blood, your team’s Baron and Elder Dragon, and the win. Each has its own box in Clip settings.',
      'Clips are now .mp4, named like “Yasuo triple kill 21-04”, so they play on phones, in WhatsApp and in Discord. Your first clip stays .webm while Premade fetches FFmpeg.',
      'Each clip has Copy, to paste it into a chat with Ctrl+V, and each game has Make a reel of this game, which joins its clips into one video.',
      'The clips folder now stays under 20 GB unless you change it in Clip settings: clips made by themselves that you never played go to the Recycle Bin first, and saved clips never go.',
    ]],
    [156, 'November 16: Aion 2 Daevanion boards fixed', [
      'Each class guide’s main build in the Aion 2 tracker is now Game8’s own build: its skills, levels and stigmas come from the same Game8 page as its Daevanion maps, so every skill a map lights is in the skill list. Gladiator’s follows later.',
      'Node priority under each Game8 board now goes in the order of the green numbers on the map, instead of Game8’s separate text list that didn’t match it.',
      'The numbered paths on Ariel, Azphel and the second and Farming builds now take the important nodes first (PvE Damage Boost early, PvP Damage Boost on PvP builds) instead of the cheapest ones.',
      'Lit Rare nodes are brighter, so they no longer look closed.',
      'Points (pts) are marked unconfirmed: PLAYNC doesn’t list node costs, so each node counts Common 1, Rare 2, Legend 3, Unique 4.',
    ]],
    [155, 'November 13: better ARAM: Mayhem augments', [
      'Each Mayhem augment card now shows its tier over a strength bar (DeepARAM’s DeepScore for your champion), with its pick rate in small text. The strongest of the three glows gold.',
      'The weakest card says “Reroll?” when it’s C or D tier and you haven’t rerolled it yet. Once you reroll it, its hint is gone.',
      'The overlay and the Game page now name your champion’s best augments of each rarity (top 2 prismatic, gold and silver) instead of a general tip. This works even with card reading off.',
      'Two picks in a row (say you reached levels 7 and 11 before going back) both get ratings, and so does a pick you take more than 5 minutes later, after you respawn. Premade reads your screen only while a pick is still due, so it no longer uses CPU at every death.',
      'A brand new augment is read even before CommunityDragon lists it, as long as DeepARAM has it. Once our server is updated, each card also shows its Boost (the win rate points it adds), Game shows the best augment pairs and DeepARAM’s Mayhem item build, and the overlay names the next item of that build while you’re dead.',
    ]],
    [154, 'November 13: League mode is your choice', [
      'Rooms no longer switch to League mode by themselves when a game starts: everyone keeps hearing everyone at full volume, your shared screen stays on with no reconnecting, and the room page keeps its normal look.',
      'The host turns League mode on or off for the whole room with the League mode button at the top of the room. On, a League game brings proximity voice, the game layout and Game modes, as before, and it stays on between games until the host turns it off. The room Premade makes for a game starts with it on.',
      'With League mode off and League on the screen you share, the minimap tracker, callouts and the surrender pop-up still work in a game.',
    ]],
    [153, 'November 13: your screen stays on in games', [
      'Your shared screen no longer cuts off for your room when a League game starts. Everyone in the room keeps seeing it, in or out of the game.',
    ]],
    [152, 'November 12: a tidier room', [
      'Your friends’ shared screens now sit at the top of your room, above Watch together.',
      'The room chat and Past sessions are gone from the room page. Chats you already kept stay on your PC.',
    ]],
    [151, 'November 12: YouTube Premium in Watch together', [
      'Sign in to YouTube in the Find a video window (Watch together, desktop app) and the room’s player plays with your account, so YouTube Premium means no ads for you. Already signed in there? It carries over, nothing to do. Each friend signs in on their own PC.',
    ]],
    [150, 'November 12: Watch together in your room', [
      'Watch YouTube with your room: press Watch together in the Current room card, find a video on YouTube’s own site in the Premade window that opens, and click it. It plays at the top of your room for everyone who presses Join, at the same spot.',
      'Anyone in the room can play, pause, move along the bar, change the speed or skip, and the panel says who did it. A video picked while one plays goes to Up next (a playlist adds its videos); anyone can play one now or remove it.',
      'A friend who gets an ad or a slow moment jumps back to the room’s spot afterwards, so nobody waits. Open another page, or scroll down, and a small player follows you in a corner (drag it to another one). The video has its own volume and captions, yours only.',
      'On a phone or the website you can join, watch and control; a YouTube link sent in the room chat gets a Watch together button there.',
    ]],
    [149, 'November 12: a cleaner look, and calm animations', [
      'One font everywhere, red only on the main button, and no glows, in every theme. Chess and Last Card get the plainer look too.',
      'Buttons give a little when you press them, popups, dialogs and messages ease in and out, and a page picked in the menu fades in (shortcuts stay instant). A win or loss, a checkmate and the Last Card places land with a short flourish.',
      'Settings, Look: Animations follows Windows unless you pick On or Reduced (short fades, nothing moves), and Pause animations while a game runs turns them all off while League or Aion 2 is up.',
    ]],
    [148, 'November 12: Last Card, a card game for your whole room', [
      'Games in your room now has Last Card next to Chess: 2 to 10 of you play at once, everyone else watches. Match the top card’s color or number, and play Skip, Reverse, +2, Wild and Wild +4, plus Premade’s own Swap (trade hands), Freeze (they miss a turn) and Shield (block a +2 or +4). Stack +2s and +4s, press Last card as you play your second-to-last card or get caught for +2, and play on for places until one is left. 30 seconds a turn.',
    ]],
    [147, 'November 12: hide your room from everyone but the friends you pick', [
      'Lock room is now Hide room. Your room leaves Open voice rooms, and only the friends you tick under Who can see it find it there, at the top with your name and a Join button. No password to type.',
      'Your ticks are kept for the next room you hide. Untick a friend who’s in the room and they stay, but can’t come back once they leave. Your invite link still lets in anyone you send it to.',
    ]],
    [146, 'November 11: chess sounds and three new cards', [
      'Chess in your room now sounds like a wooden board: a click for each move, a heavier one for a capture, a double knock for check, and a ping when it’s your turn. Turn them off with the speaker button next to Games.',
      'Card Chess has three new cards, two of each: Swap two of your pieces, Freeze one of theirs or Shield one of yours until your next turn. Then you flip again. Don’t use skips the card.',
    ]],
    [145, 'November 10: chess in your room', [
      'Play chess with a friend in your room, under Games below the chat, while everyone else watches. Pick Normal, with the full rules and draws, or Card Chess: flip a card each turn for 1 to 3 moves, Skip, Reverse, or bring taken pieces back, and take the king to win. An optional clock gives each of you 3, 5 or 10 minutes. Whoever joins later sees the game.',
    ]],
    [144, 'November 9: PageUp and PageDown as shortcuts', [
      'Change on a shortcut now takes PageUp, PageDown and Insert on their own, and Home, End and Delete with Ctrl, Alt or Shift: before, the button just waited. Needs desktop app 1.46.0, which updates itself.',
    ]],
    [143, 'November 9: Aion 2’s progression tools on the overlay', [
      'The tracker’s tools for your strongest character now come over Aion 2 with the Aion 2 card (Alt+V outside a League game): Gear next (the top 3 upgrades with their odds), Next unlock, Checkup, Arcana, the Spacetime Rift and Abyss bosses, and Tonight’s plan. Click a panel’s title to open or close it, drag it anywhere on the screen, and click a line to open that page of the tracker in Premade. Only the panels take the mouse: everywhere else your clicks still go to the game.',
      'Pick which panels show on the Aion 2 overlay page, Progression panels. Needs desktop app 1.46, which updates itself.',
    ]],
    [142, 'November 9: Aion 2 runs that know Shattered Arkanis', [
      'Level 4 (Transcendence) dungeons like Shattered Arkanis now count as dungeons: they record from going in, get the dungeon guide and their deaths add up per run. The last boss’s kill is read off the Transcendence Complete screen (or Live fight), so Talisra of the Void’s fights stay in the video. The reload after each boss dies is no longer counted as coming back after a death.',
      'Live fight’s boss fights get their boss’s name off the screen while a run records, so the Pull log and your pace are per boss, and boss fights are kept past the newest 200 fights.',
      'When a dungeon’s last boss dies, the overlay shows your clear time against your best, each boss’s time, your DPS against your usual and your deaths, and warns when your DPS has dropped 20% over the night. The Recording page lists your clears by day.',
      'Boss practice has a ▶ for your deaths: the 10 seconds before each of your deaths to that boss, one after another. The dungeon guide has Shattered Arkanis and Deus Research Base, with Talisra’s Refracting Spear and Cast Fall.',
    ]],
    [141,'November 8: every Aion 2 skill has its name on the DPS meter', [
      'The DPS meter named every skill on NC’s character pages, but chain skills those pages leave out showed as numbers, like “Skill 11420000”. All 51 of them now have their names (11420000 is Gladiator’s Smashing Blow, 11440000 is Upward Strike), on the pop-up, your room and the Aion 2 DPS page. They have no icon yet.',
    ]],
    [140, 'November 8: Aion 2 deaths count the whole dungeon', [
      'The skull on the Aion 2 DPS pop-up (and in your room’s meter) now adds up each player’s deaths over the whole dungeon run, all three bosses, instead of starting again at every boss. It starts from 0 when you go into the next dungeon; coming back in after a wipe keeps counting. Outside a dungeon it still counts the fight.',
    ]],
    [139, 'November 7: full screen videos hide their controls', [
      'A screen share or video in full screen now hides its control bar, the dark shade under it and the mouse after 3 seconds without moving the mouse, like any video player. Move the mouse or press a key and they come back; paused, they stay.',
    ]],
    [138, 'November 7: Change a shortcut to keys another app uses', [
      'Change on a shortcut now takes keys that another app has as its own shortcut, like NVIDIA’s Alt+Z or Alt+R: they never reached Premade, so the button just waited. Needs desktop app 1.45.1, which updates itself.',
    ]],
    [137, 'November 7: Aion 2’s overlay has its own page', [
      'Aion 2 overlay, in the menu under Aion 2: the key that shows the Aion 2 card over the game, and the dungeon guide with Read Aion 2 callouts out loud and your note per cast (they were on the Recording page).',
    ]],
    [136, 'November 7: the app runs on a current Chrome', [
      'Desktop app 1.45.0 moves from Electron 37 to Electron 45 (Chrome 156). Electron 37 stopped getting fixes in January, so this brings ten months of security fixes for the video, voice and files that come in from rooms, plus newer voice and video code. Nothing to set: it updates itself as usual.',
    ]],
    [135, 'November 7: a guide through every Aion 2 dungeon, and raid roles', [
      'Over Aion 2, the overlay lists a dungeon’s bosses as you go in. When a boss starts a big cast, it says what to do and counts down (“Blue Light of Destruction 25 s · Out of the vortex”), and a little before the boss’s health gets to a cast it says it’s coming. Read out loud if you like (Recording page, Aion 2 dungeon guide).',
      'Each boss’s casts, countdowns and the health they come at were read off recorded runs, and every run you record adds to them. Write what to do next to any cast on the Recording page; that’s what the overlay says.',
      'Raid roles in your room’s Current room card: give each job to a player and set callouts at the boss’s health. Everyone sees the sheet, and each player’s overlay shows only their own jobs. Ludra’s usual jobs and marks are one click (from community guides, not checked in game yet).',
    ]],
    [134, 'November 7: review your Aion 2 runs', [
      'Each Aion 2 run on the Recording page has a strip under it: its boss fights, the bosses’ casts and every death, each boss’s time from the pull against your best, and which cast was up at each death. Click a fight or a death to watch it.',
      'Aion 2 boss practice, on the same page, adds up every recorded run: tries, kills, deaths and times per boss, the cast that costs you the most, and which boss and cast to practise next.',
      'Side by side plays two tries at the same boss together from the pull, like your best kill next to your last wipe. With Live fight on, the run’s timeline file now has each death in your party too.',
    ]],
    [133, 'November 7: check this PC', [
      'Settings, App: Check this PC tests what only a real PC can show: a call through our relay on your network, whether screen shares use your graphics card, your mic’s quality, your push to talk key, and in the app the screen share sound filter, the overlay, Windows turning sounds down, the downloader, free space and half-made videos on your recording drives, and Premade’s memory. Each line says OK or what to fix, and the report is copied for you to paste to whoever builds Premade.',
    ]],
    [132, 'November 7: Aion 2 runs keep the kill, and name each boss', [
      'Desktop app 1.43.0: an Aion 2 run cut down to its boss fights now keeps each kill: a fight runs until its Boss Defeated banner, not until the boss’s health bar goes. Menus with a bar in them, elites and the walking between them are left out, since a fight is kept only with a kill or a boss that died in that dungeon before.',
      'Each fight is marked with its boss’s name, read off the game’s picture, a dungeon Premade hasn’t named yet gets its name from your quest tracker (rename it on the Recording page if it picks up an objective instead), and each run’s video gets a timeline file beside it in its folder: the bosses, kills, respawns, each cast with its countdown, and the boss’s health over the fight.',
      'Bosses you don’t target count too (from their cast bar and banner), and a boss fight outside a dungeon, like a field boss or content Premade doesn’t know yet, is recorded as well. A recording that turns out to have no boss in it goes to the Recycle Bin.',
    ]],
    [131, 'November 7: room chat that stays, and a first start for what you play', [
      'Each room’s chat now stays on your PC: come back to a room and its last 200 messages are there. When you join, the friends in it send you what you missed while you were out, straight from their PC; nothing is kept on our server. Untick Keep my voice sessions to turn it off.',
      'The first start asks what you play: League’s screen check is only for League and TFT players, and it ends with Create a room or a friend’s code, so you start in a room with your friends. The Rooms page no longer says everyone gets louder as you walk up, only in a League game.',
      'Desktop app 1.42.0: TFT has its own app since November 4. Premade now also looks for TFT’s own client next to League’s, and the connection log (Settings, App) notes which Riot apps run, so one TFT game shows what still works.',
    ]],
    [130, 'November 7: rotation tests and a pull log for Aion 2', [
      'Aion 2’s DPS page and the DPS pop-up have Rotation tests: name a test (the flask on the pop-up), hit a training dummy, and each fight Live fight saves is a run. The page shows each test’s average DPS, opener (0-10 s) and burst (10-20 s) damage and top skills, against the test before it.',
      'The DPS page’s Pull log lists every attempt at each boss: HP left, time, deaths and party DPS, with your best. On the pop-up, a boss you’ve killed before shows your pace against your fastest kill at the same second, like “+4% vs best”.',
    ]],
    [129, 'November 7: friends without League, and a server that can’t run out', [
      'Friends: every Premade has its own Premade code, like Sam#P-kdmwqr, under Add a friend. Send it to a friend who doesn’t play League: they add it the same way as a Riot ID, and you see each other online and invite each other.',
      'Rooms only dial the seats that are taken. Before, every Premade in a room dialled all ten seats every 15 seconds, which was most of what our server handled; a two-person room now sends it nothing once you’re both in.',
      'Our server pauses counting Riot games at 80% of its free daily requests, so voice rooms keep working, and Settings, Our server shows the whole server’s use. The relay for friends whose routers can’t connect goes only to players in a room.',
      'Who has Premade (for whoever runs it) shows how each copy ran on its last day used and which features get used, counts only. Settings, App turns it off with the same switch.',
    ]],
    [128, 'November 7: League match videos keep only the highlights', [
      'Desktop app 1.41.0: Keep only the highlights, on the Clips page under Record every match, cuts each game’s video down to its highlights when the game ends (your kills, deaths, multikills, Aces, objectives and towers), as Aion 2 runs keep only their boss fights. On by default: a whole game took 1.5 to 7.7 GB. Untick it to keep whole games.',
      'Finishing a match video when a game ends no longer copies the whole file, so it takes seconds, and quitting Premade during that waits for it. A video Premade was still finishing when it closed is finished at the next start, and the half-made copies older runs left behind (several GB each) go to the Recycle Bin after a day.',
    ]],
    [127, 'November 7: Premade picks itself back up', [
      'Desktop app 1.41.0: if Premade’s page crashes or hangs for 30 seconds, the app loads it again and puts you back in the room you were in. With no internet when it starts, it says it can’t reach Premade and tries again, right away once you’re back online. The overlay and the Aion 2 meter come back the same way.',
      'Copy connection log, in Settings, App, now copies the last 24 hours, even from before a restart: the app keeps a log file of the last 3 days with its crashes, the page’s errors, settings that couldn’t be saved and its memory every 10 minutes.',
      'The downloader (yt-dlp) and FFmpeg are checked against the SHA-256 their makers publish before they’re used the first time, and refused if they don’t match.',
    ]],
    [126, 'November 7: deaths and a minimize button on the Aion 2 DPS meter', [
      'Desktop app 1.40.0: each player’s bar on the DPS meter shows a red skull and how many times they died in that fight, like Abyss DPS Meter, in the pop-up and in your room. Hover a bar for it too.',
      'The DPS pop-up has a minimize button (the line, next to close): the window shrinks to its title bar, with the fight and the clock still in it, and grows back to its size with the same button.',
    ]],
    [125, 'November 6: skill icons and more on the Aion 2 DPS meter', [
      'Desktop app 1.39.0: the DPS meter shows each skill’s icon and name for every class, with its crit rate, hits, average and biggest hit, in the pop-up, your room and the Aion 2 DPS page.',
      'Skills that Aion 2’s website doesn’t list (like extra hits) used to show as numbers. Open Combat Analysis (Ctrl+X) after a fight with Live fight on and Premade takes their names from there.',
    ]],
    [124, 'November 6: the Aion 2 DPS meter no longer gets stuck on one fight', [
      'Desktop app 1.38.2: one gap in Aion 2’s traffic (a piece Npcap missed, or pieces the server sent again) could stop Live fight reading anything new, so the meter stayed on its last fight until Premade restarted. Now it carries on after the gap.',
      'The meter follows what your party is hitting, never a tank or party member taking hits, and moves to the next mob as soon as a trash mob dies. A boss you beat still stays up for 15 seconds.',
      'Only my party keeps everyone who was in your party during a fight, also after the party breaks up at the end of a run.',
    ]],
    [123, 'November 6: only the boss fights from your Aion 2 dungeon runs', [
      'Desktop app 1.38.1: when a dungeon run ends, its video is cut down to just the boss fights. Premade spots a fight from the gauge under a boss’s health bar. To keep whole runs with each fight marked, turn off Keep only the boss fights on the Recording page.',
      'Dungeon recordings also capture Aion 2 itself now, never Premade’s own DPS pop-up.',
    ]],
    [122, 'November 6: who’s talking in any game', [
      'Desktop app 1.38.0: the overlay now works outside League too. In your room, who’s talking and new room chat show over any full-screen game (Borderless or Windowed), only while someone talks or writes, then fade away. Pick it on the Overlay page: Who’s talking and room chat in other games, over full-screen games, whenever Premade isn’t in front, or off.',
    ]],
    [121, 'November 6: screens side by side, and zoom', [
      'With two or more screens in your room, Side by side puts them all full screen next to each other. Esc goes back.',
      'Ctrl + scroll or a touchpad pinch on a friend’s screen zooms in where you point, up to 4x; drag to look around, and the zoom button goes back. Zoomed in, their PC sends you a sharper picture.',
    ]],
    [120, 'November 6: files of any size, pins, search and Files', [
      'Send any file in the room chat, as big as you like: friends click Download, pick where to save it, and it comes straight from your PC to theirs. Drop a file on a friend’s card to send it to them alone. If the connection drops, the download waits and carries on where it stopped.',
      'Pin a message to keep it above the chat for everyone, links and all. Search the chat as you type, or search every past session’s chat in Past sessions. Files, above the chat, lists every picture, video and file shared in the room.',
    ]],
    [119, 'November 5: the Aion 2 DPS meter in your voice room', [
      'Your voice room has the Aion 2 DPS meter in its Current room card, the same one as the DPS pop-up: the boss’s HP and a bar per player, live, with Total damage, compact mode and top skills. Its pop-out button puts it in its own small window over the game. Everyone in the room who plays Aion 2 gets it in their desktop app.',
    ]],
    [118, 'November 5: a League game keeps you with your friends', [
      'When a League game starts, Premade no longer moves you out of a room that has someone else in it, so a friend who isn’t playing stays with you. Before, it could put you in a new room alone that your friend couldn’t see or join.',
    ]],
    [117, 'November 5: every Aion 2 dungeon run on video', [
      'Desktop app 1.37.4: Premade records Aion 2’s window from the moment you enter a dungeon until you leave it, so every run is saved like a screen recording. It knows from Aion 2’s own log when you go in and out. Turn it off on the Recording page: Each Aion 2 dungeon run.',
      'Each run’s video is marked where you respawned and where fights happened. The Recording page has a new Aion 2 dungeons panel with your time in each dungeon and your last 7 days.',
    ]],
    [116, 'November 5: the right class and CP for Aion 2 party members', [
      'Desktop app 1.37.4: a party member from another server could show someone else’s class and combat power (a Gladiator came up as an Assassin with the wrong CP). Premade now picks the character that also has the class the game gives.',
      'The DPS pop-up shows each player’s CP next to their class.',
    ]],
    [115, 'November 4: Premade no longer slows your games down', [
      'Desktop app 1.37.3: with Aion 2’s Live fight on, Premade grew by about 300 MB an hour and used more and more of the CPU, so games got slower the longer it ran. It now stays the same size.',
      'Live fight no longer reads your voice and screen shares going through a relay, and it forgets what left view more than 10 minutes ago. Calls also open fewer connections to the relays.',
    ]],
    [114, 'November 4: a clearer voice with smart noise removal', [
      'With Smart noise removal on, your mic no longer goes through the browser’s own noise filter as well, the way Discord turns its standard filter off for Krisp. With a fan or other noise in the room, the two filters together took the clear part of your voice down (the 3 to 6 kHz that makes words easy to hear), so friends heard you muffled. Now only the smart filter runs: your voice keeps its clearness, and it takes out more of the noise.',
    ]],
    [113, 'November 4: total damage in the Aion 2 DPS pop-up', [
      'Desktop app 1.37.1: Aion 2’s DPS pop-up has a Total damage mode: the Σ button shows each player’s damage to the boss so far and the party’s total, instead of DPS.',
      'The live fight updates four times a second instead of once, and the bars slide quicker.',
    ]],
    [112, 'November 3: the Open Design layouts', [
      'Rooms: a Current room card with the code, your time in the room, the invite link, Lock, Share screen and Leave, and everyone in the room as cards with Close, Near or Far.',
      'In a game your room becomes a game screen: each player as a row with their distance and volume, the minimap with your hearing range, who’s in hearing range, your mic, and Clip last 30s at the foot.',
      'Champ select in three columns: your team, your pick and the enemy team, with the clock big and Lock in at the foot. Stats opens on your champion’s splash, your rank and LP line, your win rate, five numbers and your best champions. Clips shows the clip you picked big beside a list you can search. Recording has a big Record button with a timer, and short choices are buttons now, Game modes included.',
    ]],
    [111, 'November 3: Aion 2 timers from the game', [
      'Desktop app 1.37.0, with Live fight on: Aion 2’s Today tab takes the daily and weekly resets from the game itself, adds the Artifact Siege once you enter the Abyss, and lists each field boss’s respawn as the in-game map shows it (open the map in Verteron, Altgard or Lower Reshanta for a few seconds). Premade warns you 5 minutes before one is back. The field boss layout comes from Nyerk (github.com/xCROv/aion2-nyerk).',
    ]],
    [110, 'November 3: the Aion 2 DPS meter as a pop-up, and three builds per class', [
      'Desktop app 1.36.0: Pop out on Aion 2’s DPS tab puts the live fight in its own small window over the game, like Abyss DPS Meter: the boss’s HP and a bar per player in their class colour (yours in your theme’s), DPS and share. The party’s total DPS and each player’s share sit on top, the boss’s HP has a trail for the damage just taken, and the bars are ranked, the leader’s catching the light. Click a bar for top skills; the lines button makes it compact. Drag it by its top, resize it from its edges; it opens where you left it. Aion 2 has to be in Borderless or Windowed mode.',
      'Each class guide has three builds: the main one, a second (Damage for Cleric, Chanter and Templar, PvP for the rest) and Farming. Skills, stigmas, stats and the Daevanion paths follow the build you pick.',
      'The Daevanion boards are star charts in Premade’s style: the nodes as cut gems, the numbered stops in gold, the first one pulsing.',
    ]],
    [109, 'November 3: download from a link, and convert a file', [
      'Desktop app 1.35.0, on the Clips page: Download from a link saves a video from YouTube, TikTok (without the watermark), Instagram, X, Reddit, Twitch and about 1,700 more sites, up to 1080p, or just its sound as an MP3, in Downloads\\Premade. The first one fetches the downloader (about 150 MB); it keeps itself up to date.',
      'Convert a file, under it: pick videos, songs or pictures and make an MP4, an MP4 under 10 MB for Discord, WebM, a GIF, MP3, M4A, WAV, FLAC, Opus, PNG, JPG, WebP or BMP. The new file goes next to the old one, never over a file, and it all happens on your computer.',
    ]],
    [108, 'November 3: Aion 2 live, in its tabs', [
      'Aion 2’s Live fight moved into its tabs: DPS has the fight as it happens, its switch and your past fights; Today has your entry tickets; Profile has your party right now, with their class, item level, combat power and gear.',
      'More colour in Aion 2: class icons and colours on the damage bars, each skill’s icon, coloured ticket tiles, and party cards with every gear piece’s icon. Aion 2 has 5 tabs now: Today has the countdown rings, your entry tickets as the game counts them (no more hand-ticked dailies or field bosses) and the news; Settings sits at the end of Profile, and Compare opens from Legion. Your own DPS bar is always in the colour of your Premade theme.',
      'Each class guide shows all six Daevanion boards as the game draws them, with the nodes to open numbered in order and each board’s node priority.',
    ]],
    [107, 'November 2: an Update button', [
      'Desktop app 1.34.3: when a new version is out, Settings, App and the status bar have an Update button. It downloads the update right away instead of at the app’s next check, then restarts into it.',
    ]],
    [106, 'November 2: Aion 2 live fight', [
      'Desktop app 1.34: the Aion 2 page has Live fight. While you fight, it shows everyone’s damage, DPS, share and crits, and the boss’s HP, live, also on the overlay’s Aion 2 card. Damage over time and pets count for their owner. It reads Aion 2’s traffic like Abyss DPS Meter does, and NC’s rules can ban accounts for that, so it stays off until you turn it on.',
      'Click a player to see their top skills, by name for your party. Past fights keeps every boss kill and longer fight on this PC to look back on.',
      'Your party: each member’s class, level, item level, combat power, server and gear, from NC’s own character pages.',
      'Entry tickets: Odyle, Nightmare, Ascension trial, daily dungeons, Shugo Festival and Dimensional Invasion, updated as you use or gain them, and all of them when you log in.',
    ]],
    [105, 'November 2: a new look', [
      'Premade has a new look: a calmer menu down the left with your name and a mic button at the bottom, and League still at its foot with its pages as tabs along the top. Each page has its name and what it’s for along the top, and its panels, buttons and tabs are tidier.',
      'Ticks are now switches, green when on. All seven themes, Custom included, get the new look.',
    ]],
    [104, 'November 2: voice first, a privacy code, and quieter games while friends talk', [
      'Your voice goes ahead of everything else on your connection, as Discord’s packet priority does, so a screen share or a file doesn’t make it choppy.',
      'Help shows a privacy code for each friend. Calls go straight between your PCs, end-to-end encrypted; if you and your friend see the same code, nobody is listening in between.',
      'Desktop app 1.33: Lower other apps while friends talk (Voice settings, Microphone), as Discord’s attenuation. Your game and music go down while someone you can hear is talking, and come back a second after. It’s off until you pick how much.',
    ]],
    [103, 'November 2: clear, louder voices in rooms', [
      'Voices in a room no longer sound muffled. 3D sound put everyone right in front of you, and there its filter takes most of a voice’s high tones away, so in a room voices now come straight to you, and 3 dB louder. In a game 3D sound works as before.',
      'Your voice now goes out at 80 kbps instead of about 32, so s, f and t sounds come through clearly. Less data and Studio voice stay as they were.',
      'A shared screen’s sound now comes in stereo at 128 kbps.',
      'If Windows is set to turn other sounds down during voice chat, that can make your friends’ voices quiet too. The app tells you once more, and the Open button in Voice settings, Microphone turns it off.',
    ]],
    [102, 'November 1: Premade on your phone', [
      'Open Premade’s website on your phone, or tap an invite link, to join a room: talk, chat, watch your friends’ screens and see your friends. On a phone the menu sits along the bottom, Share invite link opens your phone’s share sheet, your screen stays on while you’re in a room, and what a phone can’t do, like sharing your own screen, is left out.',
      'In a game the phone remote is a second screen: timers, gold, your team’s chance to win, your CS and lane, what to buy next, and all ten players with their rank.',
      'Outside games the phone remote shows your ranks, today’s LP, your last 10 games and a link to your full profile.',
    ]],
    [101, 'October 31: pick your RE4 character in Premade', [
      'RE4 co-op: Play as switches you to Ada, Leon, Ashley and the others right from Premade, with no lobby and no reconnecting. It uses the character swap in ClayBTV’s Multiplayer Mod. In the game also shows whether you’re connected, his mod now goes on as Guest and connects you over Direct Connect by itself, so there’s no sign-in and no address to type, Play puts his mod in by itself (Their mod / Our mod are gone), and a friend’s page shows the host’s address up top, the one to type in Direct Connect. It comes with app 1.28.12, which installs itself.',
    ]],
    [100, 'October 31: RE4 co-op without touching your router', [
      'RE4 co-op now connects through Tailscale, which gets through any router, so no one forwards a port or sends a new address again. Set up and Join install it, and you sign in once. To invite a friend, Share this PC opens Tailscale’s page for your PC: press Share..., paste its link, and Make the invite. Your friend pastes the invite and accepts the share in their browser. Invites made before this don’t work any more: make a new one. It comes with app 1.28.11, which installs itself.',
    ]],
    [99, 'October 31: RE4 co-op without downloading the mod', [
      'RE4 co-op: Their mod no longer needs the mod in your Downloads. Premade brings ClayBTV’s Multiplayer Mod from its own site, shared under the mod’s Nexus permissions with credit, plus REFramework if the game doesn’t have it yet, and checks every file before it goes in. It comes with app 1.28.10, which installs itself.',
    ]],
    [98, 'October 31: RE4 co-op with your friends', [
      'RE4 co-op: Set up makes this PC ready to host after one Windows prompt (private link, firewall rules, router port), and Their mod / Our mod switch which co-op mod is in the game, backing up your saves first.',
      'Invite any friend: Make an invite gives a code for them, they paste it on their own RE4 co-op page and are linked to you after one Windows prompt. Friends shows who is online with their ping, and warns when their game or co-op mod differs from yours. Remove from this PC undoes it all. It comes with app 1.28.9, which installs itself.',
    ]],
    [97, 'October 31: an RE4 co-op page', [
      'A new RE4 co-op page in the menu of the desktop app: it checks everything for playing Resident Evil 4 with a friend through the co-op mod, backs up your saves and starts the game. Setting up the private link and inviting friends come next. It comes with app 1.28.8, which installs itself.',
    ]],
    [96, 'October 30: rooms friends can always find, and instant invites', [
      'Open rooms no longer drop off the Rooms page after two minutes, and stay listed after the friend who made them leaves.',
      'Invites reach your friend’s Premade right away, not up to 30 seconds later.',
      'Click an invite’s Windows notification, or its Join button, to join the room, even from the notification centre. It comes with app 1.28.7, which installs itself.',
    ]],
    [95, 'October 29: “Premade, clip that” anywhere', [
      'Clip anywhere, on the Recording page: tick it and the clip key and “Premade, clip that” save a clip in any app or game, not only League. Clips from outside League are listed there; League’s stay on the Clips page.',
    ]],
    [94, 'October 29: record your screen, like OBS', [
      'A new Recording page in the menu: record any screen or app window whenever you like, not only in League, with what you hear and your mic if you tick it, at up to 1440p and 120 fps. Ctrl+Shift+R starts and stops it from any app. Your recordings are listed there, kept until you bin one, to watch, skip around in and cut.',
    ]],
    [93, 'October 29: Aion 2 DPS tracker, timers, a daily checklist and a gear checkup', [
      'A DPS tracker on the Aion 2 page: while Aion 2 is open, the desktop app reads each fight off the game’s Combat Analysis (Ctrl+X) once it’s over: battle time, DPS, total damage, target and top skills. The DPS page charts your best DPS each day and puts your friends’ best next to yours.',
      'Timers on the Aion 2 page: the daily and weekly resets, Shugo Festival, Dimensional Invasion and your server’s field bosses. When anyone in your legion marks a boss kill, everyone sees when it’s back, and Premade warns you 5 minutes before.',
      'Checklist: each character’s dailies and weeklies, ticked off with + and −, and what your friends still have to do.',
      'Each character’s Gear tab has a checkup: empty manastone and Theostone slots, Common manastones and items below max enchant. Compare shows the stones too.',
      'Legion and Profile show what each character gained lately, characters have their portraits, and News has Aion 2’s patch notes and maintenance. The tracker now updates every 30 minutes.',
      'In the desktop app, the overlay shortcut (Alt+V) outside a League game puts Aion 2’s next bosses, the daily reset and your dailies left over the game. Aion 2 has to be in Borderless window mode.',
    ]],
    [92, 'October 29: Premade is now a place to hang out, with League on its own page', [
      'Premade now opens on Rooms: join a friend’s room or make one, talk, share your screens and chat. Share screen or app sits at the top of your room, with the screens and chat beside everyone in it.',
      'Friends has its own page in the menu: who’s online, invites and your squad.',
      'Everything League is under the League button at the bottom of the menu, with a tab for each part: Proximity voice (the live map, hearing range, game modes, ready check, League status, room games and your tracking), Profile, Pregame, Game, Overlay, Stats, TFT and Clips. You stay in the same room either way, and proximity still turns on by itself when a League game starts.',
    ]],
    [91, 'October 28: voice and screens for friends who couldn’t connect', [
      'Friends whose home routers can’t reach each other directly now connect through a relay server, for voice and screens. Premade’s old free relay had shut down.',
    ]],
    [90, 'October 28: smoother screen shares for everyone watching', [
      'Each friend now gets your screen at the size they watch it: a small tile gets a small picture, and full screen or a big Pop out window gets the full quality. So with several friends watching, your upload goes further and every share stays sharper.',
      'Screen shares are now sent in H.264, which your graphics card encodes where it can, so your PC works less and the share stays smooth in big fights. A friend whose Premade can’t play H.264 still gets it the old way.',
      'Each screen tile shows the size and frame rate you’re getting, and what holds it back when something does: their upload or their PC.',
      'Pop out on a screen tile puts it in its own small window on top of your other apps. Drag its corner to resize it; Pop in brings it back.',
    ]],
    [89, 'October 28: a friend’s screen share no longer stays stuck loading', [
      'When your screen’s connection to a friend broke, Premade kept waiting on it, so they saw it loading forever. Now it’s sent again by itself within about 10 seconds.',
    ]],
    [88, 'October 28: no more muffled sound in voice chat', [
      'A Bluetooth headset plays everything in phone quality, muffled, while its own mic is on. When Windows’ mic is a Bluetooth headset’s and you have another one (your laptop’s or a webcam’s), Premade now uses that one instead and tells you. You can pick the headset’s mic again in Voice settings.',
      'Your mic now closes once you leave the room (unless clips by voice or enemy timers are listening), so your sound is back to normal right away.',
      'App 1.28.4: Windows turns every other sound down by 80% during voice chat unless you’ve changed that. Voice settings now says so, with a button that opens that setting.',
    ]],
    [87, 'October 28: friends no longer hear themselves on your screen share', [
      'Your screen share’s sound used to pick up everything your PC played, including your friends’ voices coming out of Premade, so they heard themselves back. The Windows app now leaves Premade’s own sound and the Discord desktop app out of the share, and keeps your game and other apps.',
    ]],
    [86, 'October 28: screen share stays sharp', [
      'A room screen share no longer turns blurry after a while. When your PC or upload is busy, it sends fewer frames instead of a smaller picture, so it stays at the quality you picked.',
    ]],
    [84, 'October 27: your main screen shared by itself', [
      'Share my screen by itself now shares your main screen when you join a room, and switches to League’s screen share (with the minimap tracker and callouts) only once a game starts. When the game ends and you’re still in the room, it goes back to your main screen.',
    ]],
    [83, 'October 27: Remote help', [
      'Remote control is now its own page, Remote help, like AnyDesk: no voice room or screen share needed. Your friend presses Get a code there and you type it in, or you press Control next to them in Friends.',
      'They still say yes or no first, in a box that waits until they open Premade, and only after their yes do you see their screen. The red bar, Pause, Stop, Ctrl+Alt+X, Ctrl+V paste and the 10 minute end all work as before. Each code works once.',
      'Request control is gone from room screen tiles; Point stays there. The friend being controlled needs the desktop app updated to 1.28.',
    ]],
    [82, 'October 27: Aion 2', [
      'A new Aion 2 page: your group’s Aion 2 tracker, with everyone’s combat power, gear, skills and Daevanion boards.',
      'Each character’s Overview starts with Next upgrade: which skill your next skill point goes to, the stigma to get next and where to spend Daevanion points, for Gladiator and Templar.',
    ]],
    [81, 'October 27: faster Mayhem augment ratings', [
      'ARAM: Mayhem’s augment cards are read faster. A rerolled card’s rating shows in about half a second instead of several, since only the card that changed is read again, and nothing is read while the cards sit still.',
      'After you reach level 7, 11 or 15 it keeps watching until you’ve picked (5 minutes at most), so the ratings come up as soon as the cards do, whether you die or walk back to the fountain.',
    ]],
    [80, 'October 26: point at a friend’s screen, and a better remote control', [
      'Point on a friend’s screen tile: your pointer shows on their screen with your name, and a drag draws a line that fades after 3 seconds. It only draws, so it works inside games too (in Borderless), where remote control can’t.',
      'Remote control: they can Pause it from the red bar and Resume without ending it, and it ends by itself after 10 minutes nobody uses it. Your Ctrl+V pastes what you copied on your PC into theirs.',
      'When the window in front on their PC runs as administrator, or Windows shows them a security prompt, your tile says so instead of your clicks doing nothing. Both need their desktop app updated.',
    ]],
    [79, 'October 26: control a friend’s PC', [
      'Request control on a friend’s screen tile, and once they allow it, your mouse and keyboard work their PC, like TeamViewer. Click their screen to start, or Full screen to see all of it.',
      'They always say yes or no first, in a box that waits until they open Premade, so a key pressed in a game can’t answer it. A red bar at the top of their screen shows who’s in control, and Stop on it or Ctrl+Alt+X ends it at once. It also ends when they stop sharing.',
      'The friend being controlled needs the desktop app, updated, and must be sharing their whole screen. Keys go by their place on the keyboard, so with the same layout on both PCs (AZERTY and QWERTZ too) the letters come out right.',
    ]],
    [78, 'October 25: a tidier Premade', [
      'Pick’em, the 1v1 referee and the Queue quiz are gone, so the Voice page has less in it.',
      'The Features page has fewer, clearer cards: features that showed the same thing in several places are now one card each, like Callouts, Scouting, Screen share, Your build and Your patterns.',
    ]],
    [77, 'October 25: screen shares and rooms stay connected', [
      'A screen share in the room no longer cuts off and reconnects when the picture stays still or a Premade window is minimized. It only restarts when its connection really breaks.',
      'A short hiccup in someone’s connection, like a busy upload while sharing a screen, no longer drops them from the room. Premade waits 10 seconds before reconnecting them.',
    ]],
    [76, 'October 23: steadier Mayhem overlay ratings', [
      'Mayhem ratings now stay visible through brief OCR misses, and each badge is anchored to its own card. Description text is filtered out to reduce misplaced ratings.',
    ]],
    [75, 'October 23: Mayhem ratings from DeepARAM', [
      'Mayhem augment cards now use DeepARAM’s champion-specific pick rates and tiers for patch 26.21. Choose pick rate and tier or tier only in Settings > Overlay. Source: https://deeparam.com/tier-list.',
    ]],
    [74, 'October 23: Mayhem ratings inside the cards', [
      'Mayhem pick rates now sit inside each augment card near its bottom edge.',
    ]],
    [73, 'October 23: a dedicated ARAM: Mayhem overlay', [
      'Premade detects ARAM: Mayhem from League’s game mode or queue and uses its own augment-card reader and transparent overlay layer. TFT ratings no longer run on Mayhem cards.',
    ]],
    [72, 'October 23: Mayhem rates use your champion', [
      'The overlay now matches champion pick-rate data by Riot ID or display name. If it cannot resolve your champion’s data, it says so instead of showing the all-champion rate.',
    ]],
    [71, 'October 23: smaller Mayhem ratings on the augment cards', [
      'Mayhem ratings now sit higher on the augment cards and take up less space.',
    ]],
    [70, 'October 23: Mayhem augment rates show zero clearly', [
      'When ARAM: Mayhem has no recorded pick rate for an augment on your champion, its overlay now labels it “0% pick rate” instead of “rarely picked.”',
    ]],
    [69, 'October 23: share any screen, and cleaner Mayhem overlay ratings', [
      'In a voice room, Share screen or app lets you share an open app window or an entire display. League screen sharing stays separate and keeps minimap tracking.',
      'The Windows overlay now fits small displays and ignores stale placement requests when screens change. Mayhem ratings stay anchored under detected augment names with transparent backgrounds, and detection checks more often.',
      'Frozen incoming screen shares recover by restarting the stuck video connection.',
    ]],
    [68, 'October 23: remembered voice controls and easier room and screen sharing', [
      'If a voice connection to the room server drops, Premade retries with a growing delay instead of hammering the server, and retries right away when your internet comes back. Voice with people already connected keeps working.',
      'Your per-person volume and mute choices are remembered on this computer when that friend returns.',
      'While sharing, the website can reopen its screen picker without stopping your current share unless you choose a new one. In the Windows app, Choose a different screen takes you to Settings > Screen; choosing a screen restarts the share. Screen audio status explains whether sound is shared and whether Discord desktop audio is filtered.',
      'Find an open room by its code, player count or game status. Rooms in a game with more players appear first, and Refresh checks the list now.',
    ]],
    [67, 'October 22: clearer voice recovery, room status and louder voices', [
      'Voice cards now show when someone is reconnecting and when their voice recovers. Help can copy network, audio-buffer and recovery details without including room codes or names.',
      'Open rooms show how many players are inside and whether they are waiting or in a game. You can turn each player up to 400%; new room voices start at 150%.',
      'Screen-share audio is on by default. Discord desktop audio remains filtered in the Windows app, and the Voice page reports when sound is shared or muted. Audio output devices refresh when a headset is plugged in or removed.',
    ]],
    [66, 'October 22: Windows voice invites and open rooms', [
      'Voice-room invites can now arrive as Windows notifications. Click one to open Premade and join the room.',
      'Rooms you create appear under Open voice rooms on the Voice page while they are active and unlocked. Anyone can join from the list without a code.',
    ]],
    [65, 'October 22: Discord audio filtered from screen shares', [
      'In the Windows app, screen-share sound now keeps game and other system audio while excluding the Discord desktop app and its child processes. If Windows cannot start the filter, screen-share sound stays muted. Browser sharing still uses normal audio capture.',
    ]],
    [64, 'October 22: screen-share sound controls and voice recovery', [
      'Screen-share sound is now off by default, because Windows includes Discord and other apps in the sound mix. Turn it on under Players only when you want the room to hear that mix.',
      'A voice connection that reaches the failed state now closes and reconnects right away instead of staying stuck.',
      'Faster voice uses a shorter playback buffer when the browser supports it. Help shows the measured network delay and audio buffer when available.',
    ]],
    [63, 'October 22: sound with screen share, and sharing as you join', [
      'A shared screen can come with its sound: the game, music or a video. Premade’s own voices are taken out where the capture API supports it. Each screen tile on the Voice page has its own volume, and you can mute one there.',
      'The desktop app now shares your screen by itself as soon as you join a room, not only once a game starts. Stop sharing keeps that room unshared. Untick Share my screen by itself in Voice settings, In a game, to stop it.',
    ]],
    [62, 'October 22: a clip editor in Premade, and K/D/A on your clips', [
      'Open in Editor, in the clip player, now opens Premade’s own editor instead of Windows’ video app: cut it with the white handles, slow it down or speed it up, make it square, phone-shaped (9:16 for TikTok and Shorts) or 4:5, zoom in and move the picture, and write a caption on it. You see it as it will be saved, and Save the cut keeps it as a new clip.',
      'Every clip and match video card shows your champion and your K/D/A. Match videos from before today show the champion only.',
      'The full screen button on the player works now. Until app 1.21 installs itself (the next time you start Premade), it fills the Premade window instead.',
    ]],
    [61, 'October 22: past voice sessions', [
      'Past sessions, under the chat on the Voice page, keeps every voice room you’re in: when, who was there, and the whole chat with its pictures and videos. Open one to read it again. They stay on this computer for 30 days, then they’re deleted. Untick Keep my voice sessions to stop.',
    ]],
    [60, 'October 22: match videos as cards, and highlight icons', [
      'Each match video on the Clips page is now a card: a picture from the game with its length in the corner, its name, then when, its size and how many highlights it has. Click the picture to watch it, or ▶ Highlights to play them one after another.',
      'The highlights are on the player’s timeline instead, each with its own icon: a sword for your kill, crossed swords and a number for a multikill, a skull for a death, a shield for an assist, a crown for an Ace, and the Dragon, Baron, Herald, Voidgrubs, tower or inhibitor. Red ones went against you.',
      'Clicking a highlight now jumps right to it. It used to start the video from the beginning.',
      'Assists count as highlights from app 1.20, which also lets Premade skip around in long videos without loading them whole; it installs itself the next time you start Premade.',
    ]],
    [59, 'October 22: only friends who are online', [
      'Friends on the Voice page lists only friends with Premade online now. Show offline friends, under the list, shows the rest.',
      'Leaving a room no longer pulls you back into it when a friend in your League lobby had just invited you.',
    ]],
    [58, 'October 22: room chat like Discord', [
      'Send pictures, GIFs and videos in the room chat: paste them, drop them on the chat or press +. They go straight from your PC to your friends’, never through our server, up to 50 MB each. Send to room on the Clips page sends a clip.',
      'Point at a message to reply to it, react with an emoji, or edit or delete your own. Up arrow edits your last message.',
      'Type @ to mention someone: they get a popup even in a game, and the message is highlighted for them. @everyone pings the whole room.',
      '**bold**, *italics*, `code` and ||spoilers||, links to pictures, videos and YouTube show inline, you see who’s typing, and whoever joins sees the last 30 messages.',
    ]],
    [57, 'October 22: friends with League closed, and who’s online', [
      'Friends on the Voice page now keeps your League friends, so they’re there to invite even when League is closed.',
      'Each friend with Premade says Online, with a green dot on their face, when their Premade is open, or Offline with when it was last open.',
    ]],
    [56, 'October 22: ARAM: Mayhem pick rates from arammayhem.com', [
      'The bars on ARAM: Mayhem’s augment cards now show each augment’s pick rate on your champion, from arammayhem.com’s data, so every card has a number from your first game instead of “few games”. A champion they have no numbers for shows the rate on all champions.',
      'A card that’s a known combo with your champion says so under its bar: God combo, Strong combo, Hidden tech or Fun combo, or Trap in red.',
      'Premade no longer sends your Mayhem games to our server.',
    ]],
    [55, 'October 21: a new video player, and sharper, smoother recordings', [
      'Clips and match videos now play in a new player: play, time, sound, speed and full screen on the video, and under it a timeline with timestamps, your highlights marked just above them (click one to jump there), and a strip of pictures with white handles to cut it. Open in Editor and Audio sit underneath. Watch on a match video opens it here too.',
      'Recordings were blurry and choppy because they were made twice over by your processor while League ran, so the app lowered them. Now one recording makes both clips and match videos, by your graphics card when it can, at the quality you pick: 720p, 1080p or 1440p, at 30, 60 or 120 fps (Clip settings, Recording). Match videos use it too, so they’re much sharper, and bigger: the setting says how big 30 minutes is.',
      'Your screen share has the same choice, under Players on the Voice page, for everyone watching your screen in the room.',
      'Needs app 1.19, which installs itself the next time you start Premade.',
    ]],
    [54, 'October 21: who has Premade, in Settings', [
      'Whoever runs Premade can now see who has it right in Settings, at the end of Our server, with the owner key. Nobody else can open it.',
    ]],
    [53, 'October 21: more ARAM: Mayhem games for the augment pick rates', [
      'Premade now also sends the ARAM: Mayhem games already in your League match history, as far back as League keeps them, not only new ones. Each game counts once, with every player’s champion and augments and no names, so the pick rates on Mayhem’s augment cards fill in much sooner.',
      'It runs once a day while you’re not in a game, slowly, so League stays quick.',
      'Each Mayhem card now shows its pick rate over a bar, longest for the most picked augment, which glows gold, so the favourite stands out at a glance.',
    ]],
    [52, 'October 21: watch each other’s screens in the room', [
      'While you share your screen, everyone in your room sees it on their Voice page by itself. In a game only your own team does, never the other team, and you’re told who’s watching. Hide on a screen hides that person’s until you press Show screen on their card.',
      'On unless you turn it off: Let the room watch my screen, under Players on the Voice page. Off, your screen isn’t shown to anyone, and you still see theirs.',
    ]],
    [51, 'October 21: your friends, and invites to your room', [
      'Your group, on the Voice page, has a Friends tab: your League friends (in the desktop app) and anyone you add by Riot ID, with who has Premade and who has it open right now.',
      'Invite a friend who has Premade and their Premade pops up an invite to your voice room: one click and they’re in, no code to send. Not in a room yet? It makes one first.',
      'When a friend with Premade joins your League lobby, their Premade joins your voice room by itself, and yours joins theirs when you join their lobby. Turn it off with the box under Friends.',
      'Profile lists your friends too: click one to open their profile.',
    ]],
    [50, 'October 21: your League screen shared by itself', [
      'In the desktop app your League screen is now shared by itself in every game, even when you open Premade mid-game, so the minimap tracker, callouts and the surrender vote pop-up just work. No need to press Share League screen.',
      'It doesn’t turn voice on: you’re heard only in a room you joined or Join my game’s room picked. Turn it off in Voice settings, In a game, or press Stop sharing to leave that game unshared.',
    ]],
    [49, 'October 21: overlay fixes', [
      'Hiding the overlay with Alt+V now lasts for that game only: it used to stay hidden in every game after, with no ranks on the loading screen and no card after the game.',
      'With app 1.18: picking another screen in Settings moves the overlay there right away, and when League changes your screen’s resolution or a screen is plugged in or out, the overlay goes back where you put it instead of being moved for good.',
    ]],
    [48, 'October 21: a voice for your callouts', [
      'Spoken callouts can use any voice your computer has, including a girl’s voice (on Windows, Zira). Pick it on the Overlay page, Callouts, under “Read callouts out loud”, and press Try it to hear it. It’s free and stays on your PC.',
      'Fixed: an enemy who died in your jungle was called out as an invader again when they came back to life in their base.',
    ]],
    [47, 'October 21: see and change your build', [
      'What to buy next no longer suggests an item you already have: tier 3 boots like Gunmetal Greaves count as boots, and Muramana, Seraph’s Embrace and Fimbulwinter count as the Manamune, Archangel’s Staff and Winter’s Approach they grew from.',
      'Your whole build now shows in champ select once you have a champion, and on the Game page in a game: the items in order, which you have and which is next, how many games had each one, and why Premade picked it (what players at your rank buy, and what the games with its first three items won).',
      'Change it to your liking: move items up or down, take them out or add others. Your build is kept for that champion and role, and what to buy next, the coach and League’s shop go by it. Back to Premade’s build undoes it.',
    ]],
    [46, 'October 21: Premade starts with League', [
      'Tick “Start with League” in Settings, App: Premade waits in the background from when Windows starts, and its window opens by itself when League’s client does. If Premade was already open behind other windows or in the taskbar, it comes back. Comes with app 1.18, which installs itself.',
    ]],
    [45, 'October 21: every match recorded, with its highlights', [
      'The Clips page has Whole matches and highlights: tick Record every match and the app records each game you play by itself (not Practice Tool), at 720p, about 300 MB for 30 minutes.',
      'Each match lists its highlights from League’s own game events: your kills, multikills and deaths, Aces, Dragons, Barons, Heralds, Voidgrubs, towers and inhibitors, with when they happened. Click one to watch it, or Play highlights to watch them one after another. Save the cut keeps one as a clip. Watching them in Premade needs app 1.18; older apps open the video in your video player.',
      'Saved, at the top of the Clips page: press Save on a clip or a match video and it’s kept there, never moved to the Recycle Bin (match videos otherwise go after the days you pick).',
      'Clip settings, Recording, has Change folder: pick where clips and match videos are saved (app 1.18). What’s already saved stays where it was.',
    ]],
    [44, 'October 20: righter callouts, and Alt+V for the overlay', [
      'Alt+V now shows everyone’s rank in a game and hides or brings back the overlay (it was Ctrl+Shift+O). You can still change it in Settings, Keyboard shortcuts. App 1.17 makes the overlay shortcut work every time: Windows used to skip it while you also held Shift or Ctrl (attack move, levelling an ability) or when another app had taken it, and holding it a moment too long flipped the overlay twice.',
      'Callouts are right more often: “heading your way” only when their jungler walks straight at you, not when you walk toward them or they pass by; no “Jungler in mid” for a jungler in a base; their jungler stays their jungler after selling the jungle pet, so they’re never called a missing laner; dead players come back on League’s own respawn timer; and a jungler or gank callout that waited more than 4 seconds behind another is dropped instead of showing late.',
    ]],
    [43, 'October 20: augment ratings for TFT and ARAM: Mayhem', [
      'TFT’s augment cards now show each augment’s tier, S to D, from its average place in the games Premade players played this set. Until an augment has 20 games counted, the card shows your own average with it, as before.',
      'ARAM: Mayhem’s augment cards show how often players took each augment on your champion. Tick “How often players take each augment” on the Overlay page: the desktop app reads the cards off your screen, and what it reads stays on your PC.',
      'The numbers come from Premade players’ own games: after each Mayhem game and when your TFT games load, Premade sends our server each player’s champion or place and augments, with no names. The more games, the better the numbers.',
    ]],
    [42, 'October 20: Premade moves to GitHub', [
      'Premade’s site is now at rayn16.github.io/Premade, on GitHub’s free hosting, because the old site used up its free updates for the month.',
      'App 1.16 moves there by itself and brings what Premade saved with it: your settings, LP and game history, notes and the rest. Pair the phone remote again from the new address.',
    ]],
    [41, 'October 20: ratings on TFT’s augment cards', [
      'When you pick an augment in a TFT game, the overlay puts on each card your average place with it in your last 20 games. Tick “How I placed with each augment” on the Overlay page: the desktop app reads the cards off your screen, and what it reads stays on your PC.',
    ]],
    [40, 'October 20: your chance to win in a surrender vote', [
      'When a surrender vote starts, your team’s chance to win pops up beside League’s vote box, with the gold, kills and towers it comes from, so you know what you’re voting on.',
      'Premade sees the vote box on your League screen, so the pop-up needs your screen shared, as for proximity voice (Share League screen on Voice) or the callouts.',
    ]],
    [39, 'October 20: champ select on your phone', [
      'After you accept a match, the phone remote shows champ select as League does: both teams with their champions and whose turn it is, the bans and the seconds left. Names show only where League shows them.',
      'Pick or ban from your phone: the best picks or bans for you, or any champion you may, found by name or role. Lock in, answer trades or dodge, and in ARAM take a champion from the bench or reroll.',
      'Change your runes on your phone, starting from Riot’s page or the most popular one for your champion, or rune by rune, and your summoner spells and skin. Skins need app 1.15 too.',
    ]],
    [38, 'October 20: practice tools, whole games on video and champion colours', [
      'Combo trainer: in Practice Tool, tick it on Game and the overlay shows your key presses with the time between them, then each combo’s time against your best on that champion.',
      'Jungle clear timer: in Practice Tool, buy a jungle pet and clear your camps. Each camp is timed against your best clear, and Game keeps your clears.',
      'Keep every game as a video, in Clip settings: each game at 720p, about 300 MB for 30 minutes, for the days you pick. They’re on the Clips page, and you can skip around in them in any video player.',
      'Settings > Look: Main colour from the champion I’m playing takes Premade’s colour from your champion’s splash art.',
      'The combo trainer and game videos need app 1.15, which installs itself the next time you start the app.',
    ]],
    [37, 'October 20: your group, League chat and Discord', [
      'Your group, on the Voice page: make a squad with your friends, and Call the squad tells all of them you want to play, with your room’s code, in Premade and on their phone. They answer In 10 or Not tonight, and phones can ping when one of you starts a game or ranks up.',
      'Pick’em: guess the winners of Worlds’ and the big leagues’ matches with your squad, a point for every right guess.',
      'In your room: a goal board with everyone’s rank goal and how close they are, and Best roles in Room games, which hands out roles by what each of you wins most in.',
      'League chat on Pregame and the phone remote: read and answer your League friends’ messages and party invites, and show your Premade room in your League status. It comes with app 1.15, which installs itself.',
      'Your Discord server: paste a webhook link in Settings, and your game results, rank-ups and clips under 10 MB post themselves.',
    ]],
    [36, 'October 20: builds at your rank, one-tricks and pros', [
      'Builds at your rank: our server now counts Emerald and Diamond games in Europe West and North America too. Below Master, champ select’s runes, spells and build come from those once your champion has enough of them. Pregame settings, Runes and items, can pick Challenger and Grandmaster games instead.',
      'The tier list and champion pages have Games from, to switch between Challenger and Grandmaster games and Emerald and Diamond games.',
      'Champion pages show One-tricks, the high elo players with the most games on that champion and what they take, and Pro players, pros’ latest solo queue games with their items, from Leaguepedia’s player list.',
      'Champions to try, in Stats > Champions: for the champions you play most, the ones the same high elo players play. Champion pages have them too.',
      'When to stop, in Stats > You: your win rate after a loss, 2 and 3 losses in a row, and in your first to fifth game of the day.',
      'These fill in over the next days as our server counts.',
    ]],
    [35, 'October 20: help while you’re dead, and your chance to win', [
      'While you’re dead on Summoner’s Rift, the tips for your lane from champ select come back on the overlay and the Game page: your notes, how high elo players do in the matchup and Riot’s tips.',
      'What to buy next: while you’re dead or in your base, the next item for this game, from what players at your rank build on your champion and the other team’s damage and items, like “Next: Zhonya’s Hourglass · armor against Zed and Talon”.',
      'Your team’s chance to win, live at the end of the timers line on the overlay, from the gold, kills, towers, dragons, Baron, Elder and inhibitors.',
      'Watch a friend’s screen in a corner while you’re dead, if they let you in Voice settings, In a game. Only friends in your room on your team in the same game.',
    ]],
    [34, 'October 20: dodge, an avoid list and ladder places', [
      'Dodge leaves champ select in one click without closing League. It still counts as a dodge, so it asks twice.',
      'An avoid list for players you never want to play with again: Avoid beside their name in champ select, on Game or in a game report. They’re flagged in champ select when League shows their name, on the loading screen and in a game.',
      'Lock in before time runs out: when your pick timer is almost up, Premade locks in the champion you’re hovering, so you never dodge by accident. Turn it on in Pregame settings.',
      'Each team’s average rank and which team is favored, on Game, on the loading screen and in any live game you look up.',
      'Profile shows your place on the ladder at every rank, like “Top 14% of EUW · about #420,000”, and a rough idea of your hidden MMR from the ranks in your games and the LP you win and lose.',
    ]],
    [33, 'October 20: timers, a coach and customs', [
      'Enemy timers: say “Premade, mid flash”, “Premade, top ultimate” or “Premade, their red” in a game, or tap them on your phone remote, and everyone in your room sees the countdown with the objective timers.',
      'Power spikes like “Zed is level 6” and “Jinx finished Infinity Edge”, a coach with a tip now and then (with an I’m new setting that says why), and a jungle clock like “Lee Sin likely topside around 3:15”. All on the Overlay page, Timers and coach, and off until you turn them on.',
      'Customs with friends, in your room: an inhouse ladder that Balance teams uses, Fearless series where nobody picks a champion twice, and a 1v1 referee that calls the winner and keeps everyone’s record.',
    ]],
    [32, 'October 20: TFT helpers', [
      'A roll calculator on TFT: your chance to hit a 2 or 3 star with the gold you have, at your level, counting the copies already taken.',
      'Item recipes on TFT: what every pair of components makes, with the items you put on your comp’s champions ringed in gold. Tick TFT item recipes on the Overlay page to see them over your TFT games too.',
      'My comps puts the comps closest to your board first, with who you still need. In a game, press Snapshot in League’s Team Planner, copy its code and paste it on the TFT page to check.',
      'Your TFT games list the augments you take most and how you place with them.',
    ]],
    [31, 'October 20: who has Premade', [
      'Our server now keeps a list of who has Premade, for whoever runs it: the League accounts, voice name and app version on each device, and when Premade was first and last opened there. Settings > App can turn it off, and its Privacy Policy has the details.',
    ]],
    [30, 'October 20: the Overlay page', [
      'The overlay has a page of its own, Overlay in the menu, with everything it can show and a Layout: drag each part anywhere on a picture of your screen and size it, and the rest stays together.',
      'Your lane: beside your CS counter, your CS and item gold against the player in your lane, like “vs Zed: CS +6 · gold +0.3k”.',
      'After a game, a card over League’s end screen with the LP you won or lost, your score and the clips you saved.',
      'New callouts, all off until you turn them on: their jungler heading your way, missing laners like “Zed missing from mid”, enemies in your jungle, and a list of who’s off your minimap and for how long. They can be read out loud too.',
    ]],
    [29, 'October 20: a TFT page', [
      'TFT has a page of its own. Build a comp or open any team code, then Copy team code and paste it in League’s Team Planner.',
      'Save comps in My comps, and send one to your voice room: team codes in the chat get a Copy team code button.',
      'Your TFT ranks, your last 20 games with the traits you play most, a team code for each final board, and this patch’s shop odds.',
    ]],
    [28, 'October 20: the Features page', [
      'Features, the new page at the bottom of the menu: everything Premade can do, where it is and how to set it up. Show me takes you straight to it.',
      'Get set up, at the top of Features, shows what’s done and what’s left before a game with friends: the desktop app, your name, mic, room, screen and League in Borderless.',
    ]],
    [27, 'October 20: minimap reminders and their jungler', [
      'New to League? The Overlay page can remind you to check your minimap, and call out when the other team’s jungler shows up on it. Both are off until you turn them on.',
      'Game reports show where their jungler was in the first 14 minutes, and which of your team’s deaths they were in on.',
    ]],
    [26, 'October 20: voice fixes', [
      'Unplug or switch your headset mid-game and Premade picks up the new mic by itself, so your friends keep hearing you.',
      'Voice that drops after a Wi-Fi blip reconnects as soon as the connection breaks, instead of at a check up to 15 seconds later.',
      'Big fights stay clear: everyone’s voices go through a limiter, so five people yelling at once no longer crackle.',
      'When a friend’s connection gets bad, your voice goes to them in lower quality by itself, and back up once it recovers, without reconnecting.',
      'Set the gate for me, by the noise gate in Voice settings, listens to your room for 3 seconds and sets the gate for you. Premade also tells you when your mic is so loud it crackles.',
      'Premade spots a Bluetooth headset’s phone-quality mic and says how to fix it.',
      'If a friend’s speakers send your voice back to you, you’re both told, with how to fix it.',
      'Pick how voices fade with distance: Fade, under Hearing range on the Voice page, has Normal, Gentle, Realistic and Sharp.',
    ]],
    [25, 'October 20: room passwords, host mutes and new modes', [
      'Locked rooms are safer: only the host changes the game mode, and our server checks the room’s password too (as soon as it’s updated), so nobody without it gets through to anyone in the room.',
      'The host can mute a noisy mic for the whole room with Mute for all on that player’s card: a fan, a TV or loud keys. That player sees why.',
      'Legends has more moments: Herald, Voidgrubs, and the towers and inhibitors your team takes change your voice too.',
      'Showdown, a new game mode: when you and one enemy are alone near each other, everyone else fades, so you hear only each other. It needs the desktop app.',
      'Voice swap: guess who’s really behind each voice. Right guesses score at each reveal.',
      'MVP vote: after a game with friends in voice, everyone votes for the MVP, who wears a crown on their card next game.',
      'The queue quiz has new questions: ability icons, splash art close-ups, item pictures, and champion stories with the name blanked out.',
    ]],
    [24, 'October 20: Profile and Stats', [
      'Pick a rank goal in Stats > You, under Ranked: it says how many wins it takes at the LP you usually win. Your rank cards on Profile show it too.',
      'Rank cards also show what League’s client warns about: placement games left, days until decay from Diamond up, and when one loss can drop you a division.',
      'More than one League account? Each keeps its own profile, LP and games. Account, on Profile and in Ranked, switches between them.',
      'Filter your match history in Stats > Games by champion, role, result, friend or date, or search for a champion or a player.',
      'On anyone’s profile, Compare with me puts the two of you side by side, with your record together. Every profile has a Champions table that grows as you load older games.',
      'From Monday, Profile has a card about your last week: your games, LP, best champion and the stat you improved most.',
      'Stats > Champions has your champion pool, to keep, practice or drop, and your duo and party picks: the champions and roles that win most with each friend.',
      'The players you follow in Stats > Players get a feed of their latest games, rank-ups and pentakills.',
      'On a new patch, a popup lists what changed for the champions you play.',
    ]],
    [23, 'October 20: app 1.13 and the test version', [
      'Settings > App has “Use the test version”: new changes reach you there first, before everyone gets them. The status bar shows when you’re on it, with a link back to the normal version. App 1.13, which installs itself, remembers your choice when it restarts.',
      'Premade has Terms of Use and a Privacy Policy, linked from Settings > App.',
    ]],
    [22, 'October 20: more in your game reports and trends', [
      'Game reports have Riot’s extra numbers for everyone: skillshots hit and dodged, allies saved, turret plates, time spent dead and vision against their lane opponent. How you played and Stats > Trends have them too.',
      'How you played compares your damage, gold, CS and vision a minute with high elo players, and each report ranks every player’s game against high elo games on the same champion in the same role. These fill in as our server counts new games.',
      'Stats > You shows your comebacks and throws (games won from 1k gold behind at 15 minutes, or lost from 1k ahead) and your win rate in short and long games, overall and on each champion.',
      'In any game report, Runes and Items save that player’s rune page or build in League, like a friend’s who carried.',
      'From patch 26.21 Riot lets only League’s own match history download replays. If Premade can’t download one then, the report says so, and the patch check in Settings > App shows whether it still works.',
    ]],
    [21, 'October 20: champ select helpers', [
      'The draft board ranks safe blind picks higher: while their laner isn’t picked yet, champions that are easy to counter in that lane in high elo come lower.',
      'When high elo players take another rune page against your laner, one button in champ select puts that page on.',
      'ADCs and supports get tips against both enemy bot laners, not only the one in their own role. They fill in over time, from the games our server counts since October 19.',
      'Tier list: click a champion to open its page, and arrows show the champions rising or falling since last patch. Ban rates come once our server counts bans.',
      'Pregame has a matchup explorer: pick any two champions to see how that matchup goes in high elo, with gold and CS at 10 minutes, runes, spells and items. Like all tips, it hides during a game.',
      'When League is in Fullscreen, where the overlay can’t show, the ready check and Pregame switch it to Borderless in one click. It needs app 1.13, which installs itself.',
    ]],
    [20, 'October 20: phone notifications, chat on your phone and a CS drill', [
      'The phone remote can tell you when a match is found, even with the phone’s screen off or the remote closed: tick “Tell me when a match is found” on your phone. On an iPhone, open the remote from its home screen icon first.',
      'Room chat is on the phone remote too, to read and write while you’re away from your PC in queue.',
      'CS drill on the Game page: last-hit in a Practice Tool game until 10:00 and Premade saves your CS, so you can see yourself improve.',
    ]],
    [19, 'October 20: the minimap tracker', [
      'Premade finds your minimap on the left side of the screen too, if you moved it there in League’s Interface settings.',
      'After a recall, Premade follows you in your fountain at once, instead of about 3 seconds later.',
      'Walls, the river and bushes now line up with your minimap. They were about 5% off, so a voice could be muffled by a wall that wasn’t there.',
      'While you hold F2 to F5 to look at a teammate, Premade doesn’t take them for you. This needs app 1.13, which installs itself.',
    ]],
    [18, 'October 20: clips by voice', [
      'Say “Premade, clip that” in a game and Premade saves a clip, or record a phrase of your own. Turn it on in Clip settings, under your clips on the Clips page, where all the clip settings are now.',
      'The speech recognition runs on your computer, so nothing you say is sent anywhere. The first time, it downloads its English speech model, about 40 MB.',
    ]],
    [17, 'October 19: a Custom theme, App size and a new logo', [
      'Settings > Look has a Custom theme: pick your own background and text colours, with your main colour, and Premade keeps every text readable whatever you pick.',
      'Settings > Look has App size too: make the whole app bigger or smaller, from 70% to 200%.',
      'Premade has a new logo, the team crest. The app’s own icon changes with app 1.12, which installs itself.',
      'Look up any player on Profile by their Riot ID, in the box beside your name.',
      'Profile has about 30 more tags, the gold ones just for fun, and your past ranks stay after League closes.',
      'Players found through League now show their live game, ranks and older games on Profile.',
      'Settings has no more gaps between its boxes.',
    ]],
    [16, 'October 19: app 1.11, your lobby on Pregame', [
      'Pregame runs your lobby now: pick the game to play from the queues League has open, your two roles, invite your League friends who are online, and leave the lobby. It needs app 1.11, which installs itself.',
    ]],
    [15, 'October 19: red and black, the draft, past ranks and how you played', [
      'Premade is red and black now. Settings > Look has six themes (Red and black, League blue and gold, Light, Purple, Green, Black and white), a main colour of your own, and Light while your computer is in light mode. The in-game overlay takes your theme’s colours too.',
      'Champ select has the draft: both teams by role, each champion with its score and each team’s total, and every champion ranked for whichever role you pick, by its high elo win rate (Meta), how it does against their champions and with yours (Matchups) or both (Balanced). Type anywhere on Pregame to find a champion, click one to hover it and again to lock it in, and right-click one to make it a favorite.',
      'Profile: past seasons’ ranks under the name, this season’s peak, a Tags panel, a Roles panel and multikill and first blood badges on games.',
      'After a game: how you played, on the Game page and in every report: against your usual, high elo and your lane opponent, what stood out, where you died and the objectives.',
    ]],
    [14, 'October 19: everyone’s rank on the loading screen, and tips for your lane', [
      'On League’s loading screen the overlay shows all ten players, like Porofessor: your team on the left at the top and theirs below, each with their rank, their record on their champion and tags such as a win streak or a first time on the champion. It needs app 1.10 and League in Borderless mode.',
      'In a game, the overlay shortcut (Alt+V unless you changed it) shows everyone’s rank again. Press it again to hide the overlay, and once more to bring it back.',
      'Tips for your lane: in champ select and on the loading screen, tips for your champion against the one in your lane. How the matchup goes in high elo (with gold and CS at 10 minutes), the runes, spells and early items high elo players take in it, your own games against it, its range and damage, Riot’s own tips for both champions and your matchup note. Riot’s rules keep tips out of the game itself.',
    ]],
    [13, 'October 19: queues, TFT and live games', [
      'Profile has a tab for each queue: All, Solo/Duo, Flex, Normal, ARAM and TFT. Each lists that queue’s games with their own record, and loads older ones when fewer than 20 are known.',
      'TFT on Profile: TFT, Double Up and Hyper Roll ranks, and TFT games with the place, level, traits, units, items and augments. They come from League’s client, so in the desktop app while League is open (app 1.9), for you and players on your server.',
      'When someone you look up is in a game, Profile shows everyone in it with their rank. Click a name to open that player’s profile.',
      'ARAM and ARAM: Mayhem: champ select shows which bench champion suits you best, from your ARAM games, your mastery and what your team lacks. Click one to take it; Reroll is there too.',
      'ARAM: Mayhem: when you pick an augment (at the start, at levels 7, 11 and 15, and while you’re dead), the overlay says what kind suits your champion. The Game page shows it all game.',
      'Premade comes to the front when a match is found (app 1.9; you can turn it off in Pregame settings).',
    ]],
    [12, 'October 19: older games on Profile', [
      'Profile lists your last 20 games, and Show more games loads older ones 20 at a time, going back months: from League’s client while it’s open, then from Riot, as far back as Riot keeps them.',
    ]],
    [11, 'October 19: Pregame', [
      'Pregame is a new page in the app with everything before a game: the queue, accepting matches, champ select, Clash and the phone remote, with their settings at the bottom. It opens by itself when a match is found, and Game opens when the game loads.',
      'Best picks for you in champ select now weigh how each champion does in your role in high elo and against their champion in your lane, your own games on it and what your team lacks, and say why. Bans for you adds the strongest champions in your role.',
      'A tier list for each role, from the high elo games our server counts.',
    ]],
    [10, 'October 19: voice in one place', [
      'Room, Players and Map are now one Voice page: your room, the live map, everyone’s cards, chat, room games and sharing your screen.',
      'Your mic, push to talk, voice sounds and popups moved there too, under Voice settings at the bottom of the page. Settings keeps the rest of the app.',
      'Clips also save when your PC is busy: the clip key could say “Couldn’t save that clip” before.',
    ]],
    [9, 'October 19: high elo runes and builds', [
      'In champ select you now get the most popular runes, summoner spells, build and skill order for your champion and role in high elo (Korean Challenger and Grandmaster games our server counts from Riot), with how often they win. Your own usual runes are one click away, and League’s shop gets the high elo build next to yours.',
      'Champion pages have an In high elo section for each role: runes, build, skill order, and the champions it does best and worst against.',
      'Profiles no longer need League open: look up any player by Riot ID on any server, and your own profile, rank and in-game status stay up to date with League closed, on the website too.',
    ]],
    [8, 'October 19: your League profile first', [
      'Premade now opens on your League profile, like a stats site: your icon, Riot ID, level, Solo/Duo and Flex rank, where you are in League right now, your last 20 games with their items, your best champions and your mastery.',
      'With League closed it shows your profile as it was last time. Look up any player by Riot ID on the same page, and Share my profile (the profile link) moved there from Stats.',
    ]],
    [7, 'October 19: League Proximity Chat is now Premade', [
      'Same app, new name, since it does a lot more than voice now. Your settings, history and rooms stay as they were.',
      'In the desktop app (1.8), your clips and test recordings move to Videos\\Premade and Documents\\Premade, and Windows lists the app as Premade (in Wave Link too, so pick it again there if you route it).',
    ]],
    [6, 'October 19: profile link and server stats', [
      'Profile link on the Stats page (You): a page with your rank, record, top champions and highlights to send to anyone. Everything is in the link itself.',
      'Our server in Settings: how many players and rooms used our connection server each day.',
    ]],
    [5, 'October 19: room games', [
      'Room games on the Voice page, started by the host: Balance teams makes two even teams for a custom game from everyone’s rank, and Role roulette hands out roles (in the desktop app, one click sets yours in League’s lobby).',
      'Queue quiz: ten quick League questions for the room while you wait in queue.',
      'Mock draft: practice a Clash-style draft with friends, bans and picks.',
      'Room awards after each game with friends in voice: Chatterbox, Silent carry, Playmaker, Survivor and Farmer.',
    ]],
    [4, 'October 19: League stats', [
      'Champ select: your own runes and build from your games (the build goes in League’s shop as an item set), your skill order, bans for the champions you lose to most, auto hover (Pregame settings) and your matchup notes.',
      'Scouting tags: players you’ve met before, premades, teammates off their usual role and possible smurfs. Clash: the other team’s ranks and best champions.',
      'Stats has tabs now. You: trends, hall of fame, your best time to play and a season recap picture. Champions: a page for each champion, nemeses and best allies, your collection and what the patch changed. Players: look anyone up, and follow friends’ ranks.',
      'Game reports: watch the replay, see when everyone bought each item, and your laning at 10 and 15 minutes.',
      'Friends’ ranks and your record together on their cards in the room, and Watch to spectate a friend’s game.',
      'Talk and win: whether you win more when the room talks more (Stats, Games).',
    ]],
    [3, 'October 19: app 1.7', [
      'Clips page: every clip with a picture. Star the ones to keep, play them, cut the start and end, rename or bin them, or drag one into Discord.',
      'Clips: pick the length and quality, clips by themselves for your team’s steals and Aces and your pentakills, and a size limit for the clips folder.',
      '3D sound with headphones: voices come from in front and behind too.',
      'Voice connection (Voice settings, Microphone): Faster for less delay, or Less data for slow internet.',
      'A note when you talk while muted.',
      'Overlay: pick what it shows, make it see-through, and hide it with Alt+V.',
      'Pregame page: Find match and Stop, a Practice Tool game in one click, trades with teammates and a ring when it’s your turn. Game page: a sound 30 seconds before Dragon and Baron, and your CS and lane against your opponent.',
      'Phone remote: add it to your home screen, it buzzes and rings when a match is found, and it can queue and trade.',
      'Invite links can open the desktop app, and the app opens where you left it.',
      'Help on a friend’s card shows what’s wrong with their setup. The status bar shows your version, and you hear when a friend’s app is old.',
      'After a League patch, the app checks it still reads League right (Settings, App).',
      'Back up and restore everything, export your match history to a spreadsheet, and see how much CPU the app uses.',
      'Test recordings (off unless you turn them on) save what League sends in your games, with names hidden, to test new features.',
    ]],
    [2, 'October 19: app 1.6', ['Player scouting, auto runes and spells, the draft helper, the phone remote, objective timers, gold difference, clips, game reports, the LP tracker and match history.']],
    [1, 'October 18: app 1.5', ['League status for everyone in the room, and friends are silent once a game starts until their spot is known.']],
  ];
  function openNews() {
    $('newsVersion').textContent = `You have: ${myVersion()}.`;
    $('newsList').replaceChildren(...NEWS.map(([, title, items]) => {
      const s = document.createElement('section'), h = document.createElement('h3'), ul = document.createElement('ul');
      h.className = 'ph';
      h.textContent = title;
      ul.className = 'news';
      ul.append(...items.map((t) => Object.assign(document.createElement('li'), { textContent: t })));
      s.append(h, ul);
      return s;
    }));
    if (!$('newsDlg').open) $('newsDlg').showModal();
  }
  $('newsBtn').addEventListener('click', () => openNews());
  $('sbVersion').addEventListener('click', () => openNews());
  $('newsClose').addEventListener('click', () => $('newsDlg').close());

