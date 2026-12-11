# LacZap no Telegram: passo a passo

O bot do Telegram usa o mesmo núcleo do bot do WhatsApp (`lib/whatsapp/bot.ts`): conectar com o código de 6 números, áudio transcrito pelo Gemini ("Ouvi: ..."), botões **Sim, salvar / Não**, "sim" falado, correção ("não, foram 180 litros"), valor que faltou, CUSTO, MENU, SAIR, fotos e dúvidas pelo assistente. O WhatsApp continua funcionando como antes.

## 1. Criar o bot (2 min)
1. No Telegram, abra **@BotFather** e mande `/newbot`.
2. Nome: `LacZap`. Usuário: algo terminado em `bot`, ex.: `CowLowAppBot` (o usuário não muda depois; o nome que aparece muda com `/setname`).
3. Guarde o **token** (`123456789:AA...`).
4. Opcional: `/setcommands`, escolha o bot e cole:
   ```
   custo - Custo do litro neste mês
   menu - O que o bot faz
   sair - Desligar o Telegram da conta
   ```
   E `/setuserpic` para pôr o logo.

## 2. Variáveis na Vercel (Settings → Environment Variables, Production)
| Nome | Valor |
|---|---|
| `TELEGRAM_BOT_TOKEN` | o token do BotFather |
| `TELEGRAM_WEBHOOK_SECRET` | uma palavra inventada, só letras, números, `_` e `-` (ex.: `cowlow_tg_2026_x7k`) |
| `NEXT_PUBLIC_TELEGRAM_BOT` | o usuário do bot, sem @ (ex.: ` `). Sem ela, o cartão "Conectar Telegram" não aparece |

`GEMINI_API_KEY` e as do Supabase já existem. Para esconder o cartão do WhatsApp no Demoday, apague `NEXT_PUBLIC_WHATSAPP_BOT`.
Depois do push, confira que a Vercel fez um deploy novo (variáveis `NEXT_PUBLIC_` só entram num deploy novo; se mudou variável sem push, use **Redeploy**).

## 3. SQL no Supabase (SQL Editor → New query)
Rode `supabase/telegram.sql` (depois do `whatsapp.sql`). Pode rodar de novo sem problema.

## 4. Ligar o webhook (uma vez, depois do deploy)
Abra no navegador, trocando TOKEN e SEGREDO:
```
https://api.telegram.org/botTOKEN/setWebhook?url=https://cow-low.vercel.app/api/telegram&secret_token=SEGREDO&allowed_updates=["message","callback_query"]&drop_pending_updates=true
```
Deve aparecer `"ok":true`. Para conferir: `https://api.telegram.org/botTOKEN/getWebhookInfo` (`last_error_message` mostra o que falhou).
`https://cow-low.vercel.app/api/telegram` no navegador mostra `LacZap Telegram: ok` quando as variáveis estão certas.

## 5. Testar
1. No app: Propriedade e conta → **Conectar Telegram** → **Abrir o Telegram com o código** → **Iniciar**. O código vai sozinho; se não for, mande os 6 números.
2. Mande `tirei 170 litros` → toque **Sim, salvar** → aparece no app.
3. Mande um áudio: "comprei 10 sacos de ração por 600 reais".
4. `/custo` e uma pergunta ("quando adubar o pasto?").

Nos logs da Vercel, as linhas do bot começam com `[telegram]`.
