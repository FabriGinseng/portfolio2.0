# Fabrizio e Cody, compagni di viaggio

Stato: approvato il 22 dicembre 2026. Tutti e quattro i passi fatti in locale. Parte dalla prova in `spike/avatar/` (aspetto dei personaggi approvato).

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

## Scene (approvate)
| Sezione | Dove | Costume | Gesto |
|---|---|---|---|
| Presentazione | sul dorso rosa, il più basso, tra il verde e l'ambra | i vestiti di sempre | saluta; Cody scodinzola |
| Chi sono | sulla foto di Fabrizio, poi sotto le foto | i vestiti di sempre | cammina; Cody annusa la sua foto |
| Progetti | sul dorso che sporge | bibliotecario: occhiali, maglione chiaro, libro | legge; Cody dorme. Se si apre un libro, alza lo sguardo |
| Esperienza | in canoa sul fiume | esploratore: cappello, pagaia | pagaia seguendo le curve; Cody a prua |
| Formazione | sopra la libreria disegnata e animata (`Bookcase.vue`) | accademico: toga bordeaux aperta su camicia e cravatta, tocco, diploma arrotolato | sale sulla scala scorrevole e la percorre col diploma alzato, i libri saltano al passaggio; Cody lo segue dal ripiano e si guardano; Cody con un tocco piccolo |
| Contatti | vicino alla mail | i vestiti di sempre | si siede e saluta; Cody seduto |

## Approcci per il movimento
1. **Una coppia che viaggia (scelta di Fabrizio):** è l'idea del compagno di viaggio; chiede uno spazio libero in ogni sezione.
2. Una scena 3D per sezione: più semplice, ma non si vede il viaggio.
3. Mista, viaggio solo sul fiume: meno lavoro, ma la coppia sparisce tra le sezioni.

## Come si costruisce
- **Modelli:** `avatar/build.py`, dallo script della prova, genera un solo `public/avatar.glb` con personaggi, costumi, libro, canoa e pagaia. I costumi sono parti che si accendono e si spengono.
- **Animazioni:** nel codice, ruotando testa, braccia, gambe, coda e zampe attorno ai loro perni, come nella prova. Nessuno scheletro.
- **Pagina:** un componente `Companion.vue` con un riquadro 3D piccolo, fisso sullo schermo, che si sposta. Non un 3D a tutto schermo: costa molto meno a telefoni e batterie.
- **Punti di sosta:** ogni sezione contiene un segnaposto vuoto (`data-stop`) che riserva lo spazio. Una funzione pura riceve posizione dello scorrimento e soste, e restituisce scena, posizione e avanzamento. È la parte che si testa.
- **Passaggi:** tutto il viaggio è una funzione continua dello scorrimento (chiesto da Fabrizio): chi si ferma a metà li ferma a metà, chi risale li fa tornare. Tra soste vicine fanno un salto ad arco. Il cambio d'abito è a tempo e tutto insieme, mentre sono nascosti: cappello di paglia e canoa esistono solo sul fiume, e nessuna posizione di scorrimento li lascia a metà o di spalle; dove passerebbero a lungo sopra ai testi escono dal bordo e rientrano più sotto (`data-exit`, `data-enter`).
- **Fiume:** la canoa segue lo stesso tracciato SVG disegnato in `Experience.vue`, letto dal browser. Se il fiume cambia, la canoa lo segue.
- **Interazione:** le teste guardano il puntatore. Un clic o un tocco su di loro li fa saltare, solo quando sono fermi a una sosta; durante i passaggi i clic vanno alla pagina.

## Telefono
- Coppia alta circa 110 px alle soste.
- Sul fiume la canoa sta nella striscia di 76 px a sinistra, senza toccare i testi.
- La barra delle sezioni in basso resta sempre sopra i personaggi.

## Peso e velocità
- three.js è una dipendenza nuova del sito: 159 KB compressi, misurati con solo ciò che serve.
- Modello con i costumi: massimo 400 KB compressi (la prova ne pesa circa 690, va semplificata).
- Tutto si scarica dopo che la pagina è pronta. Il codice di oggi cresce solo del necessario per avviarlo.
- Il disegno si ferma quando la scheda è nascosta o la coppia è fuori dallo schermo.

## Barra di caricamento (chiesta da Fabrizio)
Se il caricamento dura più di 400 ms, il dorso rosa della Presentazione si riempie dal basso; quando è pieno la coppia ci atterra sopra. Non blocca la pagina.

## Quando il 3D non c'è
Con «riduci movimento» attivo, senza WebGL, con il risparmio dati o se il modello non si carica, ogni sosta mostra un'immagine ferma della stessa scena, ricavata dal modello (`public/avatar/*.webp`, classe `.stills`). Se cambia il modello vanno rifatte. La pagina non dipende mai dal 3D.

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
- `npm test`, con i test della funzione delle soste: prima, dopo e tra due soste, sezioni di altezza diversa, pagina ridimensionata.
- `SKIP_SYNC=1 npm run build`; `inspect.mjs` senza errori nuovi rispetto a oggi (1 FAIL, poche immagini).
- Schermate di ogni sosta e di ogni passaggio a 1440, 768 e 390 px, chiaro e scuro, in italiano e inglese: nessun testo coperto.
- Prova con «riduci movimento», senza WebGL e con il modello mancante.
- Fluidità misurata su desktop e con processore rallentato.

## Fuori
Suoni, minigiochi, altri personaggi, merge e pubblicazione senza un sì.
