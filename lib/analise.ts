/**
 * Regras da análise por foto (pasto, vaca, úbere, ferida, carrapato, cocho, silagem, fezes).
 * Tudo aqui é lógica pura, sem IA nem banco, para valer igual no app, no WhatsApp e no Telegram
 * e para ser testado (lib/analise.test.ts).
 * A IA aponta indícios; estas regras garantem as travas de segurança do documento:
 * confiança baixa ou sinal grave → sempre indica profissional; aviso fixo por tipo; sem dose.
 */
import { z } from "zod";
import {
  AVISO_GERAL, AVISO_LABORATORIO, AVISO_VETERINARIO, NOME_TIPO_FOTO, TIPOS_FOTO,
  type Gravidade, type Profissional, type ResultadoTriagem, type Situacao, type TipoFoto,
} from "./tipos";

/* ---------------------------------------------------------------- tipos */

export const TIPOS_ANIMAL: TipoFoto[] = ["vaca", "ubere", "ferimento", "parasitas", "fezes"];
export const eAnimal = (t: TipoFoto | undefined) => Boolean(t && TIPOS_ANIMAL.includes(t));

export function profissionalPadrao(t: TipoFoto | undefined): Profissional {
  if (eAnimal(t)) return "veterinario";
  return "agronomo";
}

export const NOME_PROFISSIONAL: Record<Profissional, string> = {
  veterinario: "veterinário",
  agronomo: "técnico",
  nenhum: "técnico",
};

/** "veterinário" ou "técnico": quem chamar para este resultado. */
export function quemChamar(r: Pick<ResultadoTriagem, "profissional" | "tipo">): string {
  return NOME_PROFISSIONAL[r.profissional && r.profissional !== "nenhum" ? r.profissional : profissionalPadrao(r.tipo)];
}

export function avisoDo(t: TipoFoto | undefined): string {
  if (!t || t === "pasto") return AVISO_LABORATORIO;
  if (eAnimal(t)) return AVISO_VETERINARIO;
  return AVISO_GERAL;
}

/** Dicas de como tirar a foto certa, por tipo (no app e no chat quando a foto não serve). */
export const DICAS_FOTO: Record<TipoFoto | "auto", string[]> = {
  auto: ["Chegue perto do que te preocupa", "Com luz do dia, sem contra-luz", "Se puder, uma foto de longe e uma de perto"],
  pasto: ["Uma de longe, mostrando o pasto inteiro", "Uma de perto do capim (folhas e touceira)", "Uma do chão: falhas, cupim, erosão"],
  vaca: ["Vaca inteira, de lado, parada", "Uma de trás, mostrando quadril e rabo", "Com luz do dia, sem sombra forte"],
  ubere: ["Úbere de trás, com os quatro tetos", "De perto do teto ou quarto que preocupa", "Os primeiros jatos numa caneca de fundo escuro"],
  ferimento: ["De perto da ferida ou do casco", "Uma mais de longe, para ver onde fica no corpo", "Se a vaca manca, mostre a pata no chão"],
  parasitas: ["De perto do couro: virilha, úbere, pescoço ou orelha", "Uma das costas, para ver mosca", "Com luz do dia"],
  cocho_agua: ["O cocho ou bebedouro inteiro", "De perto do sal ou da água", "Mostre a sujeira, a lama ou o que estiver errado"],
  alimento: ["A silagem ou ração de perto", "O painel do silo ou o saco aberto", "Partes com mancha, mofo ou cor diferente"],
  fezes: ["De cima, bem perto da bosta fresca", "Com luz do dia", "Se tiver sangue ou catarro, mostre de perto"],
  outro: ["Chegue perto do que te preocupa", "Com luz do dia", "Conte em uma frase o que está acontecendo"],
};

/* ---------------------------------------------------------------- nota do pasto pelas respostas */

/** Pontos perdidos por resposta (100 = pasto sem nenhum sinal de problema nas respostas). */
const PERDAS: Record<string, Record<string, number>> = {
  altura: { "Abaixo do tornozelo": 20, "Na canela": 8, "No joelho": 0, "Acima do joelho": 3 },
  cor: { "Verde escuro": 0, "Verde claro": 4, Amarelada: 12, "Roxa ou avermelhada": 12, "Seca/marrom": 15 },
  solo_exposto: { "Quase nada": 0, "Algumas falhas": 8, "Muitas falhas": 18 },
  invasoras: { Não: 0, "Um pouco": 4, Muito: 12 },
  cupins: { Não: 0, Poucos: 2, Muitos: 8 },
  erosao: { Não: 0, "Erosão/valeta": 12, "Fica encharcado": 8, "Os dois": 18 },
  descanso: { "Não descansa (gado direto)": 12, "Menos de 20 dias": 7, "20 a 40 dias": 0, "Mais de 40 dias": 2, "Não sei": 4 },
  adubacao: { "Nunca/não sei": 8, "Mais de 3 anos": 6, "1 a 3 anos": 2, "Menos de 1 ano": 0 },
  analise: { Nunca: 5, "Há mais de 2 anos": 3, "Nos últimos 2 anos": 0 },
  lotacao: { "Poucos para o tamanho": 0, Normal: 0, "Muitos para o tamanho": 10, "Não sei": 3 },
};

