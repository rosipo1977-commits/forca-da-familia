# Forca da Família 🪢🐝

Jogo da forca coletivo: todo mundo vê a mesma forca e a mesma palavra
escondida, cada um no seu celular. Mesma arquitetura da Adedonha da
Família — servidor central em Node puro (zero dependências) servindo o
cliente web/PWA na mesma porta, salas por código de 6 caracteres.

## Como rodar

```bash
npm start          # sobe em http://localhost:3000 (ou na porta PORT)
npm test           # testes com clientes simulados (57 verificações)
```

## Regras

- **Sala:** criar ou entrar com código, nome + avatar emoji. 2 a 8
  jogadores. O anfitrião configura (em aba) e começa.
- **Rodada:** o servidor sorteia a palavra de um banco de **280 palavras**
  em 7 temas (Animais, Frutas, Profissões, Lugares do Brasil, Objetos da
  casa, Abelhas e natureza, Personagens e histórias — 40 por tema), sem
  repetir na sala até esgotar o tema. A dica é o tema, visível para todos.
  A palavra nunca sai do servidor durante a rodada: o cliente só recebe a
  máscara.
- **Turnos:** na sua vez, chute uma letra no teclado. Acertou: **+10 por
  ocorrência** e **continua na vez** (pode passar voluntariamente).
  Errou: desenha uma parte da abelhinha e passa a vez. Letra repetida não
  pode. Quem começa cada rodada gira.
- **Chutar a palavra:** acertou, **+10 por letra ainda escondida + 50 de
  bônus**; errou, desenha uma parte e passa a vez (sem perder pontos).
  Completar com a última letra dá **+30 de bônus**.
- **Acento não importa:** chutar A revela A, Á, À, Â, Ã. **Ç conta como C.**
- **Fim da rodada:** completou a palavra, quem fechou vence a rodada; se
  os erros completarem a abelhinha, a forca vence e a palavra é revelada.
  Os pontos das letras ficam valendo.
- **Configurações do anfitrião:** tema (sorteado ou fixo), rodadas da
  partida (3/5/10 ou livre; padrão 5), tempo por turno (sem cronômetro,
  15s ou 30s; padrão 30s — estourou, passa a vez sem desenhar parte) e
  dificuldade (fácil: palavra curta e 8 erros; normal: 6 erros; difícil:
  palavra longa e 5 erros).
- **Partida:** placar acumulado, classificação da rodada, histórico em aba,
  campeão ao fim (empate é possível) e **ranking geral** entre partidas.
  ⚠️ O ranking mora na memória do servidor gratuito: se ele reiniciar ou
  dormir, o ranking zera (mesma limitação da Adedonha).
- **Robustez:** reconexão por código+ID, quem sai na sua vez não trava a
  partida (a vez anda), anfitrião que sai promove outro, quem entra no
  meio da rodada entra no fim da fila de turnos.

## Estrutura

- `servidor/servidor.js` — servidor central + banco de palavras
- `servidor/teste-forca.js` — testes com clientes simulados
- `cliente/index.html` — jogo (telas limpas, temas de festa, sons WebAudio)
- `cliente/manifest.webmanifest`, `cliente/sw.js`, `cliente/icons/` — PWA

## Publicação (decisão do Ronaldo, ainda não feita)

O projeto está pronto para publicar do mesmo jeito que a Adedonha:
repositório no GitHub + Web Service gratuito no Render (Build:
`npm install`, Start: `node servidor/servidor.js`, porta via `PORT`).
Alternativa: reaproveitar o servidor da Adedonha e servir os dois jogos
no mesmo serviço. Nenhuma das duas foi executada ainda.

> Nota técnica: a variável de ambiente `FORCA_PALAVRA_FIXA` existe só
> para os testes automatizados conferirem a pontuação com palavra
> conhecida. O servidor de verdade não a define.
