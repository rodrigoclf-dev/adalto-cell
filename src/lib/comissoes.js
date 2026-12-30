// Comissão, meta mensal e limite de desconto de cada vendedor.
// Dono/Gerente veem e editam todos; os outros só enxergam a própria linha (RLS).
import { supabase } from "@/lib/supabase"

export async function listarVendedoresConfig(empresaId) {
  if (!empresaId) return { data: [], erro: null }
  const { data, error } = await supabase.from("vendedores_config").select("*").eq("empresa_id", empresaId)
  return {
    data: (data ?? []).map((r) => ({
      usuarioId: r.usuario_id,
      comissaoPercentual: Number(r.comissao_percentual),
      metaMensal: Number(r.meta_mensal),
      descontoMaximoPercentual: Number(r.desconto_maximo_percentual),
    })),
    erro: error?.message ?? null,
  }
}

export async function salvarVendedorConfig({ empresaId, usuarioId, comissaoPercentual, metaMensal, descontoMaximoPercentual }) {
  const { error } = await supabase.from("vendedores_config").upsert(
    {
      empresa_id: empresaId,
      usuario_id: usuarioId,
      comissao_percentual: Math.min(100, Math.max(0, Number(comissaoPercentual) || 0)),
      meta_mensal: Math.max(0, Number(metaMensal) || 0),
      desconto_maximo_percentual: Math.min(100, Math.max(0, Number(descontoMaximoPercentual) || 0)),
      atualizado_em: new Date().toISOString(),
    },
    { onConflict: "empresa_id,usuario_id" }
  )
  return { erro: error ? "Erro ao salvar: " + error.message : null }
}

/**
 * Limite de desconto (em %) de quem está logado.
 * null = sem limite (Dono e Gerente). Sem configuração = 0%.
 */
export async function meuLimiteDesconto({ empresaId, usuarioId, papel }) {
  if (papel === "Dono" || papel === "Gerente") return null
  if (!empresaId || !usuarioId) return 0
  const { data } = await supabase
    .from("vendedores_config")
    .select("desconto_maximo_percentual")
    .eq("empresa_id", empresaId)
    .eq("usuario_id", usuarioId)
    .maybeSingle()
  return Number(data?.desconto_maximo_percentual ?? 0)
}
