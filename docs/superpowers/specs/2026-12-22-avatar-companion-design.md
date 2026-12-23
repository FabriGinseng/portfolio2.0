# Fabrizio e Cody, compagni di viaggio

Stato: approvato il 22 dicembre 2026 e pubblicato il 23. Rivisto lo stesso giorno: il viaggio a soste è sostituito da un solo cammino (approvato da Fabrizio sulla prova Progetti → canoa). Parte dalla prova in `spike/avatar/` (aspetto dei personaggi approvato).

## Perché
Fabrizio vuole una versione di sé e del suo cane che accompagni chi scorre la pagina e cambi mestiere a ogni sezione. Il sito usa già libri e un fiume: i personaggi danno vita a quei due giochi.

## Obiettivi
- Una coppia sola, sempre la stessa, che scende con lo scorrimento dall'inizio ai contatti.
- Ogni sezione si riconosce dal costume e dal gesto.
- Il testo resta leggibile e la pagina veloce come oggi.

## Da evitare
- Coprire testi, link o pulsanti.
- Bloccare lo scorrimento. Rivisto il 22 dicembre: Lenis addolcisce la rotella, così pagina e coppia si muovono nello stesso fotogramma. Sul touch e con «riduci movimento» lo scorrimento resta quello del dispositivo.
- Mettere informazioni solo nei personaggi: sono decorazione.

## La storia: un solo cammino (approvata)
Un segnalibro azzurro attraversa tutta la pagina. Fabrizio e Cody non spariscono mai, e ogni oggetto si prende e si lascia in scena.

| Sezione | Cosa succede |
|---|---|
| Presentazione | salutano sulla barra rosa, saltano su quella gialla e scivolano giù dal segnalibro che ne pende |
| Chi sono | camminano sul bordo delle foto; Cody annusa la sua |
| Progetti | i libri sono gradini: Fabrizio ne tira fuori uno, mette gli occhiali e cammina leggendo |
| Esperienza | il segnalibro diventa il fiume: posa il libro a riva, si cala il cappello, salgono in canoa |
| Formazione | ormeggiano sulla libreria; toga e tocchi aspettano appesi alla scala; si veste e la percorre, Cody corre sul ripiano |
| Contatti | riappende la toga, scivolano fino in fondo, lancia il tocco; si siedono e salutano |

## Approcci per il movimento
Scelta di dicembre, ancora valida per l'idea della coppia che viaggia:
1. **Una coppia che viaggia (scelta di Fabrizio):** è l'idea del compagno di viaggio; chiede uno spazio libero in ogni sezione.
2. Una scena 3D per sezione: più semplice, ma non si vede il viaggio.
3. Mista, viaggio solo sul fiume: meno lavoro, ma la coppia sparisce tra le sezioni.

## Come si costruisce
- **Modelli:** `avatar/build.py`, dallo script della prova, genera un solo `public/avatar.glb` con personaggi, costumi, libro, canoa e pagaia. I costumi sono parti che si accendono e si spengono.
- **Animazioni:** nel codice, ruotando i perni (anche gomiti e ginocchia). Le pose sono insiemi di angoli mescolati con pesi che cambiano piano: passo, corsa, salto, scivolata, scala, remata, seduto.
- **Cammino (`trail.ts`):** funzione pura. Dalle misure della pagina ricava i passi, il disegno del nastro, i gesti e a quale scorrimento si arriva in ogni punto. È la parte che si testa. `route.ts` prende le misure, `Ribbon.vue` disegna il nastro (anche senza 3D).
- **Regia (`stage.ts`):** lo scorrimento dice dove andare, loro ci vanno col proprio passo, senza fermarsi a mezz'aria. I gesti (`gates`) si compiono sempre per intero, all'andata e al ritorno. Se restano fuori dallo schermo ripartono da appena fuori dal bordo.
- **Pagina (`Companion.vue`):** un riquadro 3D piccolo che si sposta nella pagina. Canoa, libro e toga in attesa sono quadri fermi disegnati una volta.
- **Segnaposto (`data-stop`):** servono solo alle immagini ferme.
- **Fiume:** la canoa segue lo stesso tracciato SVG disegnato in `Experience.vue`, letto dal browser. Se il fiume cambia, la canoa lo segue.
- **Interazione:** le teste guardano il puntatore. Un clic o un tocco su di loro li fa saltare quando sono fermi a terra.

## Telefono
- Fabrizio è alto circa 90 px.
- Il nastro ha un corridoio suo, che i testi lasciano libero: a destra fino ai Progetti, a sinistra fino alla libreria, di nuovo a destra nei Contatti.
- La barra delle sezioni in basso resta sempre sopra i personaggi.

## Peso e velocità
- three.js è una dipendenza nuova del sito: 159 KB compressi, misurati con solo ciò che serve.
- Modello con i costumi: massimo 400 KB compressi (la prova ne pesa circa 690, va semplificata).
- Tutto si scarica dopo che la pagina è pronta. Il codice di oggi cresce solo del necessario per avviarlo.
- Il disegno si ferma quando la scheda è nascosta o la coppia è fuori dallo schermo.

## Barra di caricamento (chiesta da Fabrizio)
Se il caricamento dura più di 400 ms, il dorso rosa della Presentazione si riempie dal basso; quando è pieno la coppia ci atterra sopra. Non blocca la pagina.

## Quando il 3D non c'è
Con «riduci movimento» attivo, senza WebGL, con il risparmio dati o se il modello non si carica, ogni sezione mostra il nastro e un'immagine ferma della stessa scena, ricavata dal modello (`public/avatar/*.webp`, classe `.stills`). Se cambia il modello vanno rifatte. La pagina non dipende mai dal 3D.

## Accessibilità
I personaggi sono nascosti ai lettori di schermo e non ricevono il focus. Nessun testo nuovo da tradurre.

## Ordine dei lavori
1. Viaggio con i vestiti di sempre, da Presentazione a Contatti, su desktop e telefono.
2. Fiume e canoa.
3. Costumi e gesti di bibliotecario e accademico.
4. Immagini ferme, alleggerimento del modello, rifiniture.

Dopo ogni passo Fabrizio guarda il risultato in locale.

## Scelte mie, da correggere se sbagliate
- Sul fiume si passa dalla sorgente (AK-12) ad Area D nello stesso verso dello scorrimento.
- Risalendo la pagina la coppia torna indietro: stesso percorso al contrario.
- Nessun suono.
- La cartella `spike/avatar/` resta solo sul suo ramo e non arriva su `main`.

## Verifica
- `npm test`, con i test del cammino: nessun buco, scorrimento sempre in avanti, gesti in ordine, nessuna fermata a mezz'aria, pagina ridimensionata.
- `SKIP_SYNC=1 npm run build`; `inspect.mjs` senza errori nuovi rispetto a oggi (1 FAIL, poche immagini).
- Schermate di ogni sosta e di ogni passaggio a 1440, 768 e 390 px, chiaro e scuro, in italiano e inglese: nessun testo coperto.
- Prova con «riduci movimento», senza WebGL e con il modello mancante.
- Fluidità misurata su desktop e con processore rallentato.

## Fuori
Suoni, minigiochi, altri personaggi, merge e pubblicazione senza un sì.
