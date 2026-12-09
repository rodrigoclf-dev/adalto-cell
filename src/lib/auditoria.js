import { supabase } from "@/lib/supabase"
import { getOperadorAtual } from "@/contexts/operador-context"

export async function registrarAuditoria({ acao, entidade, entidadeId, entidadeNome, alteracoes, empresaId }) {
  try {
    const { data: { user } } = await supabase.auth.getUser()
    const operador = getOperadorAtual()

    const { error } = await supabase.from("auditoria").insert({
      acao,
      entidade,
      entidade_id: entidadeId != null ? String(entidadeId) : null,
      entidade_nome: entidadeNome ?? null,
      alteracoes: alteracoes ?? null,
      usuario_email: user?.email ?? null,
      usuario_id: user?.id ?? null,
      operador_nome: operador?.nome ?? null,
      empresa_id: empresaId || null,
    })

    if (error) {
      console.error("Falha ao registrar auditoria:", error.message)
    }
  } catch (err) {
    console.error("Falha ao registrar auditoria:", err)
  }
}

export function diffCampos(anterior, atual, camposMonitorados) {
  const alteracoes = {}
  for (const campo of camposMonitorados) {
    const de = anterior?.[campo]
    const para = atual?.[campo]
    if (de !== para) {
      alteracoes[campo] = { de: de ?? null, para: para ?? null }
    }
  }
  return Object.keys(alteracoes).length > 0 ? alteracoes : null
}

export async function buscarAuditoria({ empresaId, busca, acao, entidade, dataInicio, dataFim, limite = 200 } = {}) {
  let query = supabase
    .from("auditoria")
    .select("*")
    .order("criado_em", { ascending: false })
    .limit(limite)

  if (empresaId) query = query.eq("empresa_id", empresaId)
  if (acao && acao !== "Todos") query = query.eq("acao", acao)
  if (entidade && entidade !== "Todos") query = query.eq("entidade", entidade)
  if (dataInicio) query = query.gte("criado_em", dataInicio)
  if (dataFim) query = query.lte("criado_em", dataFim)
  if (busca) {
    query = query.or(
      `entidade_nome.ilike.%${busca}%,usuario_email.ilike.%${busca}%,operador_nome.ilike.%${busca}%`
    )
  }

  const { data, error } = await query
  return { data: data ?? [], error }
}
