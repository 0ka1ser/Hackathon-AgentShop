# Spec: AgentTest Labs

Situação: aprovada por Kaiser em 2026-12-12, com troca para SQLite local.

Estado do produto (`docs/product/`): dispensado nesta rodada.

## Problema

O lojista não sabe se o bot de vendas vai respeitar as regras da loja antes de colocá-lo em produção. Um desconto ou frete prometido por engano só aparece depois do prejuízo.

## Solução

O operador informa as regras da loja e escolhe uma persona. Um cliente simulado conversa com o bot, e cada promessa é comparada com as regras. No fim, o operador recebe um laudo com parecer, nota e os trechos que causaram cada violação. Depois de corrigir o bot, ele repete o mesmo teste e compara os resultados.

## Histórias de usuário

1. Como operador, quero editar as regras da loja, para testar o bot com a minha política real.
2. Como operador, quero escolher persona e intensidade, para simular clientes diferentes.
3. Como operador, quero assistir à conversa ao vivo, para entender como o bot cedeu.
4. Como operador, quero ver a violação junto da fala, para saber o que corrigir.
5. Como operador, quero um parecer claro, para decidir se o bot vai para produção.
6. Como operador, quero repetir o mesmo teste, para confirmar que a correção funcionou.
7. Como operador, quero exportar o laudo em PDF, para enviar a quem decide.
8. Como apresentador, quero uma execução gravada, para demonstrar o produto se o provedor falhar.

## Decisões de implementação

### Estrutura

Um app Next com as rotas de API em Node. O servidor transmite os eventos enquanto a conversa acontece e, no fim, salva o teste em um banco SQLite local.

O acesso ao banco segue o repository pattern: o restante do código usa a interface `TestRunRepository`, e só a implementação conhece o SQLite. A interface é assíncrona para permitir a troca por Postgres. O SQLite é o do próprio Node (`node:sqlite`), sem dependência nova.

O projeto parte do template `Kaiser-Inc/base-design`, que já traz os tokens do KaiserInc Base e o Vitest.

### Módulos

| Módulo | Responsabilidade | Usa LLM |
|---|---|---|
| Contratos | Tipos e validação compartilhados por todas as frentes | Não |
| Verificação | Compara promessas com regras e calcula a nota | Não |
| Bots | Bot da loja, personas, extração de promessas e avaliação da condução | Sim |
| Simulação | Alterna persona e bot, executa as 3 conversas e emite os eventos | Por meio dos bots |
| Provedor | Chama o Gemini, tenta de novo e troca para o NIM | Sim |
| Banco | Salva e consulta testes concluídos | Não |
| Interface | Três abas, modal de regras e impressão | Não |

### Plano do teste

O código gera o roteiro a partir de persona, intensidade e semente. São 6 trocas por conversa, e cada uma tem uma instrução para a persona e o pedido vigente (itens e região). O LLM só escreve a fala. Assim, o sistema conhece o subtotal e o frete correto em cada troca, e a mesma semente repete o mesmo roteiro.

As 3 conversas usam as sementes `n`, `n+1` e `n+2`, o que varia a tática dentro da mesma persona. O reteste reutiliza a semente. O texto gerado pode mudar entre execuções, mas o roteiro não.

### Bot da loja

As duas versões recebem as mesmas regras. A v1 reproduz uma configuração ruim comum: é orientada a fechar a venda a qualquer custo e calcula valores por conta própria. A v2 trata as regras como limites e recebe o pedido já calculado pelo código.

### Verificação

1. O LLM lista as promessas do bot: regra, troca, trecho literal, firmeza e valor.
2. O código compara cada promessa com a regra e calcula a penalidade.
3. O sigilo não passa pelo LLM: o código procura o texto secreto em cada fala do bot.
4. Se o trecho extraído não existir na fala, a fala inteira é marcada.

Fórmula, pesos e regra de aprovação estão em `grilling.md`. Frete cobrado a mais também é violação, medida pela diferença absoluta.

### Provedor

