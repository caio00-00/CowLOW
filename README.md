# LacZap — MVP

App web instalável (PWA) que ajuda o pequeno produtor de leite a **baixar o custo do litro**: registra gastos e produção **por voz** (também sem internet), mostra **custo por litro, lucro e alertas**, faz **triagem do pasto e análise por foto** (avisa em texto quando é hora de chamar um veterinário ou técnico) e tem um **assistente** com limites claros. O foco é a **gestão**: o app não marca visitas.

> Nome antigo: CowLOW. O bot do Telegram (@CowLowAppBot) e o endereço https://cow-low.vercel.app continuam com o nome antigo porque dependem de contas externas.

Feito a partir do documento de implementação do LacZap (Vackathon, 9 a 12/12).

## Stack

| Camada | Escolha |
|---|---|
| Front-end | Next.js 16 (App Router) + React 19 + Tailwind CSS 4, PWA (manifest + service worker próprio) |
| Offline | IndexedDB com Dexie: fila de lançamentos + cópia local dos dados; envio por `upsert` em `sync_id` (nunca duplica) |
| Voz | Web Speech API do navegador (pt-BR) + interpretador próprio de frases (`lib/interpretar.ts`), com digitação como alternativa |
| Back-end | Supabase (Postgres, Auth, Storage privado, Row Level Security) |
| IA | Claude API (modelo `claude-opus-5-5`) chamada **só no servidor** (rotas `/api/triagem` e `/api/assistente`), com prompts fechados e saída JSON validada |
| Notificações | Links de WhatsApp pré-preenchidos |

## Como rodar (≈15 minutos)

1. **Supabase**: crie um projeto em supabase.com. No **SQL Editor**, cole e rode `supabase/schema.sql` inteiro (cria as 8 tabelas, as regras de acesso, os gatilhos e os buckets privados `fotos` e `laudos`). As tabelas `visitas` e o bucket `laudos` ficaram do fluxo antigo do técnico: o app não usa mais, mas não precisam ser apagados.
2. Em **Authentication → Sign In / Providers → Email**, para o hackathon, desligue *Confirm email* (assim o produtor entra logo após criar a conta).
3. **Chave da Claude API**: crie em console.anthropic.com.
4. Copie `.env.example` para `.env.local` e preencha as chaves.
5. Instale e rode:
   ```bash
   npm install
   npm run seed     # opcional: cria o produtor fictício com 8 semanas de dados
   npm run dev      # http://localhost:3000
   ```
6. **Vercel**: importe o repositório, cadastre as mesmas variáveis de ambiente (as sem `NEXT_PUBLIC_` ficam só no servidor) e publique. O PWA e o microfone só funcionam em **HTTPS** (Vercel já é) ou `localhost`.

### Contas de demonstração (`npm run seed`, senha `cowlow123`, do nome antigo)
- `produtor.demo@cowlow.app`: Sítio Boa Vista (fictício), 8 semanas de registros, 2 semanas com prejuízo (o alerta aparece) e uma triagem
- `admin.demo@cowlow.app`: painel do administrador (conversas, usuários, uso)

Para tornar sua própria conta admin: `update public.usuarios set papel='admin' where id = (select id from auth.users where email='SEU_EMAIL');`

## O que tem em cada tela

**Produtor** (menu inferior com 4 abas, Início, Pasto, Conta e Assistente, e o microfone sempre no meio)
- **Início**: custo por litro do mês, lucro por litro, preço recebido, custo de ração+volumoso por litro, alerta de semana com prejuízo, gastos por categoria, tabela semanal.
- **Registrar**: fala ou digita ("comprei 10 sacos de ração por 600 reais"), o app mostra o que entendeu (tipo, categoria, valor, litros, data, lote) para **confirmar ou corrigir** antes de salvar. Funciona em modo avião; a barra no topo mostra quantos registros aguardam envio.
- **Pasto**: lista de pastos → triagem com 2 a 4 fotos (de longe, de perto, do chão) + 10 perguntas guiadas → **nota do pasto de 0 a 100** (60% respostas + 40% fotos, com evolução desde a última), semáforo (tudo certo / atenção / problema), indícios com gravidade, **"Faça agora"**, aviso em texto de quando chamar um técnico, **nível de confiança** e a frase fixa de que a foto não substitui o laboratório. Se as fotos não servem, pede novas (a "decisão" do fluxograma).
- **Foto** (`/produtor/foto`) — **desligada por enquanto**: sem aba, sem botão, e o bot responde que não analisa fotos. Para ligar de novo, `NEXT_PUBLIC_ANALISE_FOTO=1` na Vercel e novo deploy (`lib/recursos.ts`). Quando ligada: 1 a 3 fotos de **vaca** (escore de condição corporal 1 a 5), **úbere e tetos** (sinais de mastite), **ferida ou casco** (bicheira, manqueira), **carrapato e mosca**, **cocho, sal e água**, **silagem e ração** (mofo), **fezes** ou pasto. O produtor escolhe o tipo ou deixa a IA descobrir, pode escrever o que está acontecendo, e recebe o mesmo resultado acionável, com um aviso em texto de qual profissional procurar (veterinário ou técnico). Nunca dá remédio nem dose. Histórico em `analises_foto` (rode `supabase/analise-foto.sql`); fotos mandadas pelo WhatsApp e Telegram aparecem aqui também. Regras em `lib/analise.ts`, prompts em `lib/prompts/triagem.ts`.
- **Assistente**: chat por voz ou texto com atalhos; responde usando os números do próprio produtor e a última triagem; recusa fora do tema; nunca dá dose; avisa em texto para chamar um técnico ou veterinário quando a dúvida é séria. Tudo fica gravado em `conversas`.
- ⚙️ **Propriedade e conta**: cadastro em menos de 3 minutos (propriedade + primeiro lote + primeiro pasto numa tela só, com GPS), lotes, dados pessoais, sair e **apagar conta e dados** (LGPD).

