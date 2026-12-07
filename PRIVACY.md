# Personvern og felt i resultatet

Denne fila beskriver nøyaktig hva `collect.mjs` leser, hva den skriver ut og hvordan hvert tall regnes ut.

## Hva skriptet leser

- **Claude Code-transkripter** (`.jsonl`) i `~/.claude/projects`, `~/.claude-personal/projects` og `$CLAUDE_CONFIG_DIR/projects` hvis de finnes. Bare filer endret i valgt år.
  - Fra hver linje: tidspunkt, modellnavn, tokenforbruk, navn på verktøy, skills, MCP-servere og subagent-typer, og arbeidsmappa (`cwd`) for å avgjøre om økta er et lab-prosjekt.
  - Promptteksten og Claudes svar leses lokalt bare for å telle (ord, mønstre som «takk», tankestreker). Teksten lagres ikke og skrives aldri ut.
  - Bash-kommandoer sjekkes bare for om de inneholder `git ... commit`.
- **Git** i lab-repoene du velger med `--lab` eller som `--auto` finner: `git rev-parse`, `git remote get-url origin` (for repo-navnet), `git config user.email` og `git log` med antall linjer per commit. Commit-meldinger leses ikke.
- **Med `--auto`** leter skriptet også etter git-repoer på maskinen din, se under.
- **Ingen nettverk.** Skriptet importerer bare `fs`, `os`, `path`, `child_process` (for `git`), `worker_threads` og `url` fra Node.

Økter med arbeidsmappe under `/tmp` eller `/var/folders` regnes som automatiserte og hoppes over.

## `--auto`: slik finner skriptet repoene og e-postene dine

Alt skjer lokalt. `--auto` gjør heller ingen nettverkskall, og bruker ikke `gh` eller GitHub-API-et.

- **Hvor den leter:** mappene `~`, `~/code`, `~/kode`, `~/dev`, `~/src`, `~/projects`, `~/repos`, `~/git`, `~/Documents`, `~/Desktop` og `~/work`, med ett nivå undermapper, pluss mappene der du har brukt Claude Code i år (og mappene ved siden av dem). Den hopper over `node_modules`, `Library`, `.Trash` og andre skjulte mapper, og gir seg etter 20 sekunder.
- **Hva den leser i hvert repo:** bare `git config` (remote-adresser og `user.email`). Ikke kode eller historikk.
- **Lab-repo:** et repo er lab når en remote (helst `origin`) peker på et av disse (eier/navn, uavhengig av store og små bokstaver): `digdir/genki`, `digdir/kunnskapsassistenten` og KA-varianter, `digdir/ki.norge.no` og `digdir/ki-norge`, `Altinn/altinn-studio`, `digdir/ai-review`, `digdir/headless-rag` og `digdir/digdir-headless-rag`, `digdir/brui` eller `Altinn/brui`, `digdir/skills` og `digdir/lab-*`. Andre repoer under `digdir/` eller `Altinn/` vises som «kanskje», men tas ikke med før du legger dem til.
- **E-postene dine:** global `git config user.email`, `user.email` i hvert repo den fant, og GitHub-noreply-adresser (`<id>+<bruker>@users.noreply.github.com`) som står på commits i lab-repoene med samme forfatternavn som dine andre e-poster. De brukes bare til å finne dine commits.
- **Oppsummering:** før JSON-en skriver skriptet en kort oppsummering i terminalen: lab-repoene (som eier/navn, ikke mappesti), «kanskje»-repoene og e-postene, maskert som `n***@digdir.no`. Oppsummeringen er ikke en del av JSON-en og lagres ikke.

## Sperren (privacy guard)

