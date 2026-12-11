import { z } from "zod";
import { ErroHttp, respostaErro, usuarioDaRequisicao } from "@/lib/servidor";
import { responderAssistente } from "@/lib/assistente";

export const maxDuration = 60;

const Corpo = z.object({
  conversa_id: z.string().uuid().nullish(),
  mensagem: z.string().trim().min(1).max(1000),
  triagem_id: z.string().uuid().nullish(),
});

export async function POST(req: Request) {
  try {
    const { db, user, perfil } = await usuarioDaRequisicao(req);
    const corpo = Corpo.safeParse(await req.json());
    if (!corpo.success) throw new ErroHttp(400, "Mensagem inválida.");
    const r = await responderAssistente({ db, usuarioId: user.id, nome: perfil.nome, ...corpo.data, canal: "app" });
    return Response.json(r);
  } catch (e) {
    return respostaErro(e);
  }
}
