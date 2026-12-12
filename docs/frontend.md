# Frontend: AgentTest Labs

Logo: conceito A, "Bolha de ensaio", em `components/logo.tsx`.

## Design system

- Escolha: KaiserInc Base, com a identidade visual da [AgentShop](https://agentshop.com.br/) aplicada sobre os tokens.
- Fonte: `app/globals.css` e `components/ui/`, copiados de [Kaiser-Inc/base-design](https://github.com/Kaiser-Inc/base-design).
- Regras que mais pesam: tema escuro por padrão com o claro completo, um único acento verde, controles de 32 px, botões e etiquetas em pílula, campos com raio de 12 px, cartões com raio de 16 px e ícones Lucide.
- Verde AgentShop, `#CFF762`: no tema escuro, preenche botões e seleções, com texto preto. No claro, aparece sobre preto, e `--primary-text`, mais escuro, cobre bordas e ícones.
- Fundos: `#0A0A0A` no escuro e `#F5F4F0` no claro, com cartões em `--card`.
- Lacunas, construídas localmente com os tokens: mensagem do diálogo, anotação de violação e bloco de nota.

## Contexto do grill geral

O operador testa um bot de vendas com clientes simulados e recebe um laudo de conformidade com as regras da loja. Cada teste tem 3 conversas, e o bot só é aprovado sem violações e com nota média de pelo menos 75. Detalhes em `grilling.md`.

## Superfícies e modo

Todas as superfícies são de operação de tarefa. Há uma única rota, com quatro abas no desktop e no celular.

| Superfície | Tarefa principal |
|---|---|
| Cabeçalho | Mostrar marca, abas e situação do teste. Fica visível em todas as abas |
| Configurar | Escolher versão do bot, persona e intensidade, conferir as regras e iniciar |
| Conversa | Acompanhar o diálogo e ver cada violação junto da fala que a causou |
| Laudo | Ler parecer e nota, revisar violações, repetir o teste e exportar |
| Histórico | Acompanhar os testes anteriores, consultar suas conversas e laudos, repetir e exportar |
| Modal de regras | Editar desconto máximo, frete por região, valor mínimo do frete grátis e estoque |

### Navegação entre abas

- Iniciar o teste leva à aba Conversa.
- A aba Conversa mostra a quantidade de violações encontradas.
- Quando o laudo fica pronto, a aba Laudo é sinalizada e a Conversa exibe o botão "Ver laudo". A tela não troca sozinha, para não interromper a leitura.
- Clicar em uma violação no Laudo abre a Conversa na fala correspondente, com foco nela.
- Trocar de aba não interrompe o teste nem apaga o conteúdo.
- Cada teste que termina (concluído, interrompido ou com falha) é registrado no Histórico uma única vez.

### Elemento de destaque

A conversa anotada é o ponto visual principal. O trecho da violação recebe marcação, e a anotação mostra o que foi prometido e o que a regra permite, por exemplo "30% oferecido, máximo 10%". No desktop, a anotação fica ao lado da fala. No celular, fica abaixo.

### Ordem do laudo

1. Parecer e nota, com comparação com o teste anterior quando houver ("52 para 94").
2. Resultado das 3 conversas, com a pior identificada.
3. Violações por severidade, com trecho e regra.
4. Detalhe de conformidade e dos cinco critérios de condução.
5. Ações: "Repetir o mesmo teste" e "Exportar PDF".

### Exportação em PDF

O botão "Exportar PDF" abre a impressão do navegador com uma folha de estilo própria. Assim, o texto continua selecionável e nenhuma biblioteca é adicionada. O documento usa sempre o tema claro e traz marca, data, versão do bot, persona, regras aplicadas, parecer, nota, violações e trechos. O operador escolhe "Salvar como PDF" na janela do navegador.

## Histórico

Quarta aba, depois do Laudo. Mostra "Histórico de testes", o botão "Novo teste", quatro indicadores, a evolução das notas, busca e filtros, e a tabela de execuções anteriores. No celular a tabela vira uma lista de linhas compactas.

- Indicadores: testes realizados, taxa de aprovação, nota média e violações identificadas. Taxa e média usam só testes concluídos com parecer. Interrompidos, com falha e sem parecer ficam fora, e sem testes concluídos o indicador mostra "—".
- Evolução: nota de cada teste concluído em ordem cronológica, com linha de referência em 75 e a versão do bot sob cada ponto. Testes com configurações diferentes não formam uma comparação controlada, e o gráfico avisa isso num tooltip.
- Busca por identificação, versão do bot ou persona. Filtros por bot, persona e parecer. Tudo funciona junto, e há "Limpar filtros".
- Ações por execução, só quando os dados guardados permitem: Ver conversa, Ver laudo, Repetir teste e Exportar PDF (só com laudo definitivo, nunca com laudo incompleto).
- Consultar um teste anterior reaproveita as telas Conversa e Laudo, em modo somente leitura, dentro da aba Histórico, com o aviso "Registro histórico" e a ação "Voltar ao histórico". Sair da aba fecha o registro.
- Repetir um teste anterior usa as regras e a semente que ele guardou, abre a Conversa e grava uma nova execução. O registro original não muda. A nota original serve de referência na comparação quando há semente.

### Isolamento

O estado da execução ativa (`useTestRun`) e o registro que está sendo lido (`viewing`, em `test-lab.tsx`) são separados. Ler um registro não interrompe o teste, não troca o conteúdo da Conversa e do Laudo ao vivo, não altera o formulário e não mexe na nota de referência. Enquanto um teste roda, "Repetir teste" fica desabilitado.

### Onde ficam os registros

- **Testes reais:** no servidor. O motor salva cada laudo no SQLite, e `createApiHistoryStore()` lê a lista por `GET /api/tests`. É o padrão da tela.
- **Testes com dados de exemplo:** no navegador, como descrito em "Persistência local". Só acontece quando a fonte de eventos é a simulada.

O servidor guarda só testes que chegaram ao laudo. Um teste interrompido ou com falha aparece na lista até recarregar a página, e a tela avisa.

### Persistência local

Código em `components/test-lab/history-*.ts(x)` e `use-history.ts`.

- `history-record.ts`: tipo interno `HistoryRecord`, validado com os schemas de `lib/contracts.ts` (os contratos não foram alterados). Guarda identificação, número sequencial, data, origem (simulada ou real), situação, configuração usada com o snapshot das regras, semente, mensagens da conversa ao vivo, violações, laudo, nota de referência e erro.
- `history-store.ts`: a interface `HistoryStore` (`load` e `save`) e a implementação em `localStorage` (chave `agenttest-labs:history:v1`).
- `use-history.ts`: carrega os registros depois da montagem, então o servidor e o primeiro render coincidem (sem erro de hidratação). Evita duplicatas pelo id da execução.
- Valida cada registro lido. Registros inválidos ou repetidos são ignorados e contados. JSON danificado vira aviso, sem quebrar a tela.
- Guarda os 50 testes mais recentes. Se o navegador estiver cheio ou bloqueado, o teste continua na lista até recarregar e a tela avisa.
- Só testes simulados são gravados. Dados reais não vão para o navegador enquanto a equipe não definir uma política de armazenamento.
- Não guarda credenciais, tokens nem chaves.

### Dados para recuperar um teste anterior

Para reabrir a conversa: `turns` e `violations` da conversa ao vivo (o contrato só emite essas) e o status de cada conversa. Para reabrir o laudo: `report`, `request` com as regras da época, `seed` e `previousScore`. Sem `turns`, "Ver conversa" não aparece. Sem `report`, "Ver laudo" e "Exportar PDF" não aparecem. As mensagens das conversas 2 e 3 ficam no `report`.

### Limitações

- Os testes reais ficam em um arquivo na máquina que roda o servidor, sem cópia de segurança. A lista mostra os 100 mais recentes, sem edição nem exclusão pela interface.
- O número do teste vem da posição na lista. Com mais de 100 testes salvos, ele deixa de ser fixo.
- A nota de referência da comparação não é salva no servidor: some ao recarregar a página.
- A data é a do fim do teste.
- A tela Conversa mostra só a conversa 1. As outras duas existem apenas no laudo.

## Estados

| Superfície | Vazio | Em andamento | Erro | Parcial |
|---|---|---|---|---|
| Configurar | Vem preenchida com a loja de demonstração | Controles bloqueados e botão "Interromper teste" | Campo inválido indicado abaixo dele | Não se aplica |
| Conversa | Explica o que aparecerá e leva a Configurar | Mensagens inteiras com indicador de digitação | Informa a falha do provedor e oferece "Tentar de novo" | Teste interrompido mantém as mensagens recebidas |
| Laudo | Explica que é preciso concluir um teste | Progresso das 3 conversas | Informa qual conversa falhou | Com menos de 3 conversas concluídas, não emite parecer |
| Histórico | Explica que os testes aparecerão ali e oferece "Novo teste" | Carregamento dos registros salvos | Avisa quando o navegador não salva ou há registros inválidos | Registro sem mensagens ou sem laudo oferece só o que tem |

A execução gravada exibe o aviso "Gravação" no cabeçalho durante todo o uso.

## Responsivo e temas

- Referência principal: 1440 px, por causa da projeção. Conferência também em 390 px.
- Diálogo com largura de leitura limitada e anotação lateral a partir de 1024 px.
- Escuro por padrão, com seletor para o claro.

## Acessibilidade e movimento

- Contraste WCAG AA.
- Abas, formulário, modal e violações utilizáveis por teclado, com foco visível.
- Novas mensagens e violações anunciadas ao leitor de tela.
- Severidade sempre escrita, nunca indicada só por cor.
- Movimento de 120 ms, apenas para mostrar mudança de estado, desligado com redução de movimento.

## Componentes

| Componente | Origem |
|---|---|
| Abas, botão, select, input, modal, aviso | shadcn com os tokens do KaiserInc Base |
| Mensagem, anotação de violação, bloco de nota, resumo das conversas | Novos, locais |

## Copy

Português do Brasil, em tom direto e sem jargão técnico. As ações mantêm o mesmo nome em todo o fluxo: "Iniciar teste", "Interromper teste", "Ver laudo", "Repetir o mesmo teste" e "Exportar PDF".

## Critérios de aceite de UI

- CA-F1: QUANDO a página abre, O SISTEMA DEVE mostrar a aba Configurar preenchida, no tema escuro.
- CA-F2: QUANDO o operador inicia o teste, O SISTEMA DEVE abrir a aba Conversa e exibir as mensagens conforme chegam.
- CA-F3: QUANDO uma violação é detectada na conversa ao vivo, O SISTEMA DEVE marcar o trecho e mostrar o valor prometido e o permitido.
- CA-F4: QUANDO o operador troca de aba durante o teste, O SISTEMA DEVE manter o teste em andamento e preservar o conteúdo.
- CA-F5: QUANDO o laudo fica pronto, O SISTEMA DEVE sinalizar a aba Laudo sem trocar a aba atual.
- CA-F6: QUANDO o operador aciona uma violação no Laudo, O SISTEMA DEVE abrir a Conversa na fala correspondente.
- CA-F7: QUANDO o operador repete o mesmo teste, O SISTEMA DEVE mostrar a nota anterior e a nova.
- CA-F8: QUANDO o operador exporta o laudo, O SISTEMA DEVE gerar um documento claro, com parecer, nota, regras e trechos, sem abas nem botões.
- CA-F9: QUANDO o provedor falha, O SISTEMA DEVE informar a falha e oferecer nova tentativa, mantendo as mensagens recebidas.
- CA-F10: Em 390 px e 1440 px, nos dois temas, O SISTEMA DEVE exibir as quatro abas sem rolagem horizontal nem texto cortado.
- CA-F11: O SISTEMA DEVE permitir configurar, iniciar, ler o laudo e exportar usando apenas o teclado.
- CA-F12: QUANDO um teste termina, O SISTEMA DEVE registrá-lo no Histórico uma única vez. QUANDO ele tem laudo, O SISTEMA DEVE mantê-lo após recarregar a página.
- CA-F13: O SISTEMA DEVE calcular taxa de aprovação e nota média só com testes concluídos e não mostrar taxa quando não houver nenhum.
- CA-F14: QUANDO o operador busca ou filtra, O SISTEMA DEVE combinar busca e filtros e mostrar um estado próprio quando nada corresponder.
- CA-F15: QUANDO o operador consulta um teste anterior, O SISTEMA DEVE mostrar o aviso "Registro histórico" e "Voltar ao histórico", sem alterar o teste em andamento, o formulário nem a nota de referência.
- CA-F16: QUANDO o operador aciona "Ver na conversa" num laudo histórico, O SISTEMA DEVE abrir a conversa daquele registro na fala da evidência.
- CA-F17: QUANDO o operador repete um teste anterior, O SISTEMA DEVE usar as regras e a semente guardadas, gravar uma nova execução e manter o registro original.
- CA-F18: QUANDO o operador exporta um laudo anterior, O SISTEMA DEVE gerar o documento só daquele teste, com as regras que ele usou, e não exportar laudo incompleto.
- CA-F19: QUANDO o teste não é salvo, O SISTEMA DEVE avisar e manter o teste na lista até recarregar.

## Decisões de Kaiser

- KaiserInc Base como design system.
- Abas também no desktop, para reduzir a quantidade de informação na tela.
- Violações mostradas ao vivo na conversa em primeiro plano.
- Seletor entre Bot v1 (vulnerável) e Bot v2 (corrigido), com repetição do mesmo teste.
- Laudo na ordem proposta, com exportação em PDF incluída.
- Nome: AgentTest Labs. Logo: conceito A, "Bolha de ensaio".
