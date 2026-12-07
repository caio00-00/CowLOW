/**
 * Perguntas guiadas da triagem de solo e pasto.
 * ⚠️ Conteúdo a ser revisado pelo integrante de Agropecuária antes do piloto.
 */
export interface Pergunta {
  id: string;
  texto: string;
  opcoes: string[];
}

export const PERGUNTAS_TRIAGEM: Pergunta[] = [
  { id: "altura", texto: "Qual a altura do capim agora?", opcoes: ["Abaixo do tornozelo", "Na canela", "No joelho", "Acima do joelho"] },
  { id: "cor", texto: "Qual a cor das folhas?", opcoes: ["Verde escuro", "Verde claro", "Amarelada", "Roxa ou avermelhada", "Seca/marrom"] },
  { id: "solo_exposto", texto: "Dá para ver muito chão sem capim (falhas)?", opcoes: ["Quase nada", "Algumas falhas", "Muitas falhas"] },
  { id: "invasoras", texto: "Tem mato ou planta que o gado não come?", opcoes: ["Não", "Um pouco", "Muito"] },
  { id: "cupins", texto: "Tem cupinzeiro ou formigueiro?", opcoes: ["Não", "Poucos", "Muitos"] },
  { id: "erosao", texto: "Tem erosão, valeta ou água empoçada?", opcoes: ["Não", "Erosão/valeta", "Fica encharcado", "Os dois"] },
  { id: "descanso", texto: "Quanto tempo o pasto descansa entre um pastejo e outro?", opcoes: ["Não descansa (gado direto)", "Menos de 20 dias", "20 a 40 dias", "Mais de 40 dias", "Não sei"] },
  { id: "adubacao", texto: "Quando foi a última adubação ou calcário?", opcoes: ["Nunca/não sei", "Mais de 3 anos", "1 a 3 anos", "Menos de 1 ano"] },
  { id: "analise", texto: "Já fez análise de solo deste pasto?", opcoes: ["Nunca", "Há mais de 2 anos", "Nos últimos 2 anos"] },
  { id: "lotacao", texto: "Quantos animais ficam neste pasto?", opcoes: ["Poucos para o tamanho", "Normal", "Muitos para o tamanho", "Não sei"] },
];

export const ATALHOS_ASSISTENTE = [
  "Por que meu custo por litro subiu?",
  "Como baixar o gasto com ração?",
  "O que a triagem do meu pasto quer dizer?",
  "Quando devo chamar um técnico?",
  "Como tirar uma boa foto do pasto?",
];
