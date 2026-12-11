import "server-only";
/**
 * Modo de demonstração: respostas prontas, sem chamar a Claude API (sem custo).
 *   MODO_DEMO=1        → assistente e triagem sempre usam as respostas prontas
 *   MODO_DEMO=reserva  → tenta a IA de verdade e só usa as prontas se a IA falhar
 * As respostas usam os números do próprio produtor e vêm marcadas como demonstração.
 */
import type { PorAnimal, Resumo, Semana } from "./calculos";
import { AVISO_LABORATORIO, type ResultadoTriagem, type TipoFoto } from "./tipos";
import type { RespostaIA } from "./analise";

export const MARCA_DEMO = "(Resposta de demonstração, sem IA.)";

export const modoDemo = () => process.env.MODO_DEMO === "1";
export const demoDeReserva = () => process.env.MODO_DEMO === "reserva";

const r$ = (v: number | null | undefined) =>
  v === null || v === undefined ? "sem dado" : `R$ ${v.toFixed(2).replace(".", ",")}`;
const dataBR = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const tem = (t: string, ...palavras: string[]) => palavras.some((p) => t.includes(p));

export interface DadosDemo {
  r: Resumo | null;
  semanas: Semana[];
  animal: PorAnimal | null;
  triagem: { pasto: string; resumo: string; recomendaTecnico: boolean } | null;
}

export function assistenteDemo(pergunta: string, d: DadosDemo): { resposta: string; sugerir_tecnico: boolean; fora_do_tema: boolean } {
  const t = pergunta.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  const r = d.r;
  const ruins = d.semanas.filter((s) => s.prejuizo);
  const alimPct = r && r.gastos > 0 ? Math.round((r.gastosAlimentacao / r.gastos) * 100) : null;
  const fim = (txt: string, tecnico = false, fora = false) => ({ resposta: `${txt}\n\n${MARCA_DEMO}`, sugerir_tecnico: tecnico, fora_do_tema: fora });

  if (!tem(t, "custo", "litro", "leite", "racao", "pasto", "capim", "solo", "adubo", "calcario", "tecnico", "foto", "triagem", "gasto", "vaca", "silagem", "lucro", "prejuizo", "preco", "alimenta", "dinheiro", "subiu"))
    return fim("Eu só ajudo com pasto, solo, alimentação do rebanho e custos do leite. Pode me perguntar, por exemplo, por que o custo por litro subiu ou como baixar o gasto com ração.", false, true);

  if (tem(t, "tecnico", "visita"))
    return fim(
      "Chame o técnico quando: o custo por litro passa do preço do leite por duas semanas ou mais; o pasto está rapado, amarelado ou com muitas falhas; aparece erosão; ou um animal adoece. " +
        (ruins.length >= 2 ? `No seu caso já houve ${ruins.length} semanas com prejuízo, então vale chamar um técnico de confiança. ` : "") +
        (d.triagem?.recomendaTecnico ? `A última triagem do ${d.triagem.pasto} também indicou o técnico. ` : "") +
        "Dose de adubo, calcário ou remédio só o técnico define.",
      ruins.length >= 2 || Boolean(d.triagem?.recomendaTecnico),
    );

  if (tem(t, "foto"))
    return fim("Para a triagem: tire de 2 a 4 fotos com luz do dia, sem sombra forte. Uma foto de longe mostrando o pasto inteiro, uma de perto do capim (folhas) e uma do chão, onde houver falhas. Evite fotos tremidas ou só do céu.");

  if (tem(t, "pasto", "capim", "solo", "adubo", "calcario", "triagem"))
    return fim(
      (d.triagem ? `Na última triagem do ${d.triagem.pasto}: ${d.triagem.resumo} ` : "Você ainda não fez a triagem por foto. Ela leva 2 minutos na aba Pasto. ") +
        "Em geral ajuda deixar o pasto descansar antes de voltar o gado e não deixar rapar abaixo da canela. A quantidade de adubo e calcário depende da análise de solo e do técnico.",
      Boolean(d.triagem?.recomendaTecnico),
    );

  if (tem(t, "racao", "alimenta", "silagem"))
    return fim(
      (r && alimPct !== null ? `Nos últimos 60 dias a alimentação (ração + volumoso) foi ${alimPct}% dos seus gastos, ${r$(r.custoAlimentacaoPorLitro)} por litro. ` : "") +
        (d.animal?.custoAlimentacaoPorAnimal ? `Isso dá ${r$(d.animal.custoAlimentacaoPorAnimal)} de comida por animal no último mês. ` : "") +
        "Para baixar: compare o preço do saco com o preço do leite antes de comprar, separe as vacas por produção para dar mais ração só a quem produz mais, e melhore o pasto, que é a comida mais barata.",
    );

  // custo / subiu / lucro (padrão)
  const partes: string[] = [];
  if (r?.custoPorLitro != null) partes.push(`Nos últimos 60 dias seu custo foi ${r$(r.custoPorLitro)} por litro, com preço médio de ${r$(r.precoMedio)}.`);
  if (ruins.length)
    partes.push(`As semanas com prejuízo foram ${ruins.map((s) => `${dataBR(s.inicio)} (${r$(s.resumo.custoPorLitro)}/L)`).join(" e ")}. Nelas o gasto subiu e o leite caiu ao mesmo tempo.`);
  if (alimPct !== null) partes.push(`A alimentação é ${alimPct}% dos gastos, então é o primeiro lugar para olhar.`);
  if (d.animal?.litrosPorVacaDia) partes.push(`Hoje cada vaca em lactação dá ${d.animal.litrosPorVacaDia.toFixed(1).replace(".", ",")} L por dia.`);
  if (d.triagem) partes.push(`O ${d.triagem.pasto} apareceu fraco na triagem, o que faz a vaca depender mais do cocho.`);
  if (!partes.length) partes.push("Ainda não há registros suficientes. Registre os gastos e o leite de alguns dias que eu comparo as semanas.");
  return fim(partes.join(" "), ruins.length >= 2);
}

