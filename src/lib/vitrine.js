// Vitrine online: página pública com os produtos em estoque (fotos e preços),
// para mandar no Instagram e no status do WhatsApp.
import { supabase } from "@/lib/supabase"

const msg = (error, padrao) => (error ? (/[áéíóúãç]/i.test(error.message ?? "") ? error.message : padrao) : null)

export async function carregarVitrinePublica(slug) {
  const { data, error } = await supabase.rpc("vitrine_publica", { p_slug: slug })
  return { data: error ? null : data, erro: msg(error, "Não foi possível abrir a vitrine.") }
}

export async function carregarConfigVitrine(empresaId) {
  const [cfg, prods] = await Promise.all([
    supabase.from("configuracoes").select("vitrine_ativa, vitrine_slug, nome_loja, whatsapp").eq("empresa_id", empresaId).maybeSingle(),
    supabase.from("produtos").select("id, nome, marca, modelo, categoria, preco, estoque, foto_url, na_vitrine").eq("empresa_id", empresaId).order("categoria").order("nome"),
  ])
  if (cfg.error || prods.error) return { data: null, erro: "Não foi possível carregar a vitrine." }
  return { data: { config: cfg.data ?? {}, produtos: ordenarProdutos(prods.data ?? []) }, erro: null }
}

// Mesma ordem da vitrine pública: celulares primeiro, peças por último.
const ORDEM = ["smartphone", "fone", "caixa de som", "carregador", "cabo", "capinha", "película", "relógio",
  "informática", "teclado", "mouse", "tv box", "perfume", "chip", "bateria", "suplemento", "acessório", "outros", "peças"]
const posicao = (c) => { const i = ORDEM.indexOf(String(c ?? "").toLowerCase()); return i < 0 ? 50 : i }

/** Os que aparecem na vitrine em cima (por categoria), sem estoque e escondidos lá embaixo. */
export function ordenarProdutos(lista) {
  const grupo = (p) => (p.na_vitrine && p.estoque > 0 && p.preco > 0 ? 0 : p.estoque > 0 ? 1 : 2)
  return [...lista].sort((a, b) => grupo(a) - grupo(b) || posicao(a.categoria) - posicao(b.categoria)
    || Number(Boolean(b.foto_url)) - Number(Boolean(a.foto_url)) || Number(b.preco) - Number(a.preco) || a.nome.localeCompare(b.nome, "pt-BR"))
}

export async function salvarVitrine(empresaId, ativa, slug) {
  const { data, error } = await supabase.rpc("salvar_vitrine", { p_empresa_id: empresaId, p_ativa: ativa, p_slug: slug })
  return { data: error ? null : data, erro: msg(error, "Não foi possível salvar.") }
}

export async function mostrarNaVitrine(produtoId, mostrar) {
  const { error } = await supabase.from("produtos").update({ na_vitrine: mostrar }).eq("id", produtoId)
  return { erro: error ? "Não foi possível mudar." : null }
}

/** Reduz a foto (máx. 900 px, JPEG) antes de enviar: abre rápido no celular do cliente. */
async function reduzir(arquivo) {
  const img = await createImageBitmap(arquivo)
  const escala = Math.min(1, 900 / Math.max(img.width, img.height))
  const canvas = document.createElement("canvas")
  canvas.width = Math.round(img.width * escala)
  canvas.height = Math.round(img.height * escala)
  canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height)
  return new Promise((ok) => canvas.toBlob(ok, "image/jpeg", 0.82))
}

export async function enviarFotoProduto(empresaId, produtoId, arquivo) {
  try {
    const blob = await reduzir(arquivo)
    const caminho = `${empresaId}/${produtoId}-${Date.now()}.jpg`
    const up = await supabase.storage.from("vitrine").upload(caminho, blob, { contentType: "image/jpeg", upsert: true })
    if (up.error) return { data: null, erro: "Não foi possível enviar a foto." }
    const url = supabase.storage.from("vitrine").getPublicUrl(caminho).data.publicUrl
    const { error } = await supabase.from("produtos").update({ foto_url: url }).eq("id", produtoId)
    return { data: error ? null : url, erro: error ? "A foto subiu, mas não salvou no produto." : null }
  } catch {
    return { data: null, erro: "Não consegui ler essa imagem." }
  }
}

export async function tirarFotoProduto(produtoId) {
  const { error } = await supabase.from("produtos").update({ foto_url: null }).eq("id", produtoId)
  return { erro: error ? "Não foi possível tirar a foto." : null }
}

export const linkVitrine = (slug) => `${window.location.origin}/loja/${slug}`

export function linkZap(telefone, texto) {
  const d = String(telefone ?? "").replace(/\D/g, "")
  if (!d) return null
  const n = d.startsWith("55") && d.length >= 12 ? d : `55${d}`
  return `https://wa.me/${n}?text=${encodeURIComponent(texto)}`
}

export const brl = (v) => Number(v ?? 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })
