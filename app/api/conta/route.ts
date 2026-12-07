import { dbAdmin, respostaErro, usuarioDaRequisicao } from "@/lib/servidor";

/** LGPD: apaga a conta, todas as linhas ligadas (cascade) e as fotos/laudos do usuário. */
export async function DELETE(req: Request) {
  try {
    const { user } = await usuarioDaRequisicao(req);
    const admin = dbAdmin();
    for (const bucket of ["fotos", "laudos"]) {
      // lista recursivamente a pasta <user.id>/
      const pastas = [user.id];
      const arquivos: string[] = [];
      while (pastas.length) {
        const p = pastas.pop()!;
        const { data } = await admin.storage.from(bucket).list(p, { limit: 1000 });
        for (const item of data ?? []) {
          if (item.id) arquivos.push(`${p}/${item.name}`);
          else pastas.push(`${p}/${item.name}`);
        }
      }
      for (let i = 0; i < arquivos.length; i += 100) await admin.storage.from(bucket).remove(arquivos.slice(i, i + 100));
    }
    const { error } = await admin.auth.admin.deleteUser(user.id);
    if (error) throw error;
    return Response.json({ ok: true });
  } catch (e) {
    return respostaErro(e);
  }
}
