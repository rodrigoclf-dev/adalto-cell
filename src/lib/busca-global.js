import { supabase } from "@/lib/supabase"
import { temPermissao, MODULOS } from "@/lib/permissoes"
import { NAV_ITEMS_FLAT } from "@/lib/navegacao"

// Tudo aqui reaproveita as mesmas tabelas e o mesmo padrão de RLS que o
// resto do app já usa (nenhuma query filtra empresa_id manualmente — quem
// isola por empresa é sempre a policy do banco, igual em vendas.jsx,
// compras.jsx, etc). Isso garante que a busca nunca vaza dado de outra
// empresa: se o RLS não deixar ler a linha, ela simplesmente não volta.
//
// Permissão por módulo é checada duas vezes por segurança-em-camadas:
// 1) aqui, pra nem disparar a query se o papel não pode "ver" o módulo;
// 2) no banco, via policy "*_select_papel" (ver migration_permissoes_por_cargo.sql),
//    que é quem realmente decide.

const LIMITE = 5

function escapeIlike(texto) {
  // Evita que % ou _ do texto digitado virem coringa da query.
  return texto.replace(/[%_]/g, (c) => `\\${c}`)
}

function ehNumerico(texto) {
  return /^\d+$/.test(texto)
}

async function buscarProdutos(termoLike) {
  const { data, error } = await supabase
    .from("produtos")
    .select("id, nome, modelo")
    .or(`nome.ilike.${termoLike},modelo.ilike.${termoLike}`)
    .limit(LIMITE)
  if (error) return []
  return (data ?? []).map((p) => ({
    id: `produto-${p.id}`,
    tipo: "produtos",
    titulo: p.nome,
    subtitulo: p.modelo || null,
    href: `/produtos?q=${encodeURIComponent(p.nome)}`,
  }))
}

async function buscarClientes(termoLike) {
  const { data, error } = await supabase
    .from("clientes")
    .select("id, nome, telefone")
    .or(`nome.ilike.${termoLike},telefone.ilike.${termoLike}`)
    .limit(LIMITE)
  if (error) return []
  return (data ?? []).map((c) => ({
    id: `cliente-${c.id}`,
    tipo: "clientes",
    titulo: c.nome,
    subtitulo: c.telefone || null,
    href: `/clientes/${c.id}`,
  }))
}

async function buscarVendas(termo, termoLike) {
  // vendas não guarda o nome do cliente na própria linha (é normalizado
  // via cliente_id), então primeiro acha quais clientes batem com o termo
  // — mesmo padrão que vendaParaFront() já usa em vendas.jsx (join feito
  // em JS, não no Postgrest).
  const { data: clientesMatch } = await supabase.from("clientes").select("id, nome").ilike("nome", termoLike).limit(20)
  const idsClientes = (clientesMatch ?? []).map((c) => c.id)
  const numero = ehNumerico(termo) ? Number(termo) : null

  const condicoes = []
  if (idsClientes.length > 0) condicoes.push(`cliente_id.in.(${idsClientes.join(",")})`)
  if (numero !== null) condicoes.push(`id.eq.${numero}`)
  if (condicoes.length === 0) return []

  const { data, error } = await supabase
    .from("vendas")
    .select("id, cliente_id, total, criado_em")
    .or(condicoes.join(","))
    .order("criado_em", { ascending: false })
    .limit(LIMITE)
  if (error || !data) return []

  const nomesConhecidos = new Map((clientesMatch ?? []).map((c) => [c.id, c.nome]))
  const idsFaltando = [...new Set(data.map((v) => v.cliente_id).filter((id) => id && !nomesConhecidos.has(id)))]
  if (idsFaltando.length > 0) {
    const { data: extras } = await supabase.from("clientes").select("id, nome").in("id", idsFaltando)
    for (const c of extras ?? []) nomesConhecidos.set(c.id, c.nome)
  }

  return data.map((v) => {
    const nomeCliente = nomesConhecidos.get(v.cliente_id) ?? "Cliente removido"
    return {
      id: `venda-${v.id}`,
      tipo: "vendas",
      titulo: `Venda #${v.id} — ${nomeCliente}`,
      subtitulo: `R$ ${Number(v.total).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`,
      href: `/vendas?q=${encodeURIComponent(nomeCliente)}`,
    }
  })
}

