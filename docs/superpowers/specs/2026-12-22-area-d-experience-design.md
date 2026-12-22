# Esperienza Area D e nuovo CV

Stato: approvato il 22 dicembre 2026, con React e Next.js aggiunti alle tecnologie.

## Perché
Fabrizio ha cambiato lavoro e ha finito la magistrale. Sito, CV e `about-me.md` devono dire la stessa cosa.

## Fatti
- **Area D** (AreaD srl), Senior Full Stack Developer, dal 23 novembre 2026.
- **Sorint .Lab** finita a fine novembre 2026.
- **Magistrale Uninettuno** conclusa a novembre 2026, 108/110.

## Testo Area D
IT
- Gestione di progetti software per i clienti, dall'analisi alla messa in produzione
- Sviluppo full stack con React e Next.js di piattaforme web e gestionali su misura per aziende e pubblica amministrazione
- Integrazione di API e di funzioni AI nei processi dei clienti

EN
- Managing client software projects, from analysis to production
- Full stack development with React and Next.js of custom web platforms and business software for companies and public bodies
- Integrating APIs and AI features into client processes

Il primo punto viene da Fabrizio; gli altri due sono ricavati da aread.it e confermati da lui. Nessun cliente citato.

## Cosa cambia
- **Sito:** quarta tappa in `Experience.vue` («2026 - Presente»), Sorint «2023 - 2026», una curva in più nel fiume (desktop e telefono), voto della magistrale nella formazione. Testi in `it.json` e `en.json`.
- **CV:** una pagina A4 in inglese, stessa struttura di oggi. Area D in cima, Sorint «May 2023 – Nov 2026», magistrale «Oct 2024 – Nov 2026, 108/110», riepilogo senza «currently pursuing». Il sito serve sempre `public/cv-antonio-fiume.pdf`.
- **Second brain:** `about-me.md` e stato del progetto.
- **Grafica:** review con `impeccable` a fine lavoro; correggo ciò che tocca l'esperienza, il resto lo elenco.

## Scelte mie, da correggere se sbagliate
- Sorint: «Senior Frontend Developer» ovunque, come sul sito.
- Specializzazione: il sito dice «Big Data e Cloud Computing», il CV «Big Data & ML». Uso quella del sito.
- «8+ years» diventa «9+ years» (da aprile 2017).

## Approcci per il CV
1. **LaTeX nel repo (proposto):** già installato, sorgente versionato, testo leggibile dai software di selezione.
2. HTML stampato in PDF: più vicino al sito, impaginazione più fragile.
3. Ritoccare il PDF attuale: nessun sorgente, si ripresenta il problema ogni volta.

## Fuori
L'omino 3D con Cody (progetto a parte), nuove dipendenze, push e deploy senza un sì.

## Verifica
`npm test`, `SKIP_SYNC=1 npm run build`, `inspect.mjs` sulla build, fiume guardato su desktop e telefono in tema chiaro e scuro, CV di una pagina riletto come immagine e come testo.
