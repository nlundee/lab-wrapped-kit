# Lab Wrapped 2026: datakit

> **Hvem er dette for?** Denne kiten er laget for R&D KI-laben i Digdir og kollegaene vi har jobbet tett med i 2026, som en del av årsoppsummeringen Lab Wrapped 2026. Repoet er offentlig så det er lett å lese og dele, men det er ikke et generelt verktøy, og vi tar ikke imot svar fra andre. Koden kan du likevel gjerne se på eller gjenbruke etter lisensen.
>
> *English: a small, local-only kit for the R&D AI lab at Digdir (the Norwegian Digitalisation Agency) and its collaborators, used for our internal 2026 year-in-review. Public for transparency; not a general tool, and we only collect answers from the team.*

Et valgfritt tillegg til Lab Wrapped-skjemaet. Fyll ut skjemaet først. Vil du i tillegg bidra med tall fra din egen bruk av Claude, kan du bruke denne kiten. Det tar 5 til 10 minutter.

**Frist: onsdag 9. desember.**

## Kort om personvern

- **Ingen nettverk.** Skriptet gjør ingen nettverkskall, heller ikke med `--auto`. Det leser lokale filer og kjører lokale `git`-kommandoer, ingenting annet.
- **Bare tall ut.** Resultatet er en JSON med antall, datoer, modellnavn, verktøy-, skill- og MCP-navn og navnene på lab-repoene du godkjenner.
- **Dette forlater aldri maskinen:** prompttekst, svar fra Claude, filstier, e-postadresser, kode og commit-meldinger. Skriptet leser promptene lokalt for å telle (for eksempel ord og «takk»), men skriver aldri ut teksten.
- **Innebygd sperre.** Inneholder resultatet en streng med `/`, `\`, `@`, linjeskift eller mer enn 64 tegn, stopper skriptet uten å skrive ut eller lagre noe.
- **Du bestemmer.** Ingenting sendes automatisk. Du ser hele resultatet, kan fjerne felt og sender selv. Du kan trekke deg når som helst ved å si fra til Nikolai.

Alle felt og hvordan de regnes ut står i [PRIVACY.md](PRIVACY.md). Hele skriptet er én fil, [collect.mjs](collect.mjs), uten avhengigheter.

## Slik deltar du

### A. Du bruker Claude Code

Krever Node.js 18 eller nyere.

**Enklest, tre steg:**

1. Klon repoet (eller last det ned som ZIP og pakk det ut):
   ```sh
   git clone https://github.com/nlundee/lab-wrapped-kit.git
   cd lab-wrapped-kit
   ```
2. Start Claude Code i mappa: `claude`
3. Lim inn teksten fra [PROMPT-claude-code.md](PROMPT-claude-code.md).

Claude leser koden først, kjører `node collect.mjs --auto` og viser deg hvilke lab-repoer og e-poster skriptet fant. Du sier om det stemmer, ser hele resultatet og bestemmer om det skal lagres.

**Manuelt:**

```sh
node collect.mjs --auto
```

Finner lab-repoene og git-e-postene dine selv og viser en kort oppsummering (repo-navn og maskerte e-poster, bare i terminalen) før JSON-en. Mangler noe, legg til med `--lab digdir/repo` eller `--author din@example.no`. Er noe feil, fjern det med `--skip digdir/repo` eller `--skip din@example.no`. Du kan også velge mapper selv som før:

```sh
node collect.mjs --list
node collect.mjs --lab ~/kode/genki,~/kode/altinn-studio --author din@example.no
```

Uten `--save` skrives resultatet bare til skjermen. Når du er fornøyd:

```sh
node collect.mjs --auto --save ~/lab-wrapped-2026-fornavn.json
```

Lagre utenfor denne mappa. Flere valg (`--omit`, `--only-lab`, `--lab-name`) står i [PRIVACY.md](PRIVACY.md).

### B. Du bruker Claude i nettleser eller app

Åpne en ny samtale og lim inn teksten fra [PROMPT-claude-chat.md](PROMPT-claude-chat.md). Claude lager en kort tekstblokk som du leser over og retter.

## Se over før du sender

1. Les hele JSON-en (eller tekstblokken).
2. Se etter navn som kan avsløre noe privat, for eksempel et skill-navn, en MCP-server eller et prosjektnavn.
3. Fjern det du ikke vil dele med `--omit`, for eksempel `--omit claudeCode.topSkills,fun.promptsWith.swears`, og kjør på nytt.

## Send

Send fila som vedlegg (eller lim inn tekstblokken) i en direktemelding til **Nikolai i Teams** innen **onsdag 9. desember**.

## Obs: bare de siste 30 dagene

Claude Code sletter som standard transkripter som er eldre enn 30 dager. Claude Code-tallene kan derfor dekke kortere tid enn hele året; `firstSessionDate` viser hvor de starter. Git-tallene dekker hele 2026.

## Lisens

MIT, se [LICENSE](LICENSE). Deler av transkriptlesingen bygger på claude-wrapped (MIT), se [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
