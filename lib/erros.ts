/**
 * Traduz erros do Supabase, do navegador e da rede para mensagens curtas em português,
 * com o que o usuário pode fazer. Mensagens que já estão em português passam direto.
 */
type ErroLike = { message?: string; code?: string; status?: number; statusCode?: string | number; name?: string } | null | undefined;

const REGRAS: [RegExp, string][] = [
  // rede
  [/failed to fetch|networkerror|load failed|fetch failed|network request failed|ERR_INTERNET|ERR_NETWORK/i,
    "Sem conexão com o servidor. Confira a internet e tente de novo."],
  [/timeout|timed out|aborted/i, "O servidor demorou para responder. Tente de novo."],
  // sessão
  [/jwt expired|invalid jwt|jwt.*(malformed|invalid)|PGRST30[123]|refresh token|session.*(missing|expired|not found)|Auth session missing/i,
    "Sua sessão expirou. Saia da conta e entre de novo."],
  // login e cadastro
  [/invalid login credentials/i, "E-mail ou senha não conferem."],
  [/email not confirmed/i, "Confirme seu e-mail pelo link que enviamos antes de entrar."],
  [/user already registered|already been registered/i, "Esse e-mail já tem conta. Use a opção Entrar."],
  [/password should be at least|weak.?password/i, "A senha precisa ter pelo menos 6 caracteres."],
  [/unable to validate email|invalid format|email address .* is invalid/i, "Esse e-mail não parece válido. Confira se digitou certo."],
  [/rate limit|too many requests|over_email_send_rate_limit|429/i, "Muitas tentativas seguidas. Espere alguns minutos e tente de novo."],
  [/signups? not allowed|signups? (are )?disabled/i, "O cadastro de novas contas está desligado no Supabase (Authentication → Sign In / Providers)."],
  // permissões (RLS)
  [/row-level security|42501|permission denied|not authorized|unauthorized/i,
    "Você não tem permissão para fazer isso. Se o seu papel mudou há pouco, saia e entre de novo."],
  // dados
  [/duplicate key|23505|already exists/i, "Esse registro já existe."],
  [/foreign key|23503/i, "Esse item está ligado a outros registros e não pode ser alterado assim."],
  [/check constraint|23514/i, "Algum valor está fora do permitido. Confira os números e as opções."],
  [/invalid input syntax|22P02|22007|22008/i, "Algum campo está num formato inválido (número ou data). Confira e tente de novo."],
  [/value too long|22001/i, "Um dos textos ficou longo demais. Encurte e tente de novo."],
  [/null value in column|23502/i, "Falta preencher um campo obrigatório."],
  // banco não preparado
  [/relation .* does not exist|42P01|PGRST205|could not find the table|schema cache/i,
    "O banco ainda não está preparado. Rode o arquivo supabase/schema.sql no SQL Editor do Supabase."],
  // armazenamento de fotos e laudos
  [/bucket not found/i, "O armazenamento de arquivos não está configurado. Rode o supabase/schema.sql no Supabase."],
  [/payload too large|maximum allowed size|entity too large|413/i, "O arquivo é grande demais. Envie uma foto ou um PDF menor."],
  [/mime type|invalid_mime_type|not supported/i, "Tipo de arquivo não aceito. Envie uma foto (JPG/PNG) ou um PDF."],
  // câmera, microfone e localização
  [/NotAllowedError|permission dismissed|user denied/i, "A permissão foi negada. Libere no cadeado ao lado do endereço do site e tente de novo."],
  [/NotFoundError|Requested device not found/i, "Não encontrei a câmera ou o microfone deste aparelho."],
  [/QuotaExceededError|quota/i, "O armazenamento do celular está cheio. Libere espaço e tente de novo."],
];

export function traduzirErro(e: unknown, padrao = "Não deu certo agora. Tente de novo em instantes."): string {
  const err = e as ErroLike;
  const texto = typeof e === "string" ? e : [err?.name, err?.code, err?.message, err?.status, err?.statusCode].filter(Boolean).join(" ");
  if (!texto) return padrao;
  for (const [re, msg] of REGRAS) if (re.test(texto)) return msg;
  const msg = typeof e === "string" ? e : err?.message;
  // já está em português (mensagens do próprio app)? mantém
  if (msg && /[ãõçáéíóúâêô]|\b(de|do|da|para|com|sem|uma|um|tente|envie|erro|fotos?)\b/i.test(msg)) return msg;
  return msg ? `${padrao} (detalhe: ${msg})` : padrao;
}
