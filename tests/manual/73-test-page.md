# Testseite /tests (#73)

- `/tests/` auf dev im LAN/VPN öffnen: Die Seite listet die offenen Tests mit Fortschritt.
- Einen Schritt abhaken, Seite neu laden: Der Haken bleibt, mit Zeit und dev-Version.
- Haken wieder entfernen: Der Schritt ist wieder offen.
- Alle Schritte eines Tests abhaken: Er wandert zu „Erledigt“; nach 2 Minuten steht ein Kommentar im Ticket (nur mit `GITLAB_TESTS_TOKEN` im dev-Pod).
- Über die öffentliche Adresse (Cloudflare) ist `/tests/` gesperrt (403).
