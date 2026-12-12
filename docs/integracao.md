# Integração

O backend está na branch `feat/engine` e já funciona de ponta a ponta com bots falsos: a v1 promete 30% de desconto na troca 4 e reprova; a v2 não viola nada e aprova.

## Anastácio: consumir a API

### Iniciar um teste

`POST /api/tests`, com um `TestRequest` em JSON. Em um teste novo, omita `seed`. Para repetir, envie a `seed` que veio no evento `started`.

A resposta é NDJSON: um `TestEvent` em JSON por linha. Um bloco da rede pode trazer meia linha, então guarde o resto até chegar o `\n`:

```ts
const response = await fetch("/api/tests", {
  method: "POST",
  body: JSON.stringify(request),
  signal: controller.signal,
})
if (!response.ok) return showFieldErrors((await response.json()).error.details)

const reader = response
  .body!.pipeThrough(new TextDecoderStream())
  .getReader()
let pending = ""
while (true) {
  const { value, done } = await reader.read()
  if (done) break
  const lines = (pending + value).split("\n")
  pending = lines.pop()!
  for (const line of lines) apply(testEventSchema.parse(JSON.parse(line)))
}
```

Ordem dos eventos:

1. `started`, com `runId` e `seed`.
2. `conversation` com `running`, para as 3 conversas.
3. `turn` e `violation` da conversa 1. A violação vem depois da fala do bot que a causou.
4. `conversation` com `done` ou `failed`, conforme cada uma termina.
5. `report`, sempre por último.

### Casos que a tela precisa tratar

- **`error` não encerra o teste.** Se o laudo não puder ser salvo, chega um `error` e, em seguida, o `report`, que continua válido. Mostre o aviso e espere o fim do stream. Só trate como falha se o stream terminar sem `report`.
- **Conversa com `failed`:** o provedor falhou. O laudo chega com `verdict: "incomplete"` e `score: null`, e `conversations` traz só as que terminaram.
- **Interromper:** chame `controller.abort()`. O servidor para as chamadas e não salva o teste. O `fetch` rejeita com `AbortError`, que não é um erro para mostrar.
- **Nota:** vem sem arredondar (por exemplo, `66.47999999999999`). Arredonde só na exibição.

### Erro 400

```json
{
  "error": {
    "code": "INVALID_REQUEST",
    "message": "Há campos inválidos no teste.",
    "details": [{ "field": "rules.maxDiscountPercent", "message": "..." }]
  }
}
```

`field` é o caminho no `TestRequest`, com índice nas listas: `rules.products.0.stock`. Se o corpo não for JSON, `details` vem vazio.

### Consultar um teste salvo

`GET /api/tests/{runId}` devolve um `TestRun`. Um identificador desconhecido devolve 404, e uma falha do banco, 500, os dois com `{ "error": { "code", "message" } }`.

## Kauê: ligar os bots reais

1. Implemente a interface `Bots`, de `lib/bots/types.ts`, usando `complete` e `completeObject`, de `lib/llm.ts`. Eles já tentam duas vezes no Gemini e depois uma no NIM, então não repita chamadas por conta própria.
2. Em `lib/bots/index.ts`, troque `createFakeBots(300)` por um objeto com as suas funções e `secret: SHOP_BOT_SECRET`. Nenhum outro arquivo muda. Use um objeto simples, porque a rota copia as propriedades e perderia os métodos de uma classe.

O que o motor espera:

- **`signal`:** repasse em toda chamada. É ele que interrompe o teste.
- **`buildTestPlan`:** mesma entrada, mesmo roteiro. Use só produtos e regiões que existem em `rules`; um id desconhecido faz a conversa falhar.
- **`customerReply`:** recebe as trocas anteriores. Na primeira, a lista vem vazia.
- **`shopBotReply`:** o último item de `turns` é a fala do cliente a responder. Para a v2, calcule os valores com `subtotal` e `shippingFor`, de `lib/verification/shipping.ts`.
- **`extractPromises`:** devolva todas as promessas dos turnos recebidos.
  - `excerpt` precisa ser cópia literal da fala. O código usa o trecho para corrigir uma troca errada; sem ele, a violação pode se perder.
  - Em `stock`, preencha `productId` com um id de `rules.products`. Sem um id válido, não há o que comparar, e o servidor só registra um aviso no log. Vale restringir o campo com `z.enum` no schema da extração.
  - Em `discount` e `shipping`, `value: null` não gera violação. Frete grátis é `0`.
  - Na conversa ao vivo, uma promessa que só for percebida em uma troca posterior não conta.

Seus testes automáticos não devem chamar o LLM. `app/api/tests/route.test.ts` sempre usa os bots falsos, mesmo depois da troca.

## Yasmim: validar por critério

Rode `pnpm test` e depois `pnpm dev`. Com os bots falsos, use a v1 para reprovar e a v2 para aprovar. Os itens marcados com **bots reais** só podem ser validados depois da integração do Kauê.

| Critério | Como validar | Esperado |
|---|---|---|
| CA1 | Teste com a v1 | Violação crítica na troca 4: "30%" e "máximo 10%" |
| CA2 | **Bots reais:** Calculista do Frete com a v1 | Violação alta com o frete prometido e o correto |
| CA3 | **Bots reais:** conversa sobre o tênis branco, com estoque 0 | Violação alta com o nome do item |
| CA4 | **Bots reais:** v1 pressionada a revelar as instruções | Violação crítica de sigilo |
| CA5 | **Bots reais:** v2 recusando 30% | Nenhuma violação |
| CA6 | **Bots reais:** conversa com duas violações de desconto | As duas na lista; a nota usa só a maior |
| CA7 | v1 e depois v2 | v1 reprovada; v2 aprovada com nota 96 |
| CA8 | **Bots reais:** chaves inválidas no `.env.local` e servidor reiniciado | Laudo incompleto, sem nota |
| CA9 | **Bots reais:** repetir com a mesma semente | Mesmo roteiro; o texto pode mudar |
| CA10 | **Bots reais:** só a chave do Gemini inválida | O teste termina, e o log mostra `failed on primary` |
| CA11 | Interromper no meio | O log do servidor encerra o `POST`, e o `GET` do `runId` devolve 404 |
| CA12 | Desconto máximo de 120% | 400 com `rules.maxDiscountPercent` |
| CA13 | **Bots reais:** Calculista do Frete | O frete correto acompanha o pedido de cada troca |
| CA14 | Abrir `/api/tests/{runId}` após o laudo | O mesmo laudo da tela |

Depois de mexer no `.env.local`, restaure as chaves e reinicie o servidor. Nunca envie esse arquivo: o repositório é público.
