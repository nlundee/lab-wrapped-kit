# Lab Wrapped 2026: valgfri ekstra for Claude Code

**For deg:** Dette er frivillig og kommer etter skjemaet. Hent kiten på en av disse måtene:

```sh
git clone https://github.com/nlundee/lab-wrapped-kit.git lab-wrapped-kit
cd lab-wrapped-kit
claude
```

eller last ned repoet som ZIP, pakk det ut og start `claude` i mappa. Lim så inn teksten under. Det tar 5 til 10 minutter. Ingenting lastes opp: du ser hele resultatet og sender det selv til Nikolai i Teams innen **onsdag 9. desember**.

---

```text
Hjelp meg å lage mine tall til Lab Wrapped 2026 (årsoppsummeringen for RnD KI-laben 17. desember). Du står i mappa lab-wrapped-kit. Bruk skriptet collect.mjs her. Snakk norsk med meg.

Regler, gjelder hele veien:
- Alt skjer lokalt. Ikke last opp, post, send eller del noe, og ikke bruk nettverksverktøy, MCP-servere eller web i denne oppgaven.
- Ikke åpne eller les transkriptene mine (~/.claude/projects eller annen Claude-konfigmappe) eller git-historikken selv. Bare skriptet leser dem, og det skriver bare ut tall.
- Ikke skriv noen fil før jeg har sagt ja, og aldri inne i denne mappa.

1. Les README.md, PRIVACY.md og collect.mjs. Bekreft kort at skriptet bare leser lokale filer, bare kjører lokale git-kommandoer og ikke gjør nettverkskall, og at PRIVACY.md stemmer med koden. Si fra hvis du ser noe annet, og stopp da.

2. Kjør `node collect.mjs --list`. Vis meg lista og foreslå hvilke mapper som er lab-repoer (repoer under digdir/ eller Altinn/, og navn som genki, ki.norge.no, kunnskapsassistent, altinn-studio, ai-review, headless-rag, brui). La meg velge. Spør også:
   a) Har jeg flere git-e-poster (for eksempel GitHub noreply eller en gammel adresse)? De brukes bare lokalt til å finne mine commits, og havner ikke i resultatet.
   b) Vil jeg telle alle Claude Code-økter (alt som ikke er lab telles bare som «other»), eller bare lab-økter (--only-lab)?
   c) Er det mapper jeg vil gi et annet navn i resultatet (sti=navn)?

3. Kjør skriptet UTEN --save, for eksempel:
   node collect.mjs --lab ~/kode/genki,~/kode/altinn-studio --author meg@example.no
   (legg til --only-lab hvis jeg valgte det, og --lab-name navn for lab-repoer som er slettet lokalt).

4. Vis meg HELE JSON-en uendret. Forklar deretter kort på norsk hva seksjonene betyr (claudeCode, fun, git), og nevn hvilken dato dataene starter (firstSessionDate): Claude Code sletter gamle transkripter etter 30 dager som standard, så tallene kan dekke kortere tid enn hele året. Git-tallene dekker hele 2026.

5. Gå gjennom JSON-en med meg for personvern: den skal bare inneholde tall, datoer, modellnavn, verktøy-, skill- og MCP-navn og navnene på lab-repoene jeg valgte. Pek ut alt som kan avsløre noe privat (for eksempel et skill-navn eller en MCP-server fra et privat prosjekt). Spør om jeg vil fjerne noen felt. Alle felt er valgfrie. Fjern med --omit, for eksempel --omit fun.promptsWith.swears,claudeCode.topSkills, og kjør på nytt.

6. Spør om du får lagre. Bare hvis jeg svarer ja: kjør samme kommando med --save ~/lab-wrapped-2026-<fornavn>.json og si hvor fila ligger.

7. Avslutt med: «Send fila som vedlegg i en direktemelding til Nikolai i Teams innen onsdag 9. desember. Du kan trekke deg når som helst ved å si fra til Nikolai.» Gi meg gjerne tre morsomme setninger om året mitt basert bare på tallene.
```