export function triagemDemo(respostas: Record<string, string>): Omit<ResultadoTriagem, "aviso"> & { aviso: string } {
  const ind: { titulo: string; explicacao: string; gravidade?: "leve" | "moderada" | "grave" }[] = [];
  const passos: string[] = [];
  let pontos = 0;
  const r = (k: string) => respostas[k] ?? "";
  if (/tornozelo/i.test(r("altura"))) { ind.push({ titulo: "Capim muito baixo", explicacao: "O gado está comendo mais rápido do que o capim cresce. Com pouco capim, a vaca precisa de mais ração.", gravidade: "moderada" }); pontos += 2; passos.push("Tirar o gado e deixar o pasto descansar até o capim passar da canela"); }
  if (/amarel|roxa|seca/i.test(r("cor"))) { ind.push({ titulo: "Folhas fora da cor", explicacao: "Pode ser falta de nutriente no solo, mas também seca. Só a análise de solo confirma." }); pontos += 2; passos.push("Fazer a análise de solo deste pasto"); }
  if (/muitas|algumas/i.test(r("solo_exposto"))) { ind.push({ titulo: "Falhas com chão descoberto", explicacao: "Onde não há capim entra mato e a chuva leva a terra. Isso reduz a comida do pasto." }); pontos += /muitas/i.test(r("solo_exposto")) ? 2 : 1; }
  if (/muito/i.test(r("invasoras"))) { ind.push({ titulo: "Muito mato", explicacao: "O mato disputa espaço e adubo com o capim." }); pontos += 1; }
  if (/eros|valeta|os dois/i.test(r("erosao"))) { ind.push({ titulo: "Sinais de erosão", explicacao: "A erosão leva a parte mais fértil do solo e piora com o tempo.", gravidade: "moderada" }); pontos += 2; }
  if (/n[aã]o descansa|menos de 20/i.test(r("descanso"))) passos.push("Dividir o pasto e fazer rodízio, com 25 a 35 dias de descanso");
  if (/nunca|mais de 3/i.test(r("adubacao")) || /nunca|mais de 2/i.test(r("analise"))) passos.push("Pedir ao técnico a recomendação de calcário e adubo depois da análise");
  if (!ind.length) ind.push({ titulo: "Sem sinal forte de problema", explicacao: "Pelas respostas, o pasto parece em condição razoável. Continue observando a altura do capim." });
  const recomenda = pontos >= 3;
  if (recomenda) passos.push("Chamar um técnico de confiança para olhar o pasto");
  return {
    fotos_adequadas: true,
    problema_fotos: null,
    resumo: recomenda
      ? `O pasto mostra ${ind.length} sinais de atenção pelas suas respostas. Vale chamar o técnico e fazer análise de solo. ${MARCA_DEMO}`
      : `Pelas suas respostas, o pasto não mostra problema sério agora. ${MARCA_DEMO}`,
    indicios: ind,
    confianca: "baixa",
    motivo_confianca: "Demonstração: resultado montado só com as respostas, sem análise das fotos pela IA.",
    recomenda_tecnico: true, // confiança baixa → sempre recomenda técnico (regra do app)
    urgencia: pontos >= 5 ? "alta" : pontos >= 3 ? "media" : "baixa",
    proximos_passos: passos.length ? passos : ["Continuar observando e repetir a triagem em 30 dias"],
    aviso: AVISO_LABORATORIO,
  };
}

