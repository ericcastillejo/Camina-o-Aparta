# Camina o Aparta

Joc web multijugador en temps real inspirat en **Llum Verda, Llum Vermella**, amb perspectiva 2.5D en Canvas HTML5 i sincronització en temps real.

## Arrencada ràpida

```bash
npm install
npm start
```

Obre `http://localhost:3000` al navegador (pots obrir diverses pestanyes o dispositius a la mateixa xarxa per jugar en multijugador).

## Proves automàtiques

```bash
npm test
```

## API REST

- `GET /api/health`: estat del servidor.
- `GET /api/mapes`: llista dels 8 mapes temàtics i els seus vigilants.
- `GET /api/partides/:id/resultat`: retorna en JSON el guanyador, el rànquing complet, el temps total i les faltes de cada jugador (accepta l'ID de partida o el codi de sala).