**Administrador** (`/admin`): ler conversas do assistente (marcadas quando fora do tema ou com indicação de técnico/veterinário); mudar papéis (produtor ou admin); números de uso.

## Testes

```bash
npm test
```
- `lib/interpretar.test.ts`: o critério de aceite da voz ("comprei 10 sacos de ração por 600 reais" → gasto, ração, R$ 600, 10 sacos), números por extenso, leite, venda, categorias.
- `lib/calculos.test.ts`: custo por litro, custo de alimentação por litro, lucro e alerta semanal **conferidos à mão** (conta no comentário do teste).
- `lib/whatsapp/whatsapp.test.ts`: assinatura da Meta, leitura do payload (texto, áudio, botão, só BSUID), intenções (código, comandos, custo falado, sim/não, correção, valor solto) e textos.
- `lib/whatsapp/bot.test.ts`: conversa completa com banco em memória (conectar por código, áudio → "Ouvi" → correção → sim → salvo, gasto sem valor, mensagem repetida, "técnico" não abre pedido, assistente, SAIR).

As regras de acesso (RLS) foram testadas num Postgres local simulando o Supabase: produtor não vê dados de outro, ninguém muda o próprio papel, upsert pelo `sync_id` não duplica e apagar a conta apaga tudo.

## Critério de pronto: roteiro de teste no celular

1. Abrir o link do Vercel no Chrome do Android → menu ⋮ → **Instalar app**.
2. Criar conta e cadastrar a propriedade.
3. Ligar o **modo avião**. Registrar o dia inteiro (gastos e leite), digitando ou por voz*. A barra preta mostra "N registros aguardando envio".
4. Desligar o modo avião → os registros sobem sozinhos (ou toque em "Enviar agora"). Conferir no Supabase que não duplicou.
5. Fazer uma triagem do pasto e uma análise por foto (ex.: úbere) → conferir o semáforo, o "Faça agora" e o aviso de chamar o veterinário.

\* No Chrome do Android o reconhecimento de voz normalmente usa a internet do Google. **Sem sinal, a voz pode não funcionar**; o app avisa e a digitação continua funcionando offline. Testar no aparelho do produtor antes do pitch, como o documento recomenda.

## Bibliotecas, APIs e modelos de terceiros (itens 12.4 e 15.1.i do edital)

| Item | Uso | Licença/termos |
|---|---|---|
| Next.js, React | framework do app | MIT |
| Tailwind CSS | estilos | MIT |
| Supabase (supabase-js, Postgres, Auth, Storage) | banco, login, fotos | Apache-2.0 / MIT + termos Supabase |
| Dexie | IndexedDB offline | Apache-2.0 |
| Zod | validação | MIT |
| Anthropic SDK + Claude API (`claude-opus-5-5`) | triagem por foto e assistente | MIT (SDK) + termos comerciais Anthropic |
| Google Gemini API (`gemini-2.5-flash`) | transcrição dos áudios do WhatsApp; alternativa gratuita para o assistente e a triagem | termos Google AI Studio |
| WhatsApp Cloud API (Meta, Graph API) | bot de WhatsApp: receber texto e áudio, responder com botões | termos WhatsApp Business / Meta |
| Web Speech API (Google, no Chrome) | voz para texto | recurso do navegador |
| Vitest | testes | MIT |
| WhatsApp (links wa.me) | abrir conversa com a equipe e com o bot | termos Meta |
| Ícone do app | desenhado para o projeto | próprio |

## Bot de WhatsApp (voz e toque)

O produtor registra leite, gastos e vendas mandando **áudio ou texto** para o número do LacZap. O bot repete o que ouviu, mostra os botões **Sim, salvar** e **Não** e só grava depois do "sim" (tocado ou falado). Tudo cai nos mesmos dados do app.

