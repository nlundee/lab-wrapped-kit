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
- Ikke åpne eller les transkriptene mine (~/.claude/projects eller annen Claude-konfigmappe) eller git-historikken selv, og ikke åpne repoene for å se etter mer. Bare skriptet leser dem, og du bruker bare det skriptet skriver ut.
- Ikke skriv noen fil før jeg har sagt ja, og aldri inne i denne mappa.

1. Les README.md, PRIVACY.md og collect.mjs. Bekreft kort at skriptet bare leser lokale filer, bare kjører lokale git-kommandoer og ikke gjør nettverkskall, og at PRIVACY.md stemmer med koden. Si fra hvis du ser noe annet, og stopp da.

2. Kjør `node collect.mjs --auto` (uten --save). Skriptet skriver en oppsummering i terminalen før JSON-en: de sikre lab-repoene som er tatt med, en liste med kandidater som IKKE er tatt med, og de maskerte e-postene. For hver kandidat står eier/navn (eller «lokal, uten remote» og mappenavnet), antall Claude-økter og egne commits i år, og første linje i README.

3. Les kandidatlista og foreslå hvilke som hører med. Ta med alt jeg har gjort for R&D KI-laben, KA (Kunnskapsassistenten), genki, KI Norge eller nære samarbeidspartnere, også design-, prototype-, portal-, dokumentasjons- og presentasjonsrepoer. Vurder ut fra navnet, README-linja og tallene. Øktene dekker bare de siste 30 dagene, så et viktig repo kan stå med 0 økter. Forklar forslaget kort, gjerne én linje per repo, og spør: «Stemmer dette, eller vil du endre noe?» Jeg bekrefter eller justerer.
   Kjør så på nytt med repoene jeg godtok: --lab eier/navn, eller --lab mappenavn=navn for lokale repoer uten remote. Fjern et sikkert repo med --skip eier/navn, legg til e-post med --author e-post og fjern med --skip e-post. Vis oppsummeringen igjen.
   Har jeg få eller ingen commits, er det helt greit. Mange av oss designer, skriver eller tester mer enn vi koder. Claude Code-bruken er det viktigste, og den telles uansett: alt telles, og økter utenfor lab-repoene heter bare «other».

4. Vis meg HELE JSON-en uendret. Forklar kort hva seksjonene betyr (claudeCode, fun, git), og nevn hvilken dato dataene starter (firstSessionDate): Claude Code sletter gamle transkripter etter 30 dager som standard, så tallene kan dekke kortere tid enn hele året. Git-tallene dekker hele 2026.

5. Gå gjennom JSON-en med meg for personvern: den skal bare inneholde tall, datoer, modellnavn, verktøy-, skill- og MCP-navn og navnene på repoene jeg har godkjent. Pek ut alt som kan avsløre noe privat (for eksempel et skill-navn eller en MCP-server fra et privat prosjekt). Spør om jeg vil fjerne noen felt. Alle felt er valgfrie. Fjern med --omit, for eksempel --omit fun.promptsWith.swears,claudeCode.topSkills, og kjør på nytt.

6. Spør om du får lagre. Bare hvis jeg svarer ja: kjør samme kommando med --save ~/lab-wrapped-2026-<fornavn>.json og si hvor fila ligger.

7. Avslutt med: «Send fila som vedlegg i en direktemelding til Nikolai i Teams innen onsdag 9. desember. Du kan trekke deg når som helst ved å si fra til Nikolai.» Gi meg gjerne tre morsomme setninger om året mitt basert bare på tallene.
```