/** Tipo provável pela frase do produtor (modo demonstração, sem olhar a foto). */
export function adivinharTipo(descricao: string | null | undefined): TipoFoto {
  const t = (descricao ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  if (tem(t, "teta", "teto", "uber", "mastite", "grumo", "caneca")) return "ubere";
  if (tem(t, "carrapat", "berne", "mosca", "piolho", "sarna")) return "parasitas";
  if (tem(t, "ferida", "bicheira", "casco", "manca", "mancando", "machuc", "umbigo", "inchad")) return "ferimento";
  if (tem(t, "cocho", "agua", "bebedouro", "sal ", "sal mineral", "acude")) return "cocho_agua";
  if (tem(t, "silagem", "racao", "mofo", "farelo", "feno", "palma")) return "alimento";
  if (tem(t, "bosta", "fezes", "diarreia", "caganeira")) return "fezes";
  if (tem(t, "capim", "pasto", "solo", "cupim")) return "pasto";
  return "vaca";
}

type Demo = Omit<RespostaIA, "tipo" | "fotos_adequadas" | "problema_fotos" | "confianca" | "motivo_confianca">;
const DEMOS: Record<TipoFoto, Demo> = {
  vaca: {
    situacao: "atencao", resumo: "A vaca parece magra para quem está dando leite. Vale reforçar a comida dela antes que o leite caia mais.",
    indicios: [
      { titulo: "Costelas aparecendo", explicacao: "Dá para contar as últimas costelas. A vaca está usando a reserva do corpo para fazer leite.", gravidade: "moderada" },
      { titulo: "Quadril saltado", explicacao: "Ponta do quadril e osso do rabo marcados: sinal de pouca energia na comida.", gravidade: "leve" },
    ],
    escore_valor: 2.5, escore_maximo: 5, escore_rotulo: "Escore corporal (ECC)",
    recomenda_tecnico: true, profissional: "veterinario", urgencia: "media",
    proximos_passos: ["Separe as vacas magras e dê o melhor volumoso para elas", "Confira se o cocho de sal mineral está sempre cheio", "Peça ao veterinário para ver verme e dentes"],
    sinais_alerta: ["Ela parar de comer ou de ruminar", "O leite cair de um dia para o outro"],
    impacto: "Vaca abaixo de 2,5 de escore costuma dar menos leite e demora mais para emprenhar de novo.",
  },
  ubere: {
    situacao: "problema", resumo: "Um quarto do úbere parece mais inchado que os outros. Pode ser mastite: separe o leite desta vaca e chame o veterinário.",
    indicios: [
      { titulo: "Quarto inchado", explicacao: "O quarto de trás está maior e mais vermelho que os outros, sinal comum de inflamação.", gravidade: "grave" },
      { titulo: "Teto com rachadura", explicacao: "Rachadura no teto deixa entrar bactéria e piora a mastite.", gravidade: "moderada" },
    ],
    recomenda_tecnico: true, profissional: "veterinario", urgencia: "alta",
    proximos_passos: ["Faça o teste da caneca de fundo escuro com os primeiros jatos", "Ordenhe esta vaca por último e separe o leite dela", "Lave e seque bem os tetos antes e depois da ordenha"],
    sinais_alerta: ["Sair sangue ou pus no leite", "A vaca ficar abatida ou com febre"],
    impacto: "Mastite pode tirar até um terço do leite daquele quarto e o leite com remédio não pode ser vendido.",
  },
  ferimento: {
    situacao: "problema", resumo: "Chame o veterinário hoje: a ferida parece aberta e úmida, com risco de bicheira.",
    indicios: [
      { titulo: "Ferida aberta", explicacao: "Ferida úmida atrai mosca e pode virar bicheira em poucos dias.", gravidade: "grave" },
      { titulo: "Inchaço em volta", explicacao: "A pele em volta está inchada, sinal de infecção.", gravidade: "moderada" },
    ],
    recomenda_tecnico: true, profissional: "veterinario", urgencia: "alta",
    proximos_passos: ["Limpe a ferida com água limpa e sabão neutro", "Deixe a vaca num lugar limpo, longe de lama e de mosca", "Olhe a ferida todo dia até o veterinário vir"],
    sinais_alerta: ["Aparecer bicho (larva) na ferida", "A vaca mancar mais ou parar de comer"],
    impacto: "Vaca com dor come menos e o leite cai; bicheira tratada tarde custa caro.",
  },
  parasitas: {
    situacao: "atencao", resumo: "Tem bastante carrapato grande no couro. Já tira leite e pode passar a tristeza parasitária.",
    indicios: [
      { titulo: "Muitos carrapatos grandes", explicacao: "Carrapatos maiores que um grão de feijão são fêmeas cheias, prontas para soltar milhares de ovos no pasto.", gravidade: "moderada" },
      { titulo: "Concentrados na virilha", explicacao: "É onde o couro é fino. Olhe também úbere, orelha e pescoço.", gravidade: "leve" },
    ],
    recomenda_tecnico: true, profissional: "veterinario", urgencia: "media",
    proximos_passos: ["Conte os carrapatos grandes de um lado do corpo de 3 vacas", "Peça ao veterinário qual produto usar e o intervalo certo", "Anote o dia do banho para não repetir antes da hora"],
    sinais_alerta: ["Vaca com febre, urina escura ou mucosa branca (tristeza)", "Bezerro abatido e sem mamar"],
    impacto: "Infestação alta de carrapato pode derrubar a produção e o banho errado cria carrapato resistente.",
  },
  cocho_agua: {
    situacao: "atencao", resumo: "O bebedouro está sujo, com limo. Vaca bebe menos água suja e o leite cai no mesmo dia.",
    indicios: [
      { titulo: "Água com limo", explicacao: "Limo verde e sujeira deixam a água com gosto ruim e a vaca bebe menos.", gravidade: "moderada" },
      { titulo: "Lama em volta", explicacao: "Lama perto do bebedouro favorece casco ruim e mastite.", gravidade: "leve" },
    ],
    recomenda_tecnico: false, profissional: "nenhum", urgencia: "media",
    proximos_passos: ["Esvazie e esfregue o bebedouro hoje", "Programe a limpeza toda semana", "Coloque pedra ou cascalho onde forma lama"],
    sinais_alerta: ["As vacas não chegarem para beber", "A água acabar no meio do dia"],
    impacto: "Cada litro de leite precisa de uns 4 litros de água: água ruim é leite perdido.",
  },
  alimento: {
    situacao: "problema", resumo: "A silagem tem manchas de mofo. Retire a parte mofada antes de dar para as vacas.",
    indicios: [
      { titulo: "Mofo na silagem", explicacao: "Manchas brancas e esverdeadas são fungos que podem soltar toxina.", gravidade: "grave" },
      { titulo: "Painel irregular", explicacao: "Silo aberto torto deixa entrar ar e o mofo avança.", gravidade: "moderada" },
    ],
    recomenda_tecnico: true, profissional: "agronomo", urgencia: "alta",
    proximos_passos: ["Jogue fora a parte mofada; não dê para os animais", "Tire uma fatia reta do painel todo dia", "Cubra bem a lona e ponha peso por cima"],
    sinais_alerta: ["Vaca abortar ou ter diarreia depois de comer", "O mofo aparecer em mais de um palmo"],
    impacto: "Silagem mofada perde valor de comida e a toxina pode derrubar o leite e causar aborto.",
  },
  fezes: {
    situacao: "atencao", resumo: "A bosta está mole demais, perto de diarreia. Pode ser mudança de comida, verme ou doença.",
    indicios: [
      { titulo: "Fezes muito moles", explicacao: "Bosta que espalha no chão mostra que a comida passou rápido demais pelo intestino.", gravidade: "moderada" },
    ],
    recomenda_tecnico: true, profissional: "veterinario", urgencia: "media",
    proximos_passos: ["Veja se mudou a ração ou o volumoso nos últimos dias", "Garanta água limpa à vontade", "Observe se outras vacas estão assim"],
    sinais_alerta: ["Aparecer sangue ou catarro na bosta", "A vaca ficar fraca ou de olho fundo"],
    impacto: "Diarreia desidrata a vaca e derruba o leite em poucos dias.",
  },
  pasto: {
    situacao: "atencao", nota: 55, resumo: "O capim está baixo e com falhas. Deixe o pasto descansar antes de voltar o gado.",
    indicios: [
      { titulo: "Capim rapado", explicacao: "O gado está comendo mais rápido do que o capim cresce.", gravidade: "moderada" },
      { titulo: "Chão descoberto", explicacao: "Onde não tem capim entra mato e a chuva leva a terra boa.", gravidade: "moderada" },
    ],
    recomenda_tecnico: true, profissional: "agronomo", urgencia: "media",
    proximos_passos: ["Tire o gado e deixe o pasto descansar", "Faça a análise de solo deste pasto", "Use a triagem do pasto no app para a nota completa"],
    sinais_alerta: ["Aparecer erosão ou valeta", "O capim não rebrotar depois da chuva"],
    impacto: "Pasto fraco faz a vaca depender mais de ração, que é o maior custo do litro.",
  },
  outro: {
    situacao: "atencao", resumo: "Não consegui ligar esta foto a um problema claro. Conte em uma frase o que está acontecendo.",
    indicios: [], recomenda_tecnico: false, profissional: "nenhum", urgencia: "baixa",
    proximos_passos: ["Mande outra foto mais perto do que te preocupa", "Escreva junto da foto o que você está vendo"],
    sinais_alerta: [], impacto: null,
  },
};

/** Análise por foto pronta (modo demonstração): escolhe pelo tipo ou pela frase do produtor. */
export function analiseFotoDemo(tipo: TipoFoto | "auto", descricao?: string | null): RespostaIA {
  const t = tipo === "auto" ? adivinharTipo(descricao) : tipo;
  const d = DEMOS[t];
  return {
    ...d,
    tipo: t,
    fotos_adequadas: true,
    problema_fotos: null,
    resumo: `${d.resumo} ${MARCA_DEMO}`,
    confianca: "baixa",
    motivo_confianca: "Demonstração: resultado pronto, a foto não foi analisada pela IA.",
  };
}
