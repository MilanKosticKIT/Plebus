# Changelog

Each release has a section `## <version> – <date>`; `package.json` carries the version. When a
new version reaches main, the pipeline tags it `v<version>` and creates the GitLab release with
this section (ci/release.ts). Minor and major releases (`x.y.0`) also get the encyclopedia as a
download. Patch releases (`x.y.z`) are for fixes.

## 1.0.0 – 2026-11-27

The first release of the web remake.

- Multiplayer economy game for up to 4 players on one map: island and other map types in four
  sizes, start resources, victory by residents or money, speed 1×, 2× and 5×, save and load.
- Painted medieval buildings with pictures by level, forests, meadows, mountains, coasts and
  shallow water.
- Houses eat fish and bread and pay money every 30 s and grow by one resident per meal;
  both kinds of food pay 1.5×.
- Library from 100 residents, five library levels with research: sawmill, iron mine, smithy,
  paper mill, brickworks, glassworks and window workshop; building materials for upgrades up
  to level 10.
- Harbor market (4×2, with a berth in open water) and caravan post (4×2, wagon space on land)
  with a travelling trader, route choice, auto-sell and a trade log.
- Forestry: woodcutters fell and the forest grows back, sustainable or clear-cut, planting trees.
- Storage reserves per good and priority for workshops.
- Encyclopedia in the game (book button, key E, ? in a building's panel): every building, good
  and research with tables, charts, production chains, research tree and an economy guide,
  generated from the balance values.
- Phone and desktop layouts, tested in WebKit, Firefox and Chromium.