const MOTIVO: Record<string, string> = {
  altura: "capim baixo",
  cor: "folhas fora da cor",
  solo_exposto: "chão descoberto",
  invasoras: "mato no pasto",
  cupins: "cupinzeiros",
  erosao: "erosão ou encharcamento",
  descanso: "pouco descanso",
  adubacao: "sem adubo há tempo",
  analise: "sem análise de solo",
  lotacao: "muito gado",
};

export interface NotaPasto {
  nota: number;
  /** o que mais puxou a nota para baixo, do maior para o menor */
  motivos: { texto: string; pontos: number }[];
}

export function notaPasto(respostas: Record<string, string>): NotaPasto {
  const motivos: NotaPasto["motivos"] = [];
  for (const [k, tabela] of Object.entries(PERDAS)) {
    const p = tabela[respostas[k] ?? ""] ?? 0;
    if (p > 0) motivos.push({ texto: MOTIVO[k], pontos: p });
  }
  motivos.sort((a, b) => b.pontos - a.pontos);
  const perdido = motivos.reduce((s, m) => s + m.pontos, 0);
  return { nota: Math.max(0, 100 - perdido), motivos };
}

/** Nota final do pasto: 60% pelas respostas do produtor, 40% pelo que a IA viu nas fotos. */
export function notaFinalPasto(respostas: number, fotos: number | null | undefined): number {
  if (fotos === null || fotos === undefined || !Number.isFinite(fotos)) return Math.round(respostas);
  const f = Math.min(100, Math.max(0, fotos));
  return Math.round(respostas * 0.6 + f * 0.4);
}

export function situacaoPorNota(nota: number): Situacao {
  return nota >= 70 ? "bom" : nota >= 45 ? "atencao" : "problema";
}

/* ---------------------------------------------------------------- resposta da IA → resultado */

const Gravidades = z.enum(["leve", "moderada", "grave"]);

/** O que a IA devolve. Campos novos são opcionais: o modo demonstração e respostas antigas também passam. */
export const RespostaIA = z.object({
  tipo: z.enum(TIPOS_FOTO as [TipoFoto, ...TipoFoto[]]).optional(),
  fotos_adequadas: z.boolean(),
  problema_fotos: z.string().nullable(),
  situacao: z.enum(["bom", "atencao", "problema"]).optional(),
  resumo: z.string(),
  indicios: z.array(z.object({ titulo: z.string(), explicacao: z.string(), gravidade: Gravidades.optional().catch(undefined) })),
  nota: z.number().nullable().optional(),
  escore_valor: z.number().nullable().optional(),
  escore_maximo: z.number().nullable().optional(),
  escore_rotulo: z.string().nullable().optional(),
  confianca: z.enum(["baixa", "media", "alta"]),
  motivo_confianca: z.string(),
  recomenda_tecnico: z.boolean(),
  profissional: z.enum(["agronomo", "veterinario", "nenhum"]).optional(),
  urgencia: z.enum(["baixa", "media", "alta"]),
  proximos_passos: z.array(z.string()),
  sinais_alerta: z.array(z.string()).optional(),
  impacto: z.string().nullable().optional(),
});
export type RespostaIA = z.infer<typeof RespostaIA>;

const NIVEL = { baixa: 0, media: 1, alta: 2 } as const;

/**
 * Aplica as travas do app sobre a resposta da IA:
 * - tipo escolhido pelo produtor (ou a triagem de pasto) vale sobre o detectado;
 * - confiança baixa, sinal grave ou situação "problema" → recomenda profissional;
 * - sinal grave → urgência pelo menos média e situação "problema";
 * - pasto: nota final = respostas + fotos;
 * - aviso fixo por tipo.
 */