Før noe skrives ut, sjekkes hver nøkkel og hver tekstverdi i resultatet. Er en streng lengre enn 64 tegn, inneholder `/`, `\` eller `@`, eller har linjeskift eller doble mellomrom, stopper skriptet med en feilmelding. Da skrives ingenting ut og ingenting lagres. Dette fanger filstier, e-postadresser og fritekst.

## Valg

| Valg | Hva det gjør |
| --- | --- |
| `--auto` | Finner lab-repoene og e-postene dine selv (se over) og viser en oppsummering før JSON-en. Kan kombineres med alle andre valg. |
| `--skip eier/navn,e-post` | Sammen med `--auto`: fjerner et lab-repo eller en e-post fra det `--auto` fant. |
| `--list` | Viser mappene der du har brukt Claude Code (antall økter, sti, git-remote). Bare i terminalen; ingen JSON. |
| `--lab sti,sti[=navn]` | Lab-repoer eller mapper. En mappe som ikke er et git-repo tas med sammen med git-repoene rett under den. `=navn` gir et eget navn i resultatet. Med `--auto` kan du også skrive `eier/navn`, for eksempel `--lab digdir/aivar-lab`. |
| `--lab-name navn` | Lab-navn for økter i mapper som er slettet lokalt (mappenavnet må være `navn` eller starte med `navn-`). |
| `--author e-post,e-post` | Ekstra git-e-poster for å finne dine commits. Brukes bare lokalt, havner aldri i resultatet. Global og repo-lokal `user.email` brukes alltid. |
| `--only-lab` | Teller bare økter i lab-prosjekter. Uten dette telles alt, men alt utenfor lab heter bare `other`. |
| `--omit felt,felt` | Fjerner felt før utskrift, med punktum som skille, for eksempel `claudeCode.topSkills` eller `fun.promptsWith.swears`. Fjernede felt listes i `omitted`. |
| `--save [fil]` | Lagrer JSON-en. Uten filnavn: `~/lab-wrapped-2026-<brukernavn>.json`. Uten `--save` skrives ingenting til disk. |
| `--year åå` | Annet år enn 2026. |

## Felt i resultatet

Tider er lokal tid på maskinen din. En «prompt» er en melding du selv skrev (ikke verktøyresultater, systemmeldinger eller oppsummeringer). En «økt» er en Claude Code-sesjon med minst én prompt i året.

**Aktiv tid:** tiden mellom to meldinger i samme økt, men høyst 10 minutter per mellomrom. Overlappende økter telles bare én gang (minutt for minutt).

### Toppnivå

- `kit`, `year`, `generated` (dagens dato), `scope` (alle økter eller bare lab).
- `omitted`: felt du fjernet med `--omit`.

### `claudeCode`

- `sessions`, `prompts`: antall økter og prompter.
- `activeDays`: dager med minst én prompt.
- `activeHours`: samlet aktiv tid i timer.
- `firstSessionDate`, `lastSessionDate`: første og siste dag med en prompt.
- `longestStreakDays`: flest dager på rad med minst én prompt.
- `peakHour` (0 til 23), `peakWeekday`: timen og ukedagen med flest prompter.
- `promptsByHour` (24 tall), `promptsByWeekday`: prompter per time og ukedag.
- `nightOwlSharePct`: andel prompter fra 22:00 til 05:59.
- `earlyBirdSharePct`: andel prompter fra 05:00 til 07:59.
- `weekendSharePct`: andel prompter lørdag og søndag.
- `medianPromptHour`: timen der halvparten av promptene er skrevet.
- `peakDay`: dato og antall prompter for dagen med flest.
- `longestSession`: økta med mest aktiv tid: dato, aktive minutter, minutter fra start til slutt, prompter og prosjektnavn (lab-navn eller `other`).
- `medianSessionMinutes`: median aktiv tid per økt.
- `avgPromptWords`, `longestPromptWords`: ord per prompt i snitt og i den lengste.
- `subagentsSpawned`, `subagentsPerSession`: kall til `Task`/`Agent`-verktøyet.
- `buildToolSharePct`: andel `Edit`, `Write`, `MultiEdit`, `NotebookEdit` av disse pluss `Read`, `Grep`, `Glob`, `LS`.
- `gitCommitsViaClaude`: Bash-kall der kommandoen inneholder `git` og `commit`.
- `automatedSessionsSkipped`: økter hoppet over fordi de kjørte i `/tmp` eller `/var/folders`.
- `months`: per måned (`ÅÅÅÅ-MM`): økter, prompter, snitt ord per prompt, subagenter og aktive timer.
- `modelsByMonth`: antall svar fra hver modell per måned.
- `modelTokens`: per modell, `total` (input + output + cache lest + cache skrevet) og `output`.
- `modelFirstUse`: første dato hver modell svarte.
- `topTools` (12), `topSkills` (10), `topMcpServers` (8, bare servernavnet), `topAgentTypes` (8): mest brukte, med antall kall.
- `projects`: per lab-navn og `other`: økter, prompter, aktive timer, subagenter, første og siste dato. Lab-navnet er git-remote-navnet (for eksempel `genki`), navnet du ga med `=navn`, eller mappenavnet.

### `fun`

- `promptsWith`: antall prompter som inneholder:
  - `takk`, `thanks`, `please`, `vaerSaSnill` (vær så snill, vennligst)
  - `fix` (fix, fiks), `swears` (vanlige banneord på norsk og engelsk), `sorry` (sorry, unnskyld, beklager)
  - `haha` (haha, hehe, lol), `wow` (wow, perfect, nydelig, rått, digg, konge og lignende)
  - `pushback` («still not», «try again», «funker ikke», «fortsatt ikke» og lignende), `ultrathink` (ultrathink, think hard)
- `goPrompts`: prompter som bare er «go», «continue», «fortsett», «ja», «ok», «kjør» og lignende.
- `norwegianPrompts`: prompter med æ, ø eller å, eller minst to vanlige norske ord.
- `questionPrompts`: prompter med `?`.
- `allCapsPrompts`: prompter med minst 12 bokstaver der over 75 % er store.
- `interrupts`: ganger du avbrøt Claude.
- `claudeSaid`: antall svar fra Claude med «you're right» / «du har rett» (`youreRight`), «absolutely right», «great question», og svar som starter med «Perfect!», «Excellent!», «Great!» eller «Done!» (`perfectOpener`).
- `claudeEmDashes`: antall tankestreker (em-dash) i Claudes svar.

### `git`

Bare repoene du valgte med `--lab` eller som `--auto` fant. Commits i 2026 på alle grener, uten merge-commits, der forfatteren har en av dine e-poster. Hver commit telles én gang.

- `reposScanned`: antall repoer lest.
- `commits`, `added`, `removed`: commits og linjer lagt til og fjernet.
- `nightCommits` (22:00 til 05:59), `weekendCommits`, `claudeCoAuthored` (commits med en `Co-authored-by` som nevner Claude eller Anthropic).
- `peakCommitHour`: timen med flest commits (i tidssonen commiten ble laget i).
- `repos`: de samme tallene per repo, pluss `byMonth`, `firstDate` og `lastDate`.
