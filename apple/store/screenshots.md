# App Store screenshots — plan (#101)

Sizes: **6.9″ iPhone** (iPhone 17 Pro Max, 1320 × 2868 portrait) first; App Store Connect scales
it down for the smaller iPhones. Later **13″ iPad** (2064 × 2752) once the iPad layout (#96) is
checked. Mac: not needed for an iOS app record.

## How they are made
`apple/scripts/shots.sh --store <game-id>` (Mac):
- builds, installs on the iPhone 17 Pro Max simulator and launches with
  `-plebus.server dev -plebus.game <game-id>`: the app opens that running dev game at once
  (core `InitData.openGame`) and keeps nerd mode off.
- sets the simulator status bar to 9:41, full battery and signal (`simctl status_bar override`).
- then waits for return before each shot (join, tap, open sheets by hand) and writes full-size
  PNGs to `ui-shots/store/<n>-<name>.png` (no 390 px copies).

**The prepared game** (question for Milan, see STATUS): a dev game that keeps running, played
for about 2 hours with the bot (a full economy: houses, workshops, a harbor, a library at level
3–4, the village with its trader docked). Its id goes on the command line.

## The shots (portrait, in this order)

| # | Screen | Game state | Caption en-US | Caption de-CH |
|---|---|---|---|---|
| 1 | The map, zoomed to a busy town, build bar open | own town with harbor, ship docked | Build a living economy | Baue eine lebendige Wirtschaft |
| 2 | A workshop selected: panel with level, production, Upgrade | a sawmill or smithy running | Every building has a job | Jedes Gebäude hat eine Aufgabe |
| 3 | The market sheet with trader and village sections | trader docked, village trader there | Trade with the trader and the village | Handle mit Händler und Dorf |
| 4 | The research book | several techs done, one selectable | Research new crafts | Erforsche neue Handwerke |
| 5 | The news sheet with a quest offer on top | an offered quest, a few messages | The village needs your help | Das Dorf braucht deine Hilfe |
| 6 | Main menu with running games | 2–3 games listed | Play together in real time | Spielt zusammen in Echtzeit |
| 7 | Statistics | a game with a computer opponent | Race a computer opponent | Tritt gegen den Computer an |

Captions are set in App Store Connect over plain screenshots (no framing script); keep each under
~30 characters so they fit on one line.

## iPad (later)
Same list in landscape (2752 × 2064): shot 1 with the sidebar showing the statistics (#96),
shot 3 with the market as a sidebar next to the map.
