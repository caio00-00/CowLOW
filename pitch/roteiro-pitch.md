# CowLOW: roteiro do pitch (3 minutos)

Demoday do Vackathon, 12/12/2026. Pitch de até 3 minutos e até 2 minutos de perguntas.
Slides: `index.html` (abra no Chrome, aperte **F** para tela cheia e **N** para ver este roteiro embaixo de cada slide).

**A ideia central, em uma frase:** o pequeno produtor de leite não sabe quanto custa o litro que vende; o CowLOW mostra isso no celular, por voz, e aponta onde economizar, começando pela comida do rebanho.

**Personagem:** José, do Sítio Boa Vista (fictício, são os dados de demonstração do app). 14 vacas em lactação, cerca de 170 L por dia, vende a R$ 2,45 o litro.

---

## Fala, slide a slide

| Tempo | Slide | O que dizer |
|---|---|---|
| 0:00 a 0:10 | 1. Capa | "Mais de um milhão de famílias tiram leite todo dia no Brasil. A maioria não sabe responder uma pergunta simples: quanto custa produzir um litro? O CowLOW responde isso no celular, por voz." |
| 0:10 a 0:35 | 2. Conheça o José | "Esse é o José. 14 vacas, uns 170 litros por dia, vende para o laticínio a R$ 2,45. Ele anota tudo no caderno. Pergunte quanto custa o litro: ele não sabe. Quando a ração sobe, ele só descobre que trabalhou no prejuízo no fim do mês, quando o dinheiro não fecha." |
| 0:35 a 0:55 | 3. O tamanho do problema | "E ele não está sozinho. São 1,17 milhão de produtores de leite, e 93% tiram até 200 litros por dia. A comida do rebanho é cerca de 60% do custo. O concentrado subiu 11% em um ano, e o preço do leite caiu mais de 5% só em outubro. Quem não mede o custo do litro está apostando." |
| 0:55 a 1:10 | 4. A solução | "O CowLOW instala pelo navegador, sem loja, e funciona sem internet. Quatro passos: fala o que gastou, vê o custo do litro com alerta de prejuízo, tira foto do pasto para uma triagem e chama o técnico com um toque. Um assistente acompanha tudo." |
| 1:10 a 1:25 | 5. Registrar por voz | "O José aperta o microfone e fala do jeito dele: 'comprei 10 sacos de ração por 600 reais'. O app entende gasto, ração, 10 sacos, R$ 600, e pede para ele confirmar. Sem sinal, fica no celular e sobe depois, sem duplicar." |
| 1:25 a 1:45 | 6. Custo e alerta | "Com os registros, o app faz a conta. Em novembro o litro do José custou R$ 2,68, e ele recebeu R$ 2,45: 23 centavos de prejuízo por litro. O gráfico mostra quando: nas semanas em que ele passou de 20 para 25 sacos de ração e o leite caiu, o custo foi a R$ 3,08. O app avisa na semana, não no fim do mês." |
| 1:45 a 2:00 | 7. Triagem do pasto | "Onde economizar? Pasto é a comida mais barata. Ele tira de 2 a 4 fotos e responde perguntas simples. O app aponta os indícios, aqui capim rapado e chão descoberto, com o nível de confiança. E deixa claro: foto não substitui análise de solo. Por isso recomenda o técnico." |
| 2:00 a 2:15 | 8. Técnico e assistente | "Com um toque, ele pede o técnico, que recebe as fotos, as respostas e o custo do litro, e chama o José no WhatsApp. O José acompanha: solicitada, agendada, realizada. O assistente explica por que o custo subiu, com os números dele, e nunca dá dose: isso é do técnico." |
| 2:15 a 2:30 | 9. Exemplo em números | "Em números: o José gastou R$ 13.220 e tirou 4.937 litros. Perdeu cerca de R$ 1.100 no mês. Se o pasto recuperado cortar 20% da ração, uma premissa que o técnico valida, são R$ 1.760 a menos por mês, o litro cai para R$ 2,32 e volta a dar lucro. Em um ano, R$ 21 mil de diferença." |
| 2:30 a 2:45 | 10. Como colocamos de pé | "Já funciona. App web instalável na Vercel, banco, login e fotos no Supabase com regras de acesso, e a IA da Anthropic só no servidor. No piloto a infraestrutura é gratuita, pagamos só a IA, centavos por triagem. Com mil produtores, uns 500 dólares por mês." |
| 2:45 a 2:55 | 11. Sustentabilidade | "Para o produtor é de graça. Quem paga é quem ganha com leite mais barato e estável: laticínios e cooperativas, por produtor atendido, e depois assistência técnica e insumos. Próximo passo: piloto com 10 produtores reais no primeiro trimestre." |
| 2:55 a 3:00 | 12. Fechamento | "O José não precisa de mais uma planilha. Precisa saber, hoje, se o litro dá lucro. CowLOW: fale, veja o custo, cuide do pasto. Obrigado." |