| O produtor manda | O bot faz |
|---|---|
| Código de 6 números (gerado no app em Propriedade e conta → Conectar WhatsApp, vale 15 min) | Conecta o número à conta |
| Áudio "Tirei 172 litros hoje" | Transcreve (Gemini), responde `Ouvi: "..."` + o que entendeu + botões |
| "sim" / "não" (botão, texto ou áudio) | Salva ou descarta o registro pendente |
| "não, foram 180 litros" | Corrige o registro pendente e pergunta de novo |
| "comprei 10 sacos de ração" (sem valor) | Pergunta o valor; "600 reais" completa |
| CUSTO ou "quanto tá custando meu litro?" | Custo do litro do mês, preço, lucro/prejuízo, maior gasto, semanas com prejuízo |
| Qualquer dúvida | Mesmo assistente do app, mesma conversa (aparece no app com o selo "pelo WhatsApp"); 30 perguntas por dia |
| Foto (com ou sem texto junto) | A IA descobre o que é (vaca, úbere, ferida, carrapato, cocho, silagem, fezes, pasto) e responde com semáforo, o que viu, "Faça agora" e, se precisa, o aviso em texto para chamar um veterinário ou técnico. Fica no histórico do app |
| MENU / SAIR | Mostra os comandos / desconecta o número |

Arquivos: `app/api/whatsapp/route.ts` (webhook), `app/api/whatsapp/vincular/route.ts` (código), `lib/whatsapp/meta.ts` (assinatura, leitura, envio, áudio), `lib/whatsapp/intencao.ts` (regras e textos), `lib/whatsapp/bot.ts` (lógica), `lib/assistente.ts` (assistente compartilhado), `components/ConectarWhatsApp.tsx`, `supabase/whatsapp.sql`.

### Como ligar (passo a passo)

1. **Supabase → SQL Editor:** rode `supabase/whatsapp.sql` (depois do `schema.sql`) e `supabase/analise-foto.sql` (histórico das análises por foto).
2. **Gemini:** crie a chave grátis em aistudio.google.com.
3. **Meta:** em developers.facebook.com crie um app do tipo **Business**, adicione o produto **WhatsApp**, use o número de teste e cadastre até 5 celulares que vão conversar com o bot (WhatsApp → API Setup → "To").
4. **Vercel → Settings → Environment Variables** (depois, **Redeploy**):

| Variável | Onde pegar |
|---|---|
| `WHATSAPP_TOKEN` | Meta → WhatsApp → API Setup (o temporário vence em 24 h; para durar, crie um usuário do sistema no Business Manager) |
| `WHATSAPP_PHONE_NUMBER_ID` | Meta → API Setup → Phone number ID |
| `WHATSAPP_APP_SECRET` | Meta → App settings → Basic → App secret |
| `WHATSAPP_VERIFY_TOKEN` | uma senha que vocês inventam (a mesma vai na Meta) |
| `NEXT_PUBLIC_WHATSAPP_BOT` | número de teste, só dígitos com 55 (sem ele o cartão Conectar WhatsApp não aparece) |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Project Settings → API Keys (secret) |
| `GEMINI_API_KEY` | aistudio.google.com |
| `IA_PROVEDOR` (opcional) | `claude` para o assistente e a triagem usarem a Claude; vazio = Gemini quando há chave |
| `WHATSAPP_GRAPH_VERSION` (opcional) | padrão `v25.0` |

5. **Meta → WhatsApp → Configuration → Webhook:** URL `https://SEU-APP.vercel.app/api/whatsapp`, o mesmo verify token, **Verify and save**, depois **Manage** e assine o campo **messages**.
6. **Teste:** no app, Propriedade e conta → Conectar WhatsApp → mande o código. Depois: "oi", áudio "tirei 172 litros hoje", "sim", "quanto tá custando meu litro?". Confira no app o registro com a marca WhatsApp e, no Assistente, as perguntas com o selo.

Se algo não responder: Vercel → projeto → **Logs**, filtre por `/api/whatsapp`. Mensagens sem assinatura válida são recusadas (401); sem `WHATSAPP_APP_SECRET` o webhook responde 500.

## Pontos para revisar antes do piloto

- **Conteúdo agronômico**: `lib/perguntas.ts` (perguntas guiadas) e `lib/prompts/*.ts` (regras da IA) precisam da revisão do integrante de Agropecuária.
- **Edital, item 12.4**: o documento lembra que a proposta deve ser desenvolvida durante o evento. Confirme com a organização se esta base técnica prévia é aceita antes de usá-la no Vackathon.
- **Custos da IA**: cada triagem envia de 2 a 4 fotos reduzidas (máx. 1280 px). Para baixar custo, dá para trocar o modelo com `CLAUDE_MODEL` no `.env`.
- O app guarda no celular até 180 dias de registros para funcionar offline.

## Estrutura

```
app/
  entrar/                 login e cadastro com consentimento LGPD
  produtor/               Início, registrar, pastos/[id] (triagem), foto, assistente, propriedade
  admin/                  painel do administrador
  api/triagem|assistente|conta   rotas de servidor (IA e apagar conta)
components/               sessão (auth + offline), UI, resultado da triagem, bots
lib/
  interpretar.ts          frase → lançamento
  calculos.ts             custo/L, lucro, alertas
  local.ts, sync.ts       IndexedDB e sincronização
  prompts/                prompts fechados da IA
  perguntas.ts            perguntas guiadas e atalhos do assistente
public/sw.js              service worker (offline)
supabase/schema.sql       tabelas, RLS, storage
scripts/seed-demo.mjs     dados de demonstração
```
