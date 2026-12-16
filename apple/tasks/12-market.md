# 12 · Market and auto-sell (#88)

## Goal
The harbor market / caravan post window: trader status, route switch, buy and sell per good,
auto-sell rules, trade log.

## Browser reference
`client/src/market.ts` (`showPost`, `postToShow`, `buildRows`, `logHtml` with `ago`,
`renderMarket` (status line, route buttons, goods rows: icon, name, stock, buy/sell prices,
buttons with amounts, auto-sell keep/max inputs and order arrows), `clamp`, `rulesFrom`,
`initMarket`), `client/src/ago.ts`, `client/src/main.ts` (`openBook('market')`, trade and
autoSell sends), `client/index.html` `#market`, `style.css` `.market*`.

## Core
`MarketView { title, status: Rich, routes: Button[] (harbor / caravan when both exist),
goods: { resource, name, stock, buy: { price, buttons: Button[] }, sell: { price, buttons:
Button[] }, auto: { enabled, keep: string, max: string, order, up: Button?, down: Button?,
toggle: Button } }[], log: { text: Rich, ago: string }[], hint: string, close: Button }`.
Inputs (`autoSellKeep`, `autoSellMax`) arrive as `input` events with `key = resource`; the core
applies `clamp` and sends `autoSell` like the browser (on change, not on every keystroke if
the browser does it on `change`).

## Swift (`apple/Plebus/UI/Overlays/MarketView.swift`)
Full-screen cover (glass card). Each good is a row card: icon + name + stock; buy/sell button
groups; auto-sell section with two number fields (`.numberPad`) and up/down arrows. Trade log
at the bottom. Haptic `success` after a trade send.

## Done when (Mac, dev server)
With a harbor: buying and selling send `trade` with the right amounts and route; auto-sell
edits send `autoSell` rules in the right order; the log shows trades with "x s ago".
