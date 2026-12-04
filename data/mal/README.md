# Google Sheets-arket for dekket.info

Arket har fem faner, der Selskaper er valgfri. Navnene må være nøyaktig disse, og første rad er kolonnenavn.

| Fane | Hva den styrer |
|---|---|
| Situasjoner | Avkrysningene i sjekken (punkt 1) |
| Forsikringer | Hva som anbefales, og når (punkt 2) |
| Kilder | Kredittkort, fagforeninger og jobbordninger, og hva de dekker |
| Priser | Pris per selskap. Brukes til prisspenn og «for dyrt» |
| Selskaper (valgfri) | Navn, nettside og kort beskrivelse til selskapssidene |

## Kolonner som trenger forklaring

**Forsikringer**
- `nivaa`: `lov` (lovpålagt), `bor` (bør ha) eller `kan` (kan vurderes).
- `naar`: når forsikringen vises, med id-er fra Situasjoner.
  - `alle`: alltid
  - `bil`: når «bil» er krysset av
  - `leier|hus`: når minst én av dem er krysset av
  - `partner+!barn`: partner er krysset av og barn er ikke det
- Samme id kan stå på flere rader med ulike `naar`. Den første raden som passer, brukes.
- `kilder`: hvilke svar brukeren kan velge, med komma mellom: `har_ikke, egen, kort, fagforening, jobb, vet_ikke`.
- `pris_lav` og `pris_hoy` er kr i måneden. Står de tomme, regnes de ut fra Priser-fanen.
- `aktiv`: skriv `nei` for å skjule raden uten å slette den.

**Kilder**
- `type`: `kort`, `fagforening` eller `jobb`.
- `dekker`: id-er fra Forsikringer, med komma mellom.
- Rader med id som starter på `eksempel_` blir hoppet over.

**Priser**
- `bekreftet`: `nei` betyr at prisen er en plassholder som må sjekkes.

**Selskaper**
- `navn` må skrives likt som i Priser-fanen.
- Et selskap som har priser, får side selv om det mangler her, men da uten nettside og beskrivelse.

## Oppdatere siden

1. Endre arket.
2. Gå til GitHub, åpne **Actions** og velg **Oppdater data fra Google Sheets**. Trykk **Run workflow**.
3. Finner skriptet feil i arket, stopper det og viser hvilke rader som er feil. Siden blir ikke endret.
4. Ellers committes ny data, og Netlify bygger siden på nytt.

Lokalt: `npm run data` (med `SHEET_ID` satt) eller `npm run data:mal` (bruker CSV-filene i denne mappen).
