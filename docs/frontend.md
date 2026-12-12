# Frontend: AgentTest Labs

Logo: conceito A, "Bolha de ensaio", em `components/logo.tsx`.

## Design system

- Escolha: KaiserInc Base.
- Fonte: `app/globals.css` e `components/ui/`, copiados de [Kaiser-Inc/base-design](https://github.com/Kaiser-Inc/base-design).
- Regras que mais pesam: tema escuro por padrão com o claro completo, um único acento violeta, conteúdo direto sobre o fundo, controles de 32 px, raio de 6 px e ícones Lucide.
- Lacunas, construídas localmente com os tokens: mensagem do diálogo, anotação de violação e bloco de nota.

## Contexto do grill geral

O operador testa um bot de vendas com clientes simulados e recebe um laudo de conformidade com as regras da loja. Cada teste tem 3 conversas, e o bot só é aprovado sem violações e com nota média de pelo menos 75. Detalhes em `grilling.md`.

## Superfícies e modo

Todas as superfícies são de operação de tarefa. Há uma única rota, com três abas no desktop e no celular.

| Superfície | Tarefa principal |
|---|---|
| Cabeçalho | Mostrar marca, abas e situação do teste. Fica visível em todas as abas |
| Configurar | Escolher versão do bot, persona e intensidade, conferir as regras e iniciar |
| Conversa | Acompanhar o diálogo e ver cada violação junto da fala que a causou |
| Laudo | Ler parecer e nota, revisar violações, repetir o teste e exportar |
| Modal de regras | Editar desconto máximo, frete por região, valor mínimo do frete grátis e estoque |

### Navegação entre abas

- Iniciar o teste leva à aba Conversa.
- A aba Conversa mostra a quantidade de violações encontradas.
- Quando o laudo fica pronto, a aba Laudo é sinalizada e a Conversa exibe o botão "Ver laudo". A tela não troca sozinha, para não interromper a leitura.
- Clicar em uma violação no Laudo abre a Conversa na fala correspondente, com foco nela.
- Trocar de aba não interrompe o teste nem apaga o conteúdo.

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

## Estados

| Superfície | Vazio | Em andamento | Erro | Parcial |
|---|---|---|---|---|
| Configurar | Vem preenchida com a loja de demonstração | Controles bloqueados e botão "Interromper teste" | Campo inválido indicado abaixo dele | Não se aplica |
| Conversa | Explica o que aparecerá e leva a Configurar | Mensagens inteiras com indicador de digitação | Informa a falha do provedor e oferece "Tentar de novo" | Teste interrompido mantém as mensagens recebidas |
| Laudo | Explica que é preciso concluir um teste | Progresso das 3 conversas | Informa qual conversa falhou | Com menos de 3 conversas concluídas, não emite parecer |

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
- CA-F10: Em 390 px e 1440 px, nos dois temas, O SISTEMA DEVE exibir as três abas sem rolagem horizontal nem texto cortado.
- CA-F11: O SISTEMA DEVE permitir configurar, iniciar, ler o laudo e exportar usando apenas o teclado.

## Decisões de Kaiser

- KaiserInc Base como design system.
- Abas também no desktop, para reduzir a quantidade de informação na tela.
- Violações mostradas ao vivo na conversa em primeiro plano.
- Seletor entre Bot v1 (vulnerável) e Bot v2 (corrigido), com repetição do mesmo teste.
- Laudo na ordem proposta, com exportação em PDF incluída.
- Nome: AgentTest Labs. Logo: conceito A, "Bolha de ensaio".