Total de cerca de 440 palavras. Em ritmo calmo, cabe em 3 minutos. Se o ensaio passar do tempo, corte primeiro a frase do gráfico no slide 6 e a lista de parceiros no slide 11.

---

## Demonstração ao vivo (opcional, só se sobrar tempo ou se a banca pedir)

1. Entrar com `produtor.demo@cowlow.app` (senha `cowlow123`) no app publicado.
2. Tocar no microfone e falar "comprei 10 sacos de ração por 600 reais". Mostrar a confirmação e **cancelar** (para não mexer nos números do pitch).
3. Voltar para Início, tocar na seta para Novembro e mostrar o cartão vermelho de R$ 2,68.
4. Reserva: se a internet cair, o slide já tem as telas reais. Leve também o vídeo curto gravado antes (pedido do documento de implementação).

## Perguntas prováveis da banca (até 2 minutos)

**"E se a IA errar a triagem?"**
A IA nunca decide sozinha. Ela mostra indícios com nível de confiança, sempre diz que foto não substitui laboratório, nunca dá dose de adubo, calcário ou remédio, e manda para o técnico. As conversas ficam registradas para a equipe de agropecuária revisar.

**"O produtor sabe usar app?"**
Por isso é por voz, com botões grandes e uma coisa por tela. O app sempre mostra o que entendeu antes de salvar, e tudo também funciona por toque. Ele instala pelo navegador, sem loja e sem senha de conta de loja.

**"E sem internet no sítio?"**
Os registros ficam no celular e sobem sozinhos quando o sinal volta, sem duplicar. A triagem por foto e o assistente precisam de internet; o registro de gastos e leite, não.

**"Quanto custa manter?"**
No piloto (até 50 produtores), a infraestrutura é gratuita (Vercel Hobby e Supabase Free) e a IA custa cerca de 7 centavos de dólar por triagem e 3 por pergunta: uns 25 dólares por mês. Com mil produtores: Vercel Pro (US$ 20) + Supabase Pro (US$ 25) + IA (cerca de US$ 0,44 por produtor) = cerca de US$ 485 por mês. Consumo de IA é estimativa, ainda sem teste de carga.

**"Quem paga?"**
Hipótese a validar no piloto: o laticínio ou a cooperativa paga de R$ 5 a R$ 10 por produtor por mês, porque ganha fornecedores mais firmes e dados de custo da sua bacia. Depois, taxa por visita técnica fechada e comissão em insumos (fora do MVP). Para o produtor, de graça.

**"Os dados do José são reais?"**
O José e o sítio são fictícios: são os dados de demonstração do protótipo, com números plausíveis para um produtor de 170 L/dia. Os números do setor (slide 3) são de IBGE, Embrapa e Cepea, com fonte no apêndice. A redução de 20% da ração é uma simulação, não uma promessa.

