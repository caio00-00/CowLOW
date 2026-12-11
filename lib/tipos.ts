export type Papel = "produtor" | "tecnico" | "admin";
export type TipoLancamento = "gasto" | "leite" | "venda";
export type Categoria =
  | "racao"
  | "volumoso"
  | "sal_mineral"
  | "saude"
  | "mao_de_obra"
  | "outros";

export const NOME_CATEGORIA: Record<Categoria, string> = {
  racao: "Ração",
  volumoso: "Volumoso (silagem, capim, feno)",
  sal_mineral: "Sal mineral",
  saude: "Saúde (vacina, remédio, veterinário)",
  mao_de_obra: "Mão de obra",
  outros: "Outros",
};

export const NOME_TIPO: Record<TipoLancamento, string> = {
  gasto: "Gasto",
  leite: "Leite tirado",
  venda: "Venda de leite",
};

export interface Usuario {
  id: string;
  nome: string;
  telefone: string | null;
  papel: Papel;
  consentimento_lgpd_em: string | null;
}

export interface Propriedade {
  id: string;
  produtor_id: string;
  nome: string;
  municipio: string | null;
  area_ha: number | null;
  latitude: number | null;
  longitude: number | null;
  preco_leite_referencia: number | null;
}

export interface Lote {
  id: string;
  propriedade_id: string;
  nome: string;
  qtd_animais: number;
  categoria: string | null;
}

export interface Pasto {
  id: string;
  propriedade_id: string;
  nome: string;
  area_ha: number | null;
  tipo_capim: string | null;
}

export interface Lancamento {
  id?: string;
  propriedade_id: string;
  lote_id?: string | null;
  tipo: TipoLancamento;
  categoria?: Categoria | null;
  valor?: number | null;
  litros?: number | null;
  quantidade?: number | null;
  unidade?: string | null;
  data: string; // AAAA-MM-DD
  origem: "voz" | "texto" | "whatsapp" | "telegram";
  texto_original?: string | null;
  sync_id: string;
}

/** O que a foto mostra. A IA detecta sozinha quando o produtor escolhe "automático". */
export type TipoFoto = "pasto" | "vaca" | "ubere" | "ferimento" | "parasitas" | "cocho_agua" | "alimento" | "fezes" | "outro";
export const TIPOS_FOTO: TipoFoto[] = ["pasto", "vaca", "ubere", "ferimento", "parasitas", "cocho_agua", "alimento", "fezes", "outro"];
export const NOME_TIPO_FOTO: Record<TipoFoto, string> = {
  pasto: "Pasto e capim",
  vaca: "Vaca (corpo e saúde)",
  ubere: "Úbere e tetos",
  ferimento: "Ferida, casco ou manqueira",
  parasitas: "Carrapato, berne e mosca",
  cocho_agua: "Cocho, sal e água",
  alimento: "Silagem, ração e volumoso",
  fezes: "Fezes (bosta)",
  outro: "Outra situação",
};

/** Semáforo do resultado: verde, amarelo ou vermelho. */
export type Situacao = "bom" | "atencao" | "problema";
export type Gravidade = "leve" | "moderada" | "grave";
export type Profissional = "agronomo" | "veterinario" | "nenhum";

export interface Indicio {
  titulo: string;
  explicacao: string;
  /** análises antigas não têm */
  gravidade?: Gravidade;
}

/**
 * Resultado da análise por foto (triagem de pasto ou foto de outra situação).
 * Os campos opcionais vieram com a análise ampliada; triagens antigas só têm os obrigatórios.
 */
export interface ResultadoTriagem {
  fotos_adequadas: boolean;
  problema_fotos: string | null;
  resumo: string;
  indicios: Indicio[];
  confianca: "baixa" | "media" | "alta";
  motivo_confianca: string;
  recomenda_tecnico: boolean;
  urgencia: "baixa" | "media" | "alta";
  proximos_passos: string[];
  aviso: string;
  tipo?: TipoFoto;
  situacao?: Situacao;
  /** nota de 0 a 100 (pasto: questionário + o que a foto mostrou) */
  nota?: number | null;
  /** escala própria do tipo, ex.: escore de condição corporal 2,5 de 5 */
  escore?: { valor: number; maximo: number; rotulo: string } | null;
  /** "chame já se..." */
  sinais_alerta?: string[];
  /** por que isso pesa no leite e no bolso */
  impacto?: string;
  profissional?: Profissional;
}

/** Análise de uma foto que não é a triagem de um pasto (vaca, úbere, cocho...), feita no app ou no chat. */
export interface AnaliseFoto {
  id: string;
  propriedade_id: string;
  tipo: TipoFoto;
  foto_urls: string[];
  descricao: string | null;
  resultado: ResultadoTriagem | null;
  origem: "app" | "whatsapp" | "telegram";
  data: string;
}

export interface Triagem {
  id: string;
  pasto_id: string;
  foto_urls: string[];
  respostas: Record<string, string>;
  resultado: ResultadoTriagem | null;
  data: string;
}

export interface MensagemChat {
  papel: "produtor" | "assistente";
  texto: string;
  em: string;
  /** de onde veio a mensagem; sem valor = app */
  canal?: "app" | "whatsapp" | "telegram";
}

export const AVISO_LABORATORIO =
  "A foto não substitui a análise de solo em laboratório nem a avaliação de um técnico.";
export const AVISO_VETERINARIO =
  "A foto não substitui o exame do veterinário. Remédio e dose, só com receita dele.";
export const AVISO_GERAL = "A foto mostra indícios, não dá diagnóstico. Na dúvida, chame o técnico.";
