import "server-only";
/**
 * Modo de demonstração: respostas prontas, sem chamar a Claude API (sem custo).
 *   MODO_DEMO=1        → assistente e triagem sempre usam as respostas prontas
 *   MODO_DEMO=reserva  → tenta a IA de verdade e só usa as prontas se a IA falhar
 * As respostas usam os números do próprio produtor e vêm marcadas como demonstração.
 */
import type { PorAnimal, Resumo, Semana } from "./calculos";
import { AVISO_LABORATORIO, type ResultadoTriagem } from "./tipos";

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
        (ruins.length >= 2 ? `No seu caso já houve ${ruins.length} semanas com prejuízo, então vale pedir a visita. ` : "") +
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
  const ind: { titulo: string; explicacao: string }[] = [];
  const passos: string[] = [];
  let pontos = 0;
  const r = (k: string) => respostas[k] ?? "";
  if (/tornozelo/i.test(r("altura"))) { ind.push({ titulo: "Capim muito baixo", explicacao: "O gado está comendo mais rápido do que o capim cresce. Com pouco capim, a vaca precisa de mais ração." }); pontos += 2; passos.push("Tirar o gado e deixar o pasto descansar até o capim passar da canela"); }
  if (/amarel|roxa|seca/i.test(r("cor"))) { ind.push({ titulo: "Folhas fora da cor", explicacao: "Pode ser falta de nutriente no solo, mas também seca. Só a análise de solo confirma." }); pontos += 2; passos.push("Fazer a análise de solo deste pasto"); }
  if (/muitas|algumas/i.test(r("solo_exposto"))) { ind.push({ titulo: "Falhas com chão descoberto", explicacao: "Onde não há capim entra mato e a chuva leva a terra. Isso reduz a comida do pasto." }); pontos += /muitas/i.test(r("solo_exposto")) ? 2 : 1; }
  if (/muito/i.test(r("invasoras"))) { ind.push({ titulo: "Muito mato", explicacao: "O mato disputa espaço e adubo com o capim." }); pontos += 1; }
  if (/eros|valeta|os dois/i.test(r("erosao"))) { ind.push({ titulo: "Sinais de erosão", explicacao: "A erosão leva a parte mais fértil do solo e piora com o tempo." }); pontos += 2; }
  if (/n[aã]o descansa|menos de 20/i.test(r("descanso"))) passos.push("Dividir o pasto e fazer rodízio, com 25 a 35 dias de descanso");
  if (/nunca|mais de 3/i.test(r("adubacao")) || /nunca|mais de 2/i.test(r("analise"))) passos.push("Pedir ao técnico a recomendação de calcário e adubo depois da análise");
  if (!ind.length) ind.push({ titulo: "Sem sinal forte de problema", explicacao: "Pelas respostas, o pasto parece em condição razoável. Continue observando a altura do capim." });
  const recomenda = pontos >= 3;
  if (recomenda) passos.push("Pedir visita do técnico");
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