**"E a LGPD?"**
Consentimento no cadastro para nome, telefone, localização e fotos. Fotos em armazenamento privado. Nada de CPF para a IA. O produtor apaga a conta e os dados pelo próprio app.

**"O que já está pronto?"**
Login e cadastro, registro por voz e texto, modo offline com sincronização, painel de custo por litro e alertas, triagem por foto, pedido e painel do técnico, assistente e painel do administrador. Pendente: revisão agronômica das perguntas e dos textos da IA, e o piloto com produtores reais.

**"Quais tecnologias de terceiros vocês usam?"** (itens 12.4 e 15.1.i do edital)
Next.js, React, Tailwind CSS, Supabase (Postgres, Auth, Storage), Dexie, Web Speech API do navegador, Claude API com o modelo Claude Opus 5.5 (Anthropic), Zod, ícones Lucide (licença ISC), fonte Nunito (SIL OFL) e Vitest. Está no último slide.

---

## Fontes dos números

- 1,17 milhão de produtores; 51% abaixo de 20 L/dia e 42% de 20 a 200 L/dia (93% até 200 L/dia): Embrapa Gado de Leite, com dados do Censo Agropecuário 2017. https://www.infoteca.cnptia.embrapa.br/infoteca/bitstream/doc/1135279/1/Quem-sera.pdf
- 35,7 bilhões de litros em 2024 (recorde, +1,4%): IBGE, Produção da Pecuária Municipal. https://www.canalrural.com.br/pecuaria/producao-de-leite-atinge-357-bilhoes-de-litros-nova-regiao-assume-lideranca-nacional/
- Alimentação = 61,7% do custo de produção (concentrado 39,7%): Lana, Martins e Vasconcelos, Embrapa, ICPLeite de jan/2020 a mar/2021. https://www.infoteca.cnptia.embrapa.br/infoteca/bitstream/doc/1134839/1/Custo-producao-leite.pdf
- Concentrado +11,06% em 12 meses (ICPLeite/Embrapa): Agrolink, 23/11/2026. https://www.agrolink.com.br/noticias/produtor-de-leite-enfrenta-pressao-sobre-rentabilidade_521382.html
- Leite ao produtor R$ 2,6227/L em outubro de 2026, queda real de 5,28% no mês (Cepea/Esalq-USP): Agrolink, 30/11/2026. https://www.agrolink.com.br/noticias/preco-do-leite-ao-produtor-cai-5-28--em-outubro_521693.html
- Preços de infraestrutura: https://supabase.com/pricing e https://vercel.com/docs/plans/hobby (consultados em 07/12/2026). Claude Opus 5.5: US$ 4 por milhão de tokens de entrada e US$ 20 de saída.

## Contas do exemplo (para conferir à mão)

- Novembro do José (dados de demonstração do app): gastos R$ 13.220; leite 4.937 L; custo do litro 13.220 ÷ 4.937 = R$ 2,68; receita 4.937 × 2,45 = R$ 12.096; resultado = −R$ 1.124.
- Ração no mês: R$ 8.800. Corte de 20% = R$ 1.760. Novo custo: (13.220 − 1.760) ÷ 4.937 = R$ 2,32. Lucro: 2,45 − 2,32 = R$ 0,13 por litro. Em 12 meses: 1.760 × 12 = R$ 21.120.
- IA por triagem: cerca de 8,4 mil tokens de entrada (4 fotos e o roteiro) × US$ 4/milhão + 1,5 mil de saída × US$ 20/milhão ≈ US$ 0,07. Por pergunta ao assistente ≈ US$ 0,03.

## Antes de subir no palco

- O preço de R$ 2,45 é o de referência do sítio de demonstração. Se perguntarem, a média Brasil de outubro foi R$ 2,62 (Cepea).
- Confirmar com a organização se a base de código feita antes do evento é aceita (item 12.4 do edital).
- Não usar fotos ou falas de produtores entrevistados no evento sem autorização (item 10.3.3).
- Ensaiar com cronômetro pelo menos 3 vezes; o limite é duro.
