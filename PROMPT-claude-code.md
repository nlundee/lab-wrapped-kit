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
Hjelp meg å lage mine tall til Lab Wrapped 2026 (årsoppsummeringen for R&D KI-laben 14. desember). Du står i mappa lab-wrapped-kit. Bruk skriptet collect.mjs her. Snakk norsk med meg og hold det kort.

Regler, gjelder hele veien:
- Alt skjer lokalt. Ikke last opp, post, send eller del noe, og ikke bruk nettverksverktøy, MCP-servere, gh eller web i denne oppgaven.
- Ikke åpne eller les transkriptene mine (~/.claude/projects eller annen Claude-konfigmappe) eller git-historikken selv. Bare skriptet leser dem.
- Ikke skriv noen fil før jeg har sagt ja, og aldri inne i denne mappa.

1. Les README.md, PRIVACY.md og collect.mjs. Bekreft kort at skriptet bare leser lokale filer, bare kjører lokale git-kommandoer og ikke gjør nettverkskall, og at PRIVACY.md stemmer med koden. Si fra hvis du ser noe annet, og stopp da.

2. Kjør `node collect.mjs --auto` (uten --save). Vis meg oppsummeringen skriptet skriver før JSON-en: lab-repoene, «kanskje»-repoene og de maskerte e-postene. Spør: «Ser dette riktig ut?»
   Bare hvis jeg vil endre noe: legg til repo med --lab eier/navn (for eksempel et «kanskje»-repo), fjern med --skip eier/navn, legg til e-post med --author e-post og fjern med --skip e-post. Kjør på nytt og vis oppsummeringen igjen.

3. Vis meg HELE JSON-en uendret. Forklar kort hva seksjonene betyr (claudeCode, fun, git), og nevn hvilken dato dataene starter (firstSessionDate): Claude Code sletter gamle transkripter etter 30 dager som standard, så tallene kan dekke kortere tid enn hele året. Git-tallene dekker hele 2026.

4. Gå gjennom JSON-en med meg for personvern: den skal bare inneholde tall, datoer, modellnavn, verktøy-, skill- og MCP-navn og navnene på lab-repoene. Pek ut alt som kan avsløre noe privat (for eksempel et skill-navn eller en MCP-server fra et privat prosjekt). Spør om jeg vil fjerne noen felt. Alle felt er valgfrie. Fjern med --omit, for eksempel --omit fun.promptsWith.swears,claudeCode.topSkills, og kjør på nytt. Spør også om jeg bare vil telle lab-økter (--only-lab).

5. Spør om du får lagre. Bare hvis jeg svarer ja: kjør samme kommando med --save ~/lab-wrapped-2026-<fornavn>.json og si hvor fila ligger.

6. Avslutt med: «Send fila som vedlegg i en direktemelding til Nikolai i Teams innen onsdag 9. desember. Du kan trekke deg når som helst ved å si fra til Nikolai.» Gi meg gjerne tre morsomme setninger om året mitt basert bare på tallene.
```
