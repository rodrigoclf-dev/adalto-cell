// Cadastro de fornecedores. Compras e produtos apontam pra cá (fornecedor_id).
import { supabase } from "@/lib/supabase"

export function fornecedorParaFront(row) {
  return {
    id: row.id,
    nome: row.nome,
    documento: row.documento ?? "",
    telefone: row.telefone ?? "",
    email: row.email ?? "",
    cidade: row.cidade ?? "",
    contato: row.contato ?? "",
    prazoEntregaDias: row.prazo_entrega_dias,
    observacao: row.observacao ?? "",
    ativo: row.ativo,
    criadoEm: row.criado_em,
  }
}

function paraBanco(f) {
  const limpo = (v) => (v == null || String(v).trim() === "" ? null : String(v).trim())
  return {
    nome: String(f.nome ?? "").trim(),
    documento: limpo(f.documento),
    telefone: limpo(f.telefone),
    email: limpo(f.email),
    cidade: limpo(f.cidade),
    contato: limpo(f.contato),
    prazo_entrega_dias: f.prazoEntregaDias === "" || f.prazoEntregaDias == null ? null : Number(f.prazoEntregaDias),
    observacao: limpo(f.observacao),
    ativo: f.ativo ?? true,
  }
}

function mensagem(error) {
  if (!error) return null
  if (error.code === "23505") return "Já existe um fornecedor com esse nome."
  return error.message
}

export async function listarFornecedores() {
  const { data, error } = await supabase.from("fornecedores").select("*").order("nome")
  return { data: (data ?? []).map(fornecedorParaFront), erro: mensagem(error) }
}

export async function salvarFornecedor({ empresaId, fornecedor }) {
  const dados = paraBanco(fornecedor)
  if (!dados.nome) return { data: null, erro: "Digite o nome do fornecedor." }
  const query = fornecedor.id
    ? supabase.from("fornecedores").update(dados).eq("id", fornecedor.id)
    : supabase.from("fornecedores").insert({ ...dados, empresa_id: empresaId })
  const { data, error } = await query.select().single()
  if (error) return { data: null, erro: mensagem(error) }
  return { data: fornecedorParaFront(data), erro: null }
}

export async function excluirFornecedor(id) {
  const { error } = await supabase.from("fornecedores").delete().eq("id", id)
  return { erro: mensagem(error) }
}

/** Acha o fornecedor cadastrado com o mesmo nome (sem ligar pra maiúscula/espaço). */
export function acharFornecedorPorNome(fornecedores, nome) {
  const alvo = String(nome ?? "").trim().toLowerCase()
  if (!alvo) return null
  return fornecedores.find((f) => f.nome.trim().toLowerCase() === alvo) ?? null
}
