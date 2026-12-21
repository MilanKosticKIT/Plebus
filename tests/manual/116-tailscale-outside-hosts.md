# Tailscale: mitspielen von aussen, Admin-Seiten dort zu (#116)

- Erst wenn im Cluster der Tailscale-Knoten `plebus-dev` läuft und `PLEBUS_OUTSIDE_HOSTS=plebus-dev.chestnut-burbot.ts.net` gesetzt ist.
- Mit Tailscale `https://plebus-dev.chestnut-burbot.ts.net` im Browser öffnen: Das Spiel lädt, die Spielliste zeigt dieselben Spiele wie `https://plebus-dev.milan-kostic.ch` im LAN.
- Einem Spiel beitreten, das im LAN gerade offen ist: Beide sehen dieselben Gebäude.
- `https://plebus-dev.chestnut-burbot.ts.net/admin/`, `/tests/` und `/develop/` öffnen: jedes Mal „only open in the LAN or VPN“ (403).
- Im LAN `https://plebus-dev.milan-kostic.ch/admin/` öffnen: Die Admin-Sicht ist wie bisher offen.
