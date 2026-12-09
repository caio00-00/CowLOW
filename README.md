# CowLOW — MVP

App web instalável (PWA) que ajuda o pequeno produtor de leite a **baixar o custo do litro**: registra gastos e produção **por voz** (também sem internet), mostra **custo por litro, lucro e alertas**, faz **triagem do pasto por foto**, permite **pedir um técnico** e tem um **assistente** com limites claros.

Feito a partir do documento de implementação do CowLOW (Vackathon, 9 a 12/12).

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

1. **Supabase**: crie um projeto em supabase.com. No **SQL Editor**, cole e rode `supabase/schema.sql` inteiro (cria as 8 tabelas, as regras de acesso, os gatilhos e os buckets privados `fotos` e `laudos`).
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

### Contas de demonstração (`npm run seed`, senha `cowlow123`)
- `produtor.demo@cowlow.app`: Sítio Boa Vista (fictício), 8 semanas de registros, 2 semanas com prejuízo (o alerta aparece), uma triagem e um pedido de técnico aberto
- `tecnico.demo@cowlow.app`: painel do técnico
- `admin.demo@cowlow.app`: painel do administrador (atribuir técnico, conversas, uso)

Para tornar sua própria conta admin: `update public.usuarios set papel='admin' where id = (select id from auth.users where email='SEU_EMAIL');`

## O que tem em cada tela

**Produtor** (menu inferior com 4 abas e o microfone sempre no meio)
- **Início**: custo por litro do mês, lucro por litro, preço recebido, custo de ração+volumoso por litro, alerta de semana com prejuízo, gastos por categoria, tabela semanal.
- **Registrar**: fala ou digita ("comprei 10 sacos de ração por 600 reais"), o app mostra o que entendeu (tipo, categoria, valor, litros, data, lote) para **confirmar ou corrigir** antes de salvar. Funciona em modo avião; a barra no topo mostra quantos registros aguardam envio.
- **Pasto**: lista de pastos → triagem com 2 a 4 fotos + 10 perguntas guiadas → resultado com indícios, **nível de confiança**, próximos passos e a frase fixa de que a foto não substitui o laboratório. Se as fotos não servem, pede novas (a "decisão" do fluxograma).
- **Técnico**: pedir visita (pasto, motivo, melhor dia), acompanhar status (solicitada → agendada → realizada / cancelada), ver data, técnico, observações e laudo.
- **Assistente**: chat por voz ou texto com atalhos; responde usando os números do próprio produtor e a última triagem; recusa fora do tema; nunca dá dose; mostra o botão "Pedir técnico" quando a dúvida é séria. Tudo fica gravado em `conversas`.
- ⚙️ **Propriedade e conta**: cadastro em menos de 3 minutos (propriedade + primeiro lote + primeiro pasto numa tela só, com GPS), lotes, dados pessoais, sair e **apagar conta e dados** (LGPD).

**Técnico** (`/tecnico`): pedidos atribuídos, fotos, respostas e resultado da triagem, custo por litro do produtor, mapa, WhatsApp; aceitar/agendar, concluir com observações e laudo (PDF/foto).

**Administrador** (`/admin`): pedidos novos → escolher técnico e data; avisar técnico e produtor no WhatsApp; ler conversas do assistente (marcadas quando fora do tema ou com indicação de técnico); mudar papéis; números de uso.

## Testes

```bash
npm test
```
- `lib/interpretar.test.ts`: o critério de aceite da voz ("comprei 10 sacos de ração por 600 reais" → gasto, ração, R$ 600, 10 sacos), números por extenso, leite, venda, categorias.
- `lib/calculos.test.ts`: custo por litro, custo de alimentação por litro, lucro e alerta semanal **conferidos à mão** (conta no comentário do teste).

As regras de acesso (RLS) foram testadas num Postgres local simulando o Supabase: produtor não vê dados de outro, técnico só vê a propriedade das visitas dele, produtor só pode cancelar a visita, ninguém muda o próprio papel, upsert pelo `sync_id` não duplica e apagar a conta apaga tudo.

## Critério de pronto: roteiro de teste no celular

1. Abrir o link do Vercel no Chrome do Android → menu ⋮ → **Instalar app**.
2. Criar conta e cadastrar a propriedade.
3. Ligar o **modo avião**. Registrar o dia inteiro (gastos e leite), digitando ou por voz*. A barra preta mostra "N registros aguardando envio".
4. Desligar o modo avião → os registros sobem sozinhos (ou toque em "Enviar agora"). Conferir no Supabase que não duplicou.
5. Fazer uma triagem por foto → pedir técnico → no `/admin`, atribuir o técnico → no `/tecnico`, aceitar e concluir com laudo → produtor vê "Realizada" e abre o laudo.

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
| Google Gemini API (`gemini-2.5-flash`, opcional) | alternativa gratuita para testes do assistente e da triagem | termos Google AI Studio |
| Web Speech API (Google, no Chrome) | voz para texto | recurso do navegador |
| Vitest | testes | MIT |
| WhatsApp (links wa.me) | avisos | termos Meta |
| Ícone do app | desenhado para o projeto | próprio |

## Pontos para revisar antes do piloto

- **Conteúdo agronômico**: `lib/perguntas.ts` (perguntas guiadas) e `lib/prompts/*.ts` (regras da IA) precisam da revisão do integrante de Agropecuária.
- **Edital, item 12.4**: o documento lembra que a proposta deve ser desenvolvida durante o evento. Confirme com a organização se esta base técnica prévia é aceita antes de usá-la no Vackathon.
- **Custos da IA**: cada triagem envia de 2 a 4 fotos reduzidas (máx. 1280 px). Para baixar custo, dá para trocar o modelo com `CLAUDE_MODEL` no `.env`.
- O app guarda no celular até 180 dias de registros para funcionar offline.

## Estrutura

```
app/
  entrar/                 login e cadastro com consentimento LGPD
  produtor/               Início, registrar, pastos/[id] (triagem), tecnico, assistente, propriedade
  tecnico/                painel do técnico
  admin/                  painel do administrador
  api/triagem|assistente|conta   rotas de servidor (IA e apagar conta)
components/               sessão (auth + offline), UI, resultado da triagem, status da visita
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