export function normalizar(r: RespostaIA, opts: { tipo?: TipoFoto; notaRespostas?: number | null } = {}): ResultadoTriagem {
  const tipo: TipoFoto = opts.tipo ?? r.tipo ?? "outro";
  const indicios = r.indicios.slice(0, 6).map((i) => ({ titulo: i.titulo.trim(), explicacao: i.explicacao.trim(), ...(i.gravidade ? { gravidade: i.gravidade as Gravidade } : {}) }));
  const temGrave = indicios.some((i) => i.gravidade === "grave");

  let nota: number | null = null;
  if (tipo === "pasto") {
    if (opts.notaRespostas !== undefined && opts.notaRespostas !== null) nota = notaFinalPasto(opts.notaRespostas, r.nota);
    else if (typeof r.nota === "number") nota = Math.round(Math.min(100, Math.max(0, r.nota)));
  }

  let situacao: Situacao = r.situacao ?? (nota !== null ? situacaoPorNota(nota) : temGrave ? "problema" : indicios.length ? "atencao" : "bom");
  if (temGrave || r.urgencia === "alta") situacao = "problema";
  // a nota do pasto não pode dizer "bom" se a IA viu problema, nem o contrário
  if (nota !== null && situacao === "bom" && situacaoPorNota(nota) !== "bom") situacao = "atencao";

  let urgencia = r.urgencia;
  if (temGrave && NIVEL[urgencia] < NIVEL.media) urgencia = "media";

  const recomenda = r.recomenda_tecnico || r.confianca === "baixa" || temGrave || situacao === "problema";
  let profissional: Profissional = r.profissional ?? profissionalPadrao(tipo);
  if (recomenda && profissional === "nenhum") profissional = profissionalPadrao(tipo);

  const escore =
    typeof r.escore_valor === "number" && typeof r.escore_maximo === "number" && r.escore_maximo > 0 && r.escore_valor >= 0 && r.escore_valor <= r.escore_maximo
      ? { valor: Math.round(r.escore_valor * 4) / 4, maximo: r.escore_maximo, rotulo: (r.escore_rotulo ?? "").trim() || "Escore" }
      : null;

  return {
    tipo,
    fotos_adequadas: r.fotos_adequadas,
    problema_fotos: r.fotos_adequadas ? null : r.problema_fotos || "A foto não deu para avaliar. Tire outra mais perto, com luz do dia.",
    situacao,
    resumo: r.resumo.trim(),
    indicios: r.fotos_adequadas ? indicios : [],
    nota,
    escore,
    confianca: r.confianca,
    motivo_confianca: r.motivo_confianca,
    recomenda_tecnico: recomenda,
    profissional,
    urgencia,
    proximos_passos: r.proximos_passos.filter(Boolean).slice(0, 5),
    sinais_alerta: (r.sinais_alerta ?? []).filter(Boolean).slice(0, 4),
    impacto: r.impacto?.trim() || undefined,
    aviso: avisoDo(tipo),
  };
}

/* ---------------------------------------------------------------- texto para WhatsApp e Telegram */

const ICONE_SITUACAO: Record<Situacao, string> = { bom: "🟢", atencao: "🟡", problema: "🔴" };
export const NOME_SITUACAO: Record<Situacao, string> = { bom: "Tudo certo", atencao: "Atenção", problema: "Problema" };
const NOME_GRAVIDADE: Record<Gravidade, string> = { leve: "leve", moderada: "moderado", grave: "grave" };
const NOME_CONFIANCA = { baixa: "baixa", media: "média", alta: "alta" };

export const numeroBR = (n: number) => String(n).replace(".", ",");

/** Resultado em texto de chat (*negrito* do WhatsApp; o Telegram converte para HTML). */
export function textoAnaliseChat(r: ResultadoTriagem): string {
  const tipo = r.tipo ? NOME_TIPO_FOTO[r.tipo] : "Foto";
  if (!r.fotos_adequadas) {
    const dicas = DICAS_FOTO[r.tipo ?? "auto"].map((d) => `- ${d}`).join("\n");
    return `📷 *Não deu para avaliar essa foto.*\n${r.problema_fotos ?? ""}\n\nMande outra assim:\n${dicas}`;
  }
  const sit = r.situacao ?? "atencao";
  const linhas: string[] = [`${ICONE_SITUACAO[sit]} *${NOME_SITUACAO[sit]}* · ${tipo}`, r.resumo];
  const medidas: string[] = [];
  if (typeof r.nota === "number") medidas.push(`Nota do pasto: *${r.nota}/100*`);
  if (r.escore) medidas.push(`${r.escore.rotulo}: *${numeroBR(r.escore.valor)} de ${r.escore.maximo}*`);
  if (medidas.length) linhas.push(medidas.join("\n"));
  if (r.indicios.length)
    linhas.push(
      "*O que eu vi:*\n" +
        r.indicios.map((i) => `• *${i.titulo}*${i.gravidade && i.gravidade !== "leve" ? ` (${NOME_GRAVIDADE[i.gravidade]})` : ""}: ${i.explicacao}`).join("\n"),
    );
  if (r.proximos_passos.length) linhas.push("*Faça agora:*\n" + r.proximos_passos.map((p, i) => `${i + 1}. ${p}`).join("\n"));
  if (r.sinais_alerta?.length)
    linhas.push(`*Chame o ${quemChamar(r)} na hora se:*\n` + r.sinais_alerta.map((s) => `- ${s}`).join("\n"));
  if (r.impacto) linhas.push(`💰 ${r.impacto}`);
  if (r.recomenda_tecnico)
    linhas.push(`🩺 *Chame um ${quemChamar(r)}${r.urgencia === "alta" ? " hoje" : ""}.* Procure um profissional de confiança da sua região.`);
  linhas.push(`Confiança ${NOME_CONFIANCA[r.confianca]}. ${r.aviso}`);
  return linhas.join("\n\n").slice(0, 3900);
}

/** Frase curta para o histórico. */
export function resumoCurto(r: ResultadoTriagem): string {
  const tipo = r.tipo ? NOME_TIPO_FOTO[r.tipo] : "Foto";
  return `Análise por foto (${tipo}): ${r.resumo}`.slice(0, 280);
}
