# 32 · Manage news like in Anno: filters and delete, in the app (#109) — Schreib-Session

**Wait until the browser part is done.** Ticket #109 is built in the browser and on the server
first (`shared/src/news.ts`, `client/src/news.ts`, on develop). This task ports it to the app
once that work is merged into `app/iphone`. Check `git log origin/app/iphone -- client/src/news.ts`;
if nothing for #109 is there yet, skip this task and take the next one.

## What #109 adds (read the ticket text in the commit messages / STATUS for the final details)
- **Show filter** (view only): several topics at once, "All" / "None"; hidden news stay stored
  and come back when switched on; remembered per device.
- **Receive filter** (on the server, per player): one check per topic; unchecked topics are not
  created at all; checking a topic again applies **from now on only** — no news from the past.
- **Delete**: one message, or "delete all shown" (only what the show filter shows); deleted on
  the server (`newsDelete`), so they stay gone on other devices and after loading a save.
- Finer topics than today's kinds (warnings split into hungry / unpaid / ore empty / no forest /
  waiting for ingredients; trader own / village; milestones own / rivals / victory goal; village
  offers and quests).

## Core (`apple/core/src/news.ts`)
Port the browser's new news code 1:1 (texts, topic names, order, which topics can be switched
off). The show filter lives in the core's state and is persisted with a `store` op
(`newsShow: string[]`), passed back in `init`. Buttons carry their events as always
(`news.show:<topic>`, `news.receive:<topic>`, `news.delete:<id>`, `news.deleteShown`).
Tests compare with the browser's own output for the same world, like `view.test.ts`.

## Swift (`NewsSheet` and the top bar)
- A filter button (SF Symbol `line.3.horizontal.decrease.circle`) in the sheet's toolbar opens a
  `Menu` (or a small sheet on iPhone) with two sections, **Show** and **Receive**, each with
  toggles per topic and All/None.
- Swipe left on a message → Delete (`.swipeActions`); a toolbar button "Delete shown" with a
  confirmation dialog.
- iPad/Mac (#96/#95): the filter as a sidebar section instead of a menu; Delete key deletes the
  selected message (#98 keyboard).

## Try on the Mac
Dev game with many messages: show only warnings and trader; delete one; delete all shown;
uncheck milestones under Receive, reach a milestone → no message; check it again → only new
milestones arrive, none from before.
