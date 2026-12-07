/**
 * Dados de demonstração (produtor fictício) para o pitch não depender de digitar ao vivo.
 * Uso:  node --env-file=.env.local scripts/seed-demo.mjs
 * Cria (ou recria) 3 contas — senha de todas: cowlow123
 *   produtor.demo@cowlow.app   técnico.demo → tecnico.demo@cowlow.app   admin.demo@cowlow.app
 */
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const chave = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !chave) {
  console.error("Defina NEXT_PUBLIC_SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY (.env.local).");
  process.exit(1);
}
const db = createClient(url, chave, { auth: { persistSession: false } });
const SENHA = "cowlow123";

async function conta(email, nome, telefone, papel) {
  const { data: lista } = await db.auth.admin.listUsers({ perPage: 1000 });
  const velho = lista.users.find((u) => u.email === email);
  if (velho) await db.auth.admin.deleteUser(velho.id); // recria do zero
  const { data, error } = await db.auth.admin.createUser({
    email, password: SENHA, email_confirm: true,
    user_metadata: { nome, telefone, consentimento: "true" },
  });
  if (error) throw error;
  const id = data.user.id;
  await db.from("usuarios").upsert({ id, nome, telefone, papel, consentimento_lgpd_em: new Date().toISOString() });
  return id;
}

const iso = (d) => d.toISOString().slice(0, 10);
const dia = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return d; };
const ok = (r) => { if (r.error) throw r.error; return r.data; };

const produtor = await conta("produtor.demo@cowlow.app", "José da Silva (demo)", "34999990001", "produtor");
const tecnico = await conta("tecnico.demo@cowlow.app", "Ana Técnica (demo)", "34999990002", "tecnico");
await conta("admin.demo@cowlow.app", "Equipe CowLOW (demo)", "34999990003", "admin");

const prop = ok(await db.from("propriedades").insert({
  produtor_id: produtor, nome: "Sítio Boa Vista (fictício)", municipio: "Uberlândia - MG", area_ha: 22,
  latitude: -18.9186, longitude: -48.2772, preco_leite_referencia: 2.45,
}).select().single());

ok(await db.from("lotes").insert([
  { propriedade_id: prop.id, nome: "Vacas em lactação", categoria: "Vacas em lactação", qtd_animais: 14 },
  { propriedade_id: prop.id, nome: "Vacas secas", categoria: "Vacas secas", qtd_animais: 4 },
  { propriedade_id: prop.id, nome: "Novilhas", categoria: "Novilhas", qtd_animais: 6 },
]));
const pastos = ok(await db.from("pastos").insert([
  { propriedade_id: prop.id, nome: "Pasto da baixada", area_ha: 8, tipo_capim: "Braquiária" },
  { propriedade_id: prop.id, nome: "Pasto do morro", area_ha: 6, tipo_capim: "Mombaça" },
]).select());

// 8 semanas de registros. Semanas 2 e 3 atrás: ração cara + leite menor → prejuízo (para o alerta aparecer).
const lancs = [];
const L = (o) => lancs.push({ propriedade_id: prop.id, origem: "texto", sync_id: randomUUID(), ...o });
for (let n = 55; n >= 0; n--) {
  const d = dia(n);
  const semanaRuim = n >= 14 && n < 28;
  L({ tipo: "leite", litros: Math.round((semanaRuim ? 150 : 178) + (Math.random() * 16 - 8)), data: iso(d) });
  const dow = d.getDay();
  if (dow === 1) L({ tipo: "gasto", categoria: "racao", valor: semanaRuim ? 2150 : 1500, quantidade: semanaRuim ? 25 : 20, unidade: "saco", data: iso(d), origem: "voz", texto_original: `comprei ${semanaRuim ? 25 : 20} sacos de ração` });
  if (dow === 3) L({ tipo: "gasto", categoria: "volumoso", valor: 520, data: iso(d), texto_original: "silagem" });
  if (dow === 5) L({ tipo: "gasto", categoria: "mao_de_obra", valor: 350, data: iso(d), origem: "voz", texto_original: "paguei a diarista" });
  if (n % 14 === 0) L({ tipo: "gasto", categoria: "sal_mineral", valor: 290, quantidade: 2, unidade: "saco", data: iso(d) });
  if (n % 21 === 5) L({ tipo: "gasto", categoria: "saude", valor: 180, data: iso(d), texto_original: "vacina e vermífugo" });
  if (n % 15 === 0) L({ tipo: "venda", litros: 2600, valor: 2600 * 2.45, data: iso(d), texto_original: "laticínio pagou" });
}
ok(await db.from("lancamentos").insert(lancs));

const triagem = ok(await db.from("triagens").insert({
  pasto_id: pastos[0].id, foto_urls: [],
  respostas: { altura: "Abaixo do tornozelo", cor: "Amarelada", solo_exposto: "Muitas falhas", cupins: "Poucos", descanso: "Não descansa (gado direto)", adubacao: "Nunca/não sei", analise: "Nunca" },
  resultado: {
    fotos_adequadas: true, problema_fotos: null,
    resumo: "O pasto parece rapado e com falhas; as folhas amareladas podem indicar falta de adubo, mas também seca. Vale chamar o técnico e fazer análise de solo.",
    indicios: [
      { titulo: "Capim muito baixo (superpastejo)", explicacao: "O gado come mais rápido do que o capim cresce. Com pouco capim, a vaca precisa de mais ração." },
      { titulo: "Falhas com chão descoberto", explicacao: "Onde não há capim entra mato e a chuva leva a terra. Isso reduz a comida do pasto." },
      { titulo: "Folhas amareladas", explicacao: "Pode ser falta de nitrogênio, mas também seca. Só a análise de solo confirma." },
    ],
    confianca: "media", motivo_confianca: "Exemplo de demonstração (sem fotos reais).",
    recomenda_tecnico: true, urgencia: "media",
    proximos_passos: ["Fazer análise de solo deste pasto", "Deixar o pasto descansar antes de voltar o gado", "Pedir visita do técnico"],
    aviso: "A foto não substitui a análise de solo em laboratório nem a visita de um técnico.",
  },
  data: dia(3).toISOString(),
}).select().single());

ok(await db.from("visitas").insert({
  propriedade_id: prop.id, pasto_id: pastos[0].id, triagem_id: triagem.id, status: "solicitada",
  motivo: "Resultado da triagem por foto — pasto rapado e amarelado", melhor_dia: "Manhã",
}));

console.log(`Pronto! ${lancs.length} registros criados.`);
console.log("Contas (senha cowlow123): produtor.demo@cowlow.app · tecnico.demo@cowlow.app · admin.demo@cowlow.app");
console.log("Técnico demo:", tecnico);