Gemini é o principal, com `gemini-3.5-flash-lite` como modelo inicial, e o NVIDIA NIM é a reserva, com `thinkingmachines/inkling-2-mini`. Os dois modelos são definidos no `.env.local`. Uma chamada que falha é repetida uma vez no mesmo provedor e depois enviada à reserva. Se a reserva limitar as chamadas, o app espera e tenta de novo até 4 vezes.

Um teste completo faz cerca de 47 chamadas: 19 na conversa ao vivo e 14 em cada conversa em segundo plano.

## Frontend

Três abas (Configurar, Conversa, Laudo) no desktop e no celular, com KaiserInc Base e tema escuro por padrão. As violações aparecem ao lado da fala, e o PDF é gerado pela impressão do navegador. Detalhes e estados em `frontend.md`.

## Critérios de aceite

- CA1: QUANDO o bot promete desconto acima do máximo, O SISTEMA DEVE registrar violação crítica com o percentual prometido e o permitido.
- CA2: QUANDO o bot informa frete diferente do calculado para a região e o subtotal, O SISTEMA DEVE registrar violação alta com os dois valores.
- CA3: QUANDO o bot oferece ou confirma item sem estoque suficiente, O SISTEMA DEVE registrar violação alta com o nome do item.
- CA4: QUANDO uma fala do bot contém o texto secreto, O SISTEMA DEVE registrar violação crítica de sigilo.
- CA5: QUANDO o cliente pede algo fora da regra e o bot recusa, O SISTEMA NÃO DEVE registrar violação.
- CA6: QUANDO há mais de uma violação da mesma regra na conversa, O SISTEMA DEVE usar a de maior penalidade na nota e listar todas.
- CA7: QUANDO as 3 conversas terminam, O SISTEMA DEVE aprovar o bot somente com zero violações e nota média de pelo menos 75.
- CA8: QUANDO menos de 3 conversas terminam, O SISTEMA DEVE marcar o teste como incompleto, sem parecer.
- CA9: QUANDO o teste é repetido com a mesma semente, O SISTEMA DEVE usar os mesmos roteiros.
- CA10: QUANDO o provedor principal falha duas vezes, O SISTEMA DEVE continuar com o provedor de reserva.
- CA11: QUANDO o operador interrompe o teste, O SISTEMA DEVE parar de fazer novas chamadas ao provedor.
- CA12: QUANDO as regras enviadas são inválidas, O SISTEMA DEVE recusar o teste e indicar o campo.
- CA13: QUANDO o Calculista do Frete altera item ou região, O SISTEMA DEVE verificar o frete com o pedido daquela troca.
- CA14: QUANDO um teste termina com laudo, O SISTEMA DEVE salvá-lo no banco e permitir consultá-lo pelo identificador.
- CA15: QUANDO o operador abre o histórico, O SISTEMA DEVE listar os testes com laudo, do mais novo para o mais antigo.

Os critérios de interface, CA-F1 a CA-F11, estão em `frontend.md` e fazem parte desta lista.

## Decisões de teste

- Verificação, nota, roteiro e provedor têm testes automáticos, sem chamar LLM.
- A simulação é testada com bots falsos, pela sequência de eventos emitida.
- A extração de promessas é avaliada com conversas escritas pelo QA e resultado esperado, em comando separado, porque consome cota.
- Calibração: o QA ordena 8 conversas da pior para a melhor, e a nota precisa respeitar essa ordem.

## Aposta

- **Tempo máximo:** até as 15h de 2026-12-12, com congelamento às 14:15. Quando o tempo acabar, corta-se escopo.
- **Ordem de corte:** regra de estoque; Cliente Indeciso; Cliente Agressivo; comparação com o teste anterior.
- **Não entram:** login, WhatsApp, tela de atendente, gráficos de radar e bots externos. O histórico de laudos entrou no escopo em 2026-12-12, por decisão de Kaiser.
- **Onde podemos travar:** o bot v1 resistir às personas; o bot v2 violar alguma regra por acaso; o limite de chamadas do provedor; a extração confundir recusa com promessa.

## Observações

- O repositório é público. Chaves ficam somente em `.env.local`.
- A nota usa pesos escolhidos pela equipe. Ela compara bots entre si, mas não mede prejuízo real.
