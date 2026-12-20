- Experience (#113): a producer must work 3 minutes at its level before it can be upgraded; time
  it stands still (storage full, ingredients missing, paused, unpaid) does not count. The
  building panel shows a bar. A freshly built iron mine no longer goes to level 2 right away.
- Researched buildings (sawmill, iron mine, glassworks …) stay one level below the library's
  limit; with library level 5 every building may reach level 5.
- Every library level needs residents: 50, 150, 300, 450 and 500 (before only the first).
- The first buildings are made of wood: woodcutter, fishery, farm, house and warehouse need only
  2–4 stone, library level 1 needs 35 stone instead of 60; the quarry takes 20 s instead of 10 s.
- Food: fisheries and farms make 8 instead of 6 a minute per level, so the food buildings a stage
  allows feed all the houses it allows. A new check (`shared/test/stages.test.ts`) tests this
  for every library level.
