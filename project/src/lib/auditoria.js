import { supabase } from "@/lib/supabase"
import { getOperadorAtual } from "@/contexts/operador-context"

// Registra uma ação no log de auditoria. Nunca deve travar o fluxo principal:
// se a gravação falhar (ex: tabela ainda não criada no Supabase), só loga no
// console e segue a vida — a ação do usuário (editar produto, excluir venda
// etc.) já foi feita e não pode ser perdida por causa do log.
//
// acao: "criar" | "editar" | "excluir" | "status"
// entidade: "produto" | "venda" | "cliente" | "ordem_servico" | ...
export async function registrarAuditoria({ acao, entidade, entidadeId, entidadeNome, alteracoes }) {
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
    })

    if (error) {
      console.error("Falha ao registrar auditoria:", error.message)
    }
  } catch (err) {
    console.error("Falha ao registrar auditoria:", err)
  }
}

// Compara dois objetos "planos" (produto anterior x atualizado, por exemplo)
// e retorna só os campos que mudaram, no formato que a tela de Auditoria
// sabe exibir: { campo: { de, para } }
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

// Busca os registros de auditoria com filtros opcionais.
export async function buscarAuditoria({ busca, acao, entidade, dataInicio, dataFim, limite = 200 } = {}) {
  let query = supabase
    .from("auditoria")
    .select("*")
    .order("criado_em", { ascending: false })
    .limit(limite)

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
