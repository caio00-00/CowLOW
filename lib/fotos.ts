"use client";
import { sb } from "./supabase";

/** Reduz a foto (máx. 1280 px, JPEG) para enviar rápido mesmo com sinal fraco. */
export async function comprimir(arquivo: File, max = 1280, qualidade = 0.8): Promise<Blob> {
  let bmp: ImageBitmap;
  try {
    bmp = await createImageBitmap(arquivo);
  } catch {
    // formato que o navegador não abre (ex.: HEIC do iPhone no Chrome): manda o original se for JPG/PNG pequeno
    if (/^image\/(jpeg|png|webp)$/.test(arquivo.type) && arquivo.size < 8_000_000) return arquivo;
    throw new Error("Não consegui abrir esta foto. Tire a foto pelo próprio app ou envie em JPG.");
  }
  const escala = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * escala);
  const h = Math.round(bmp.height * escala);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, w, h);
  return new Promise((ok, falha) => canvas.toBlob((b) => (b ? ok(b) : falha(new Error("Falha ao processar a foto"))), "image/jpeg", qualidade));
}

export async function enviarFoto(usuarioId: string, pastoId: string, arquivo: File, i: number): Promise<string> {
  const blob = await comprimir(arquivo);
  const caminho = `${usuarioId}/${pastoId}/${Date.now()}-${i}.jpg`;
  const { error } = await sb().storage.from("fotos").upload(caminho, blob, { contentType: blob.type || "image/jpeg", upsert: false });
  if (error) throw error;
  return caminho;
}

/** Links temporários (1 hora) para ver fotos e laudos do bucket privado. */
export async function urlsAssinadas(caminhos: string[], bucket = "fotos"): Promise<Record<string, string>> {
  if (!caminhos.length) return {};
  const { data } = await sb().storage.from(bucket).createSignedUrls(caminhos, 3600);
  const r: Record<string, string> = {};
  for (const d of data ?? []) if (d.path && d.signedUrl) r[d.path] = d.signedUrl;
  return r;
}