async function buscarCompras(termo, termoLike) {
  const numero = ehNumerico(termo) ? Number(termo) : null
  const condicoes = [`produto_nome.ilike.${termoLike}`, `fornecedor.ilike.${termoLike}`]
  if (numero !== null) condicoes.push(`id.eq.${numero}`)

  const { data, error } = await supabase
    .from("compras")
    .select("id, produto_nome, fornecedor, total, criado_em")
    .or(condicoes.join(","))
    .order("criado_em", { ascending: false })
    .limit(LIMITE)
  if (error) return []
  return (data ?? []).map((c) => ({
    id: `compra-${c.id}`,
    tipo: "compras",
    titulo: c.produto_nome,
    subtitulo: c.fornecedor ? `${c.fornecedor} · R$ ${Number(c.total).toLocaleString("pt-BR")}` : null,
    href: `/compras?q=${encodeURIComponent(c.fornecedor || c.produto_nome)}`,
  }))
}

async function buscarOrdensServico(termo, termoLike) {
  const numero = ehNumerico(termo) ? Number(termo) : null
  const condicoes = [`cliente_nome.ilike.${termoLike}`]
  if (numero !== null) condicoes.push(`id.eq.${numero}`)

  const { data, error } = await supabase
    .from("ordens_servico")
    .select("id, cliente_nome, aparelho, status")
    .or(condicoes.join(","))
    .order("criado_em", { ascending: false })
    .limit(LIMITE)
  if (error) return []
  return (data ?? []).map((o) => ({
    id: `os-${o.id}`,
    tipo: "assistencia",
    titulo: `OS #${o.id} — ${o.cliente_nome}`,
    subtitulo: [o.aparelho, o.status].filter(Boolean).join(" · ") || null,
    href: `/assistencia?q=${encodeURIComponent(o.cliente_nome)}`,
  }))
}

function buscarPaginas(termo, papel) {
  const termoNormalizado = termo.toLowerCase()
  return NAV_ITEMS_FLAT.filter(
    (item) => temPermissao(papel, item.modulo, "ver") && (!item.papeis || item.papeis.includes(papel)) && item.title.toLowerCase().includes(termoNormalizado)
  )
    .slice(0, LIMITE)
    .map((item) => ({
      id: `pagina-${item.url}`,
      tipo: "paginas",
      titulo: item.title,
      subtitulo: null,
      href: item.url,
      icon: item.icon,
    }))
}

// Categorias na ordem em que devem aparecer no resultado.
export const CATEGORIAS_BUSCA = [
  { chave: "produtos", label: "Produtos" },
  { chave: "clientes", label: "Clientes" },
  { chave: "vendas", label: "Vendas" },
  { chave: "compras", label: "Compras" },
  { chave: "assistencia", label: "Assistência" },
  { chave: "paginas", label: "Navegação" },
]

export const TAMANHO_MINIMO_BUSCA = 2

// papel: papel do operador logado (Dono/Gerente/Caixa/Estoquista/Funcionário).
// Cada categoria só é consultada se o papel tiver permissão de "ver" o
// módulo correspondente — nem chega a sair uma query pro banco senão.
export async function buscarGlobal(termoOriginal, papel) {
  const termo = termoOriginal.trim()
  if (termo.length < TAMANHO_MINIMO_BUSCA) {
    return { produtos: [], clientes: [], vendas: [], compras: [], assistencia: [], paginas: [] }
  }
  const termoLike = `%${escapeIlike(termo)}%`

  const [produtos, clientes, vendas, compras, assistencia] = await Promise.all([
    temPermissao(papel, MODULOS.PRODUTOS, "ver") ? buscarProdutos(termoLike) : Promise.resolve([]),
    temPermissao(papel, MODULOS.CLIENTES, "ver") ? buscarClientes(termoLike) : Promise.resolve([]),
    temPermissao(papel, MODULOS.VENDAS, "ver") ? buscarVendas(termo, termoLike) : Promise.resolve([]),
    temPermissao(papel, MODULOS.COMPRAS, "ver") ? buscarCompras(termo, termoLike) : Promise.resolve([]),
    temPermissao(papel, MODULOS.ASSISTENCIA, "ver") ? buscarOrdensServico(termo, termoLike) : Promise.resolve([]),
  ])

  const paginas = buscarPaginas(termo, papel)

  return { produtos, clientes, vendas, compras, assistencia, paginas }
}
