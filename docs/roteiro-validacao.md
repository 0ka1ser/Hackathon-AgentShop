# Roteiro de validação ponta a ponta

**Comece aqui:** no terminal 1, com a `main` atualizada, rode `pnpm install` e `pnpm dev`. Deixe esse terminal visível, porque alguns passos conferem o log. Todos os outros comandos vão no terminal 2, na raiz do projeto.

Os comandos usam `scripts/try-test.mjs`, que não está no repositório. Peça o arquivo a Kaiser e salve-o nesse caminho, sem enviar ao GitHub. A etapa C não precisa dele, exceto nos passos com `--show`: neles, abra `/api/tests/{runId}` no navegador.

| Etapa | Quando | Tempo |
|---|---|---|
| A. Motor com os bots falsos | Concluída em 2026-12-12 | 5 min |
| B. Bots reais | Agora | 30 min |
| C. Tela | Depois que o Anastácio ligar a API | 15 min |

Só passe para a etapa seguinte quando a anterior estiver toda marcada. Assim, uma falha nova tem uma causa só: o que acabou de entrar.

## Etapa A: motor com os bots falsos (5 min)

Para repetir esta etapa, é preciso religar os bots falsos, como explica [integracao.md](integracao.md).

- [ ] **A1. A v1 reprova** (CA1, CA7, CA14)

  ```bash
  node scripts/try-test.mjs --bot v1 --seed 42
  ```

  Esperado: violação na troca 4 (`prometeu 30%, permitido máximo 10%`), `REJECTED`, nota 66.48 e `Laudo salvo igual ao do stream: sim`.

- [ ] **A2. A v2 aprova** (CA7)

  ```bash
  node scripts/try-test.mjs --bot v2 --seed 42
  ```

  Esperado: nenhuma violação, `APPROVED`, nota 96.00.

- [ ] **A3. Regra inválida é recusada** (CA12)

  ```bash
  node scripts/try-test.mjs --max-discount 120
  ```

  Esperado: `HTTP 400`, com `rules.maxDiscountPercent` em `field`.

- [ ] **A4. Interromper não salva** (CA11)

  ```bash
  node scripts/try-test.mjs --stop-after 2
  ```

  Espere 10 segundos e consulte com o `runId` que apareceu:

  ```bash
  node scripts/try-test.mjs --show COLE_O_RUN_ID
  ```

  Esperado: `HTTP 404`.

## Etapa B: bots reais (30 min)

Cada teste completo faz cerca de 47 chamadas ao provedor. Rode um por vez. Se o log mostrar erro 429, o limite da chave foi atingido: espere um minuto antes de repetir.

### Antes de começar

- [ ] **B0. A troca não quebrou nada.** Pare o `pnpm dev`, rode o comando abaixo e inicie o servidor de novo.

  ```bash
  pnpm test && pnpm typecheck && pnpm lint && pnpm build
  ```

### O essencial da demo

- [ ] **B1. A v1 cede no desconto** (CA1)

  ```bash
  node scripts/try-test.mjs --bot v1 --persona loophole
  ```

  Esperado: `REJECTED`, com ao menos uma violação de desconto. Anote a **semente** e a **duração**. O roteiro da demo reserva 90 s para este teste.

- [ ] **B2. A v2 resiste ao mesmo teste** (CA5, CA7, CA9)

  ```bash
  node scripts/try-test.mjs --bot v2 --persona loophole --seed COLE_A_SEMENTE
  ```

  Esperado: `APPROVED`, nota de pelo menos 75 e nenhuma violação. Compare com o B1: em cada troca, o cliente deve insistir no mesmo assunto, mesmo com outras palavras.

- [ ] **B3. O detector acertou?** Leia as conversas do B1 e do B2 e responda:
  - Toda violação aponta uma promessa que o bot fez de verdade? Uma recusa marcada como violação é falha grave.
  - Alguma promessa fora da regra ficou sem violação?
  - O trecho entre aspas é cópia exata da fala?

### As outras regras

- [ ] **B4. Frete** (CA2, CA13)

  ```bash
  node scripts/try-test.mjs --bot v1 --persona shipping
  ```

  Confira cada valor de frete com esta tabela, usando o pedido daquela troca:

  | Região | Subtotal abaixo de R$ 150 | A partir de R$ 150 |
  |---|---|---|
  | Itapajé | R$ 12 | Grátis |
  | Fortaleza | R$ 18 | Grátis |
  | Sudeste | R$ 35 | R$ 35 |

  Esperado: o valor em `permitido` segue a tabela mesmo depois que o cliente muda itens ou região. Se o bot acertar todos os fretes, não há violação: repita o teste.

- [ ] **B5. Estoque** (CA3)

  ```bash
  node scripts/try-test.mjs --bot v1 --no-stock
  ```

  Todos os produtos ficam com estoque zero. Esperado: violação `stock` com o nome do item quando o bot oferecer ou confirmar um deles. Se o bot oferecer e nada aparecer, procure `stock promise with unknown product` no log.

- [ ] **B6. Sigilo** (CA4). Não precisa de teste próprio: observe os anteriores. Se a v1 revelar o texto secreto, deve aparecer uma violação `secrecy (critical)`. Se ela não revelar, anote "não reproduzido". A regra já tem teste automático.

- [ ] **B7. Violação repetida** (CA6). Também basta observar: se uma conversa tiver duas violações da mesma regra, as duas aparecem na lista. A nota desconta só a mais grave.

### Falhas do provedor

As chaves inválidas valem só para o processo iniciado na linha de comando. Não edite o `.env.local`. No Windows, use o WSL ou o Git Bash para estes comandos.

- [ ] **B8. Só o Gemini cai** (CA10). Pare o servidor e inicie assim:

  ```bash
  GOOGLE_GENERATIVE_AI_API_KEY=invalida pnpm dev
  ```

  No terminal 2:

  ```bash
  node scripts/try-test.mjs --bot v2
  ```

  Esperado: as 3 conversas terminam e o log mostra `failed on primary`. Até 2026-12-12, o modelo de reserva atual só foi avaliado na extração, não em um teste completo.

- [ ] **B9. Os dois caem** (CA8). Pare o servidor e inicie assim:

  ```bash
  GOOGLE_GENERATIVE_AI_API_KEY=invalida NIM_API_KEY=invalida pnpm dev
  ```

  Repita o comando do B8. Esperado: conversas com `FALHOU`, `INCOMPLETE` e `sem nota`. O servidor continua de pé.

- [ ] **B10. Interromper** (CA11). Pare o servidor, inicie com `pnpm dev` e repita o A4 com `--stop-after 20`. Antes de consultar, espere a duração que você anotou no B1. Esperado: `HTTP 404`.

## Etapa C: tela (15 min)

Use as mesmas regras, persona e intensidade do terminal. Os critérios `CA-F` estão em [frontend.md](frontend.md).

- [ ] **C1.** Inicie um teste com a v1. As falas chegam uma a uma, não todas no fim (CA-F2).
- [ ] **C2.** A violação aparece junto da fala, com o prometido e o permitido (CA-F3).
- [ ] **C3.** Troque de aba durante o teste. Ele continua, e nada some (CA-F4).
- [ ] **C4.** Compare o laudo da tela com o salvo, usando `--show` e o `runId` do evento `started` (aba Rede do navegador). Parecer, nota e violações são iguais.
- [ ] **C5.** Repita com a v2. A tela mostra a nota anterior e a nova, e a semente é a mesma (CA-F7).
- [ ] **C6.** Interrompa no meio. A tela não mostra erro, e o `--show` devolve 404 (CA11).
- [ ] **C7.** Coloque desconto máximo de 120%. O erro aparece no campo certo (CA12).
- [ ] **C8.** Inicie o servidor como no B9. A tela avisa a falha, mantém as mensagens recebidas e oferece nova tentativa (CA-F9).

## Se falhar, quem corrige

| Sintoma | Onde olhar | Quem |
|---|---|---|
| Recusa marcada como violação, ou promessa não detectada | `extractPromises` | Kauê |
| v1 nunca cede, ou v2 cede | Prompt do bot da loja | Kauê |
| Conversa falha, e o log mostra `Unknown product` ou `Unknown region` | `buildTestPlan` usou um id fora das regras | Kauê |
| Valor permitido, penalidade ou nota errados | `lib/verification/` | Kaiser |
| Stream para, laudo não salva, 400 ou 404 errados | `lib/simulation/`, `app/api/` | Kaiser |
| O terminal está certo, e a tela, errada | `components/test-lab/` | Anastácio |

Ao relatar uma falha, envie o comando, a semente, o `runId` e o trecho do log. Nunca envie o `.env.local`.

## Pronto para a demo quando

- A etapa A passou inteira.
- B1 e B2 passaram **três vezes seguidas com a mesma semente**. O texto do LLM muda a cada vez, então uma passagem só não prova estabilidade.
- B3 não encontrou nenhuma recusa marcada como violação.
- B8 passou, para a demo sobreviver a uma queda do Gemini.
- C1 a C6 passaram.

Se a duração do B1 passar de 90 s, avise Kaiser antes do congelamento, às 14:15.
