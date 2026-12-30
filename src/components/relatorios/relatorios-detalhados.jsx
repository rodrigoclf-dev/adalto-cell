// Relatórios detalhados (estilo Olist): lista de relatórios à esquerda, o
// relatório escolhido à direita com filtro de período, resumo, tabela,
// imprimir e exportar pro Excel (CSV). Só LÊ dados — não muda nada no banco.
import { useEffect, useMemo, useState } from "react"
import {
  BarChart3,
  CalendarRange,
  CreditCard,
  Download,
  FolderTree,
  PackageX,
  Printer,
  Clock,
  Trophy,
  Undo2,
  UserCog,
  Users,
  Wrench,
  BadgeDollarSign,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { supabase } from "@/lib/supabase"
import { useOperador } from "@/contexts/operador-context"
import { useCustoVisibility } from "@/contexts/custo-visibility"
import { podeVerCustoLucro } from "@/lib/permissoes"
import { NOMES_FORMA } from "@/lib/caixa"

// ---------------- datas ----------------
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`

function periodoDoPreset(preset) {
  const hoje = new Date()
  const y = hoje.getFullYear()
  const m = hoje.getMonth()
  const menos = (dias) => { const d = new Date(); d.setDate(d.getDate() - dias); return d }
  switch (preset) {
    case "hoje": return [iso(hoje), iso(hoje)]
    case "7d": return [iso(menos(6)), iso(hoje)]
    case "30d": return [iso(menos(29)), iso(hoje)]
    case "mes": return [iso(new Date(y, m, 1)), iso(hoje)]
    case "mesPassado": return [iso(new Date(y, m - 1, 1)), iso(new Date(y, m, 0))]
    case "90d": return [iso(menos(89)), iso(hoje)]
    case "ano": return [iso(new Date(y, 0, 1)), iso(hoje)]
    default: return null
  }
}

const PRESETS = [
  ["hoje", "Hoje"],
  ["7d", "7 dias"],
  ["30d", "30 dias"],
  ["mes", "Este mês"],
  ["mesPassado", "Mês passado"],
  ["90d", "90 dias"],
  ["ano", "Este ano"],
]

const DIAS_SEMANA = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"]

// ---------------- formatação ----------------
const moeda = (v) => (Number(v) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })
const num = (v) => (Number(v) || 0).toLocaleString("pt-BR")
const pct = (v) => `${(Number(v) || 0).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`
const dataBR = (s) => new Date(s.length === 10 ? s + "T00:00:00" : s).toLocaleDateString("pt-BR")

function formatar(valor, tipo) {
  if (tipo === "moeda") return moeda(valor)
  if (tipo === "num") return num(valor)
  if (tipo === "pct") return pct(valor)
  return valor ?? ""
}

// ---------------- catálogo ----------------
const CATALOGO = [
  { grupo: "Vendas", itens: [
    { id: "periodo", titulo: "Vendas por período", icon: CalendarRange, desc: "Quanto vendeu em cada dia, semana ou mês." },
    { id: "abc", titulo: "Produtos mais vendidos (curva ABC)", icon: Trophy, desc: "Ranking dos produtos. A = os que fazem 80% do faturamento." },
    { id: "categoria", titulo: "Vendas por categoria", icon: FolderTree, desc: "Faturamento de cada categoria de produto." },
    { id: "vendedor", titulo: "Vendas por vendedor", icon: UserCog, desc: "Quanto cada pessoa da equipe vendeu." },
    { id: "pagamento", titulo: "Vendas por forma de pagamento", icon: CreditCard, desc: "Dinheiro, Pix, cartão..." },
    { id: "cliente", titulo: "Vendas por cliente", icon: Users, desc: "Os clientes que mais compraram." },
    { id: "horario", titulo: "Vendas por dia da semana e hora", icon: Clock, desc: "Os dias e horários de mais movimento." },
    { id: "devolucoes", titulo: "Devoluções e cancelamentos", icon: Undo2, desc: "O que voltou e por quê." },
  ]},
  { grupo: "Estoque", itens: [
    { id: "parados", titulo: "Produtos parados", icon: PackageX, desc: "Têm estoque mas não venderam nada no período." },
    { id: "lucroProduto", titulo: "Lucro por produto", icon: BadgeDollarSign, desc: "Quanto cada produto deu de lucro.", soDono: true },
  ]},
  { grupo: "Serviços", itens: [
    { id: "tecnico", titulo: "Consertos por técnico", icon: Wrench, desc: "OS entregues e quanto cada técnico faturou." },
  ]},
]

// ---------------- busca no banco (paginado, sem limite de 1000) ----------------
async function buscarTudo(montar) {
  const tam = 1000
  let de = 0
  const tudo = []
  for (;;) {
    const { data, error } = await montar().range(de, de + tam - 1)
    if (error) return { data: null, error }
    tudo.push(...data)
    if (data.length < tam) break
    de += tam
  }
  return { data: tudo, error: null }
}

export function RelatoriosDetalhados() {
  const { operador, equipe = [] } = useOperador()
  const { custoVisivel } = useCustoVisibility()
  const veCusto = podeVerCustoLucro(operador?.papel) && custoVisivel

  const [relId, setRelId] = useState("periodo")
  const [preset, setPreset] = useState("mes")
  const [inicio, setInicio] = useState(() => periodoDoPreset("mes")[0])
  const [fim, setFim] = useState(() => periodoDoPreset("mes")[1])
  const [agrupar, setAgrupar] = useState("dia")
  const [dados, setDados] = useState(null)
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState(null)

  function escolherPreset(p) {
    setPreset(p)
    const r = periodoDoPreset(p)
    if (r) { setInicio(r[0]); setFim(r[1]) }
  }

  useEffect(() => {
    if (!inicio || !fim) return
    let cancelado = false
    async function carregar() {
      setCarregando(true)
      const de = new Date(inicio + "T00:00:00").toISOString()
      const ate = new Date(fim + "T23:59:59.999").toISOString()
      const [vendasRes, produtosRes, clientesRes, osRes, devRes] = await Promise.all([
        buscarTudo(() => supabase.from("vendas")
          .select("id, cliente_id, total, total_original, desconto, criado_em, forma_pagamento, situacao, vendedor_id, venda_itens(produto_id, nome_produto, preco_unitario, quantidade, custo_unitario)")
          .gte("criado_em", de).lte("criado_em", ate).order("id")),
        buscarTudo(() => supabase.from("produtos").select("id, nome, modelo, categoria, preco, preco_custo, estoque").order("id")),
        buscarTudo(() => supabase.from("clientes").select("id, nome").order("id")),
        buscarTudo(() => supabase.from("ordens_servico")
          .select("id, status, valor_final, valor_orcado, tecnico_id, entregue_em, criado_em, os_origem_id")
          .order("id")),
        buscarTudo(() => supabase.from("devolucoes").select("id, venda_id, valor, motivo, forma_estorno, cancelamento, itens, criado_em")
          .gte("criado_em", de).lte("criado_em", ate).order("id")),
      ])
      if (cancelado) return
      const e = vendasRes.error || produtosRes.error || clientesRes.error || osRes.error || devRes.error
      if (e) { setErro(e.message); setCarregando(false); return }
      setErro(null)
      setDados({
        vendas: vendasRes.data.filter((v) => v.situacao !== "cancelada"),
        produtos: produtosRes.data,
        clientes: new Map(clientesRes.data.map((c) => [c.id, c.nome])),
        os: osRes.data,
        devolucoes: devRes.data,
        de, ate,
      })
      setCarregando(false)
    }
    carregar()
    return () => { cancelado = true }
  }, [inicio, fim])

  const nomeEquipe = useMemo(() => new Map(equipe.map((m) => [m.usuario_id, m.nome_exibicao || "Sem nome"])), [equipe])
  const relAtual = CATALOGO.flatMap((g) => g.itens).find((r) => r.id === relId)

  // Monta o relatório escolhido: { cards: [{label, valor, tipo}], colunas: [{key, label, tipo, alinhar}], linhas: [] , nota }
  const rel = useMemo(() => {
    if (!dados) return null
    const { vendas, produtos } = dados
    const prodMap = new Map(produtos.map((p) => [p.id, p]))
    const faturamento = vendas.reduce((s, v) => s + Number(v.total || 0), 0)
    const itensDe = (v) => v.venda_itens ?? []

    switch (relId) {
      case "periodo": {
        const mapa = new Map()
        for (const v of vendas) {
          const d = new Date(v.criado_em)
          let chave, rotulo
          if (agrupar === "mes") {
            chave = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`
            rotulo = d.toLocaleDateString("pt-BR", { month: "long", year: "numeric" })
          } else if (agrupar === "semana") {
            const seg = new Date(d); seg.setHours(0, 0, 0, 0); seg.setDate(seg.getDate() - ((seg.getDay() + 6) % 7))
            chave = iso(seg)
            rotulo = `Semana de ${seg.toLocaleDateString("pt-BR")}`
          } else {
            chave = iso(d)
            rotulo = d.toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit", year: "numeric" })
          }
          const r = mapa.get(chave) ?? { chave, rotulo, qtd: 0, itens: 0, total: 0, desconto: 0 }
          r.qtd += 1
          r.itens += itensDe(v).reduce((s, i) => s + (i.quantidade || 0), 0)
          r.total += Number(v.total || 0)
          r.desconto += Number(v.desconto || 0)
          mapa.set(chave, r)
        }
        const linhas = [...mapa.values()].sort((a, b) => a.chave.localeCompare(b.chave)).map((r) => ({ ...r, ticket: r.qtd ? r.total / r.qtd : 0 }))
        const melhor = linhas.reduce((m, r) => (!m || r.total > m.total ? r : m), null)
        return {
          cards: [
            { label: "Faturamento", valor: faturamento, tipo: "moeda" },
            { label: "Vendas", valor: vendas.length, tipo: "num" },
            { label: "Ticket médio", valor: vendas.length ? faturamento / vendas.length : 0, tipo: "moeda" },
            { label: "Melhor " + (agrupar === "mes" ? "mês" : agrupar === "semana" ? "semana" : "dia"), valor: melhor ? melhor.rotulo : "—" },
          ],
          colunas: [
            { key: "rotulo", label: agrupar === "mes" ? "Mês" : agrupar === "semana" ? "Semana" : "Dia" },
            { key: "qtd", label: "Vendas", tipo: "num" },
            { key: "itens", label: "Itens", tipo: "num" },
            { key: "desconto", label: "Descontos", tipo: "moeda" },
            { key: "ticket", label: "Ticket médio", tipo: "moeda" },
            { key: "total", label: "Faturamento", tipo: "moeda" },
          ],
          linhas,
          barra: "total",
        }
      }

      case "abc":
      case "lucroProduto": {
        const mapa = new Map()
        for (const v of vendas) for (const i of itensDe(v)) {
          const chave = i.produto_id ? `p${i.produto_id}` : `n${i.nome_produto}`
          const p = i.produto_id ? prodMap.get(i.produto_id) : null
          const r = mapa.get(chave) ?? { nome: p ? (p.modelo ? `${p.nome} · ${p.modelo}` : p.nome) : i.nome_produto, categoria: p?.categoria ?? (i.produto_id ? "—" : "Serviço/avulso"), qtd: 0, total: 0, custo: 0 }
          r.qtd += i.quantidade || 0
          r.total += (Number(i.preco_unitario) || 0) * (i.quantidade || 0)
          r.custo += (Number(i.custo_unitario) || 0) * (i.quantidade || 0)
          mapa.set(chave, r)
        }
        const somaTotal = [...mapa.values()].reduce((s, r) => s + r.total, 0)
        if (relId === "lucroProduto") {
          const linhas = [...mapa.values()].map((r) => ({ ...r, lucro: r.total - r.custo, margem: r.total ? ((r.total - r.custo) / r.total) * 100 : 0 })).sort((a, b) => b.lucro - a.lucro)
          const lucro = linhas.reduce((s, r) => s + r.lucro, 0)
          return {
            cards: [
              { label: "Vendido em itens", valor: somaTotal, tipo: "moeda" },
              { label: "Custo", valor: somaTotal - lucro, tipo: "moeda" },
              { label: "Lucro bruto", valor: lucro, tipo: "moeda" },
              { label: "Margem média", valor: somaTotal ? (lucro / somaTotal) * 100 : 0, tipo: "pct" },
            ],
            colunas: [
              { key: "nome", label: "Produto" },
              { key: "qtd", label: "Qtd", tipo: "num" },
              { key: "total", label: "Vendido", tipo: "moeda" },
              { key: "custo", label: "Custo", tipo: "moeda" },
              { key: "lucro", label: "Lucro", tipo: "moeda" },
              { key: "margem", label: "Margem", tipo: "pct" },
            ],
            linhas,
            barra: "lucro",
            nota: "Custo = custo gravado na hora da venda. Itens sem custo cadastrado aparecem com lucro total.",
          }
        }
        let acum = 0
        const linhas = [...mapa.values()].sort((a, b) => b.total - a.total).map((r, idx) => {
          acum += r.total
          const acumPct = somaTotal ? (acum / somaTotal) * 100 : 0
          const classe = acumPct - (somaTotal ? (r.total / somaTotal) * 100 : 0) < 80 ? "A" : acumPct - (somaTotal ? (r.total / somaTotal) * 100 : 0) < 95 ? "B" : "C"
          return { pos: idx + 1, ...r, part: somaTotal ? (r.total / somaTotal) * 100 : 0, acumPct, classe, lucro: r.total - r.custo }
        })
        const conta = (c) => linhas.filter((l) => l.classe === c).length
        return {
          cards: [
            { label: "Produtos diferentes", valor: linhas.length, tipo: "num" },
            { label: "Classe A (80% do faturamento)", valor: `${conta("A")} produtos` },
            { label: "Classe B", valor: `${conta("B")} produtos` },
            { label: "Classe C", valor: `${conta("C")} produtos` },
          ],
          colunas: [
            { key: "pos", label: "#", tipo: "num" },
            { key: "nome", label: "Produto" },
            { key: "categoria", label: "Categoria" },
            { key: "qtd", label: "Qtd", tipo: "num" },
            { key: "total", label: "Faturamento", tipo: "moeda" },
            ...(veCusto ? [{ key: "lucro", label: "Lucro", tipo: "moeda" }] : []),
            { key: "part", label: "% do total", tipo: "pct" },
            { key: "acumPct", label: "% acumulado", tipo: "pct" },
            { key: "classe", label: "Classe", alinhar: "centro", selo: true },
          ],
          linhas,
          barra: "total",
          nota: "Valores pelo preço de cada item (antes do desconto da venda inteira).",
        }
      }

      case "categoria": {
        const mapa = new Map()
        for (const v of vendas) for (const i of itensDe(v)) {
          const p = i.produto_id ? prodMap.get(i.produto_id) : null
          const cat = p?.categoria || (i.produto_id ? "Sem categoria" : "Serviços e consertos")
          const r = mapa.get(cat) ?? { categoria: cat, qtd: 0, total: 0, custo: 0 }
          r.qtd += i.quantidade || 0
          r.total += (Number(i.preco_unitario) || 0) * (i.quantidade || 0)
          r.custo += (Number(i.custo_unitario) || 0) * (i.quantidade || 0)
          mapa.set(cat, r)
        }
        const soma = [...mapa.values()].reduce((s, r) => s + r.total, 0)
        const linhas = [...mapa.values()].sort((a, b) => b.total - a.total).map((r) => ({ ...r, part: soma ? (r.total / soma) * 100 : 0, lucro: r.total - r.custo, margem: r.total ? ((r.total - r.custo) / r.total) * 100 : 0 }))
        return {
          cards: [
            { label: "Categorias com venda", valor: linhas.length, tipo: "num" },
            { label: "Vendido em itens", valor: soma, tipo: "moeda" },
            { label: "Categoria campeã", valor: linhas[0]?.categoria ?? "—" },
          ],
          colunas: [
            { key: "categoria", label: "Categoria" },
            { key: "qtd", label: "Itens", tipo: "num" },
            { key: "total", label: "Faturamento", tipo: "moeda" },
            ...(veCusto ? [{ key: "lucro", label: "Lucro", tipo: "moeda" }, { key: "margem", label: "Margem", tipo: "pct" }] : []),
            { key: "part", label: "% do total", tipo: "pct" },
          ],
          linhas,
          barra: "total",
        }
      }

      case "vendedor": {
        const mapa = new Map()
        for (const v of vendas) {
          const chave = v.vendedor_id ?? "sem"
          const r = mapa.get(chave) ?? { nome: v.vendedor_id ? nomeEquipe.get(v.vendedor_id) ?? "Ex-funcionário" : "Não informado", qtd: 0, total: 0, desconto: 0 }
          r.qtd += 1
          r.total += Number(v.total || 0)
          r.desconto += Number(v.desconto || 0)
          mapa.set(chave, r)
        }
        const linhas = [...mapa.values()].sort((a, b) => b.total - a.total).map((r) => ({ ...r, ticket: r.qtd ? r.total / r.qtd : 0, part: faturamento ? (r.total / faturamento) * 100 : 0 }))
        return {
          cards: [
            { label: "Faturamento", valor: faturamento, tipo: "moeda" },
            { label: "Vendedores", valor: linhas.filter((l) => l.nome !== "Não informado").length, tipo: "num" },
            { label: "Quem mais vendeu", valor: linhas.find((l) => l.nome !== "Não informado")?.nome ?? "—" },
          ],
          colunas: [
            { key: "nome", label: "Vendedor" },
            { key: "qtd", label: "Vendas", tipo: "num" },
            { key: "desconto", label: "Descontos dados", tipo: "moeda" },
            { key: "ticket", label: "Ticket médio", tipo: "moeda" },
            { key: "total", label: "Faturamento", tipo: "moeda" },
            { key: "part", label: "% do total", tipo: "pct" },
          ],
          linhas,
          barra: "total",
          nota: "\"Não informado\" = vendas antigas, feitas antes de existir o campo de vendedor.",
        }
      }

      case "pagamento": {
        const mapa = new Map()
        for (const v of vendas) {
          const chave = v.forma_pagamento || "outro"
          const r = mapa.get(chave) ?? { forma: NOMES_FORMA[chave] ?? chave, qtd: 0, total: 0 }
          r.qtd += 1
          r.total += Number(v.total || 0)
          mapa.set(chave, r)
        }
        const linhas = [...mapa.values()].sort((a, b) => b.total - a.total).map((r) => ({ ...r, ticket: r.qtd ? r.total / r.qtd : 0, part: faturamento ? (r.total / faturamento) * 100 : 0 }))
        return {
          cards: [
            { label: "Faturamento", valor: faturamento, tipo: "moeda" },
            { label: "Forma mais usada", valor: linhas[0]?.forma ?? "—" },
          ],
          colunas: [
            { key: "forma", label: "Forma de pagamento" },
            { key: "qtd", label: "Vendas", tipo: "num" },
            { key: "ticket", label: "Ticket médio", tipo: "moeda" },
            { key: "total", label: "Total", tipo: "moeda" },
            { key: "part", label: "% do total", tipo: "pct" },
          ],
          linhas,
          barra: "total",
        }
      }

      case "cliente": {
        const mapa = new Map()
        for (const v of vendas) {
          const chave = v.cliente_id ?? "sem"
          const r = mapa.get(chave) ?? { nome: dados.clientes.get(v.cliente_id) ?? "Sem cliente", qtd: 0, total: 0, ultima: v.criado_em }
          r.qtd += 1
          r.total += Number(v.total || 0)
          if (v.criado_em > r.ultima) r.ultima = v.criado_em
          mapa.set(chave, r)
        }
        const linhas = [...mapa.values()].sort((a, b) => b.total - a.total).map((r, idx) => ({ pos: idx + 1, ...r, ticket: r.qtd ? r.total / r.qtd : 0, ultimaTxt: dataBR(r.ultima), part: faturamento ? (r.total / faturamento) * 100 : 0 }))
        return {
          cards: [
            { label: "Clientes que compraram", valor: linhas.length, tipo: "num" },
            { label: "Faturamento", valor: faturamento, tipo: "moeda" },
            { label: "Compraram mais de 1 vez", valor: linhas.filter((l) => l.qtd > 1).length, tipo: "num" },
          ],
          colunas: [
            { key: "pos", label: "#", tipo: "num" },
            { key: "nome", label: "Cliente" },
            { key: "qtd", label: "Compras", tipo: "num" },
            { key: "ticket", label: "Ticket médio", tipo: "moeda" },
            { key: "ultimaTxt", label: "Última compra" },
            { key: "total", label: "Total", tipo: "moeda" },
            { key: "part", label: "% do total", tipo: "pct" },
          ],
          linhas,
          barra: "total",
        }
      }

      case "horario": {
        const dias = DIAS_SEMANA.map((nome, i) => ({ nome, i, qtd: 0, total: 0 }))
        const horas = Array.from({ length: 24 }, (_, h) => ({ h, qtd: 0, total: 0 }))
        for (const v of vendas) {
          const d = new Date(v.criado_em)
          dias[d.getDay()].qtd += 1
          dias[d.getDay()].total += Number(v.total || 0)
          horas[d.getHours()].qtd += 1
          horas[d.getHours()].total += Number(v.total || 0)
        }
        const linhasHora = horas.filter((h) => h.qtd > 0).map((h) => ({ rotulo: `${String(h.h).padStart(2, "0")}h às ${String(h.h + 1).padStart(2, "0")}h`, qtd: h.qtd, total: h.total, ticket: h.total / h.qtd }))
        const linhasDia = [...dias.slice(1), dias[0]].map((d) => ({ rotulo: d.nome, qtd: d.qtd, total: d.total, ticket: d.qtd ? d.total / d.qtd : 0 }))
        const picoDia = linhasDia.reduce((m, r) => (r.total > (m?.total ?? -1) ? r : m), null)
        const picoHora = linhasHora.reduce((m, r) => (r.qtd > (m?.qtd ?? -1) ? r : m), null)
        return {
          cards: [
            { label: "Dia mais forte", valor: picoDia?.qtd ? picoDia.rotulo : "—" },
            { label: "Horário de mais vendas", valor: picoHora?.rotulo ?? "—" },
            { label: "Vendas", valor: vendas.length, tipo: "num" },
          ],
          colunas: [
            { key: "rotulo", label: "Dia / horário" },
            { key: "qtd", label: "Vendas", tipo: "num" },
            { key: "ticket", label: "Ticket médio", tipo: "moeda" },
            { key: "total", label: "Faturamento", tipo: "moeda" },
          ],
          linhas: [{ secao: "Por dia da semana" }, ...linhasDia, { secao: "Por horário" }, ...linhasHora],
          barra: "total",
        }
      }

      case "devolucoes": {
        const linhas = dados.devolucoes
          .slice()
          .sort((a, b) => b.criado_em.localeCompare(a.criado_em))
          .map((d) => ({
            data: dataBR(d.criado_em),
            venda: `#${d.venda_id}`,
            tipo: d.cancelamento ? "Cancelamento" : "Devolução",
            itens: (Array.isArray(d.itens) ? d.itens : []).map((i) => `${i.quantidade ?? 1}x ${i.nome ?? i.nome_produto ?? "item"}`).join(", ") || "—",
            motivo: d.motivo || "—",
            estorno: NOMES_FORMA[d.forma_estorno] ?? d.forma_estorno ?? "—",
            valor: Number(d.valor || 0),
          }))
        const total = linhas.reduce((s, l) => s + l.valor, 0)
        return {
          cards: [
            { label: "Devolvido / cancelado", valor: total, tipo: "moeda" },
            { label: "Quantidade", valor: linhas.length, tipo: "num" },
            { label: "% do faturamento", valor: faturamento ? (total / faturamento) * 100 : 0, tipo: "pct" },
          ],
          colunas: [
            { key: "data", label: "Data" },
            { key: "venda", label: "Venda" },
            { key: "tipo", label: "Tipo" },
            { key: "itens", label: "Itens" },
            { key: "motivo", label: "Motivo" },
            { key: "estorno", label: "Estorno" },
            { key: "valor", label: "Valor", tipo: "moeda" },
          ],
          linhas,
        }
      }

      case "parados": {
        const vendidos = new Set()
        for (const v of vendas) for (const i of itensDe(v)) if (i.produto_id) vendidos.add(i.produto_id)
        const linhas = produtos
          .filter((p) => (p.estoque ?? 0) > 0 && !vendidos.has(p.id))
          .map((p) => ({
            nome: p.modelo ? `${p.nome} · ${p.modelo}` : p.nome,
            categoria: p.categoria || "—",
            estoque: p.estoque,
            preco: Number(p.preco) || 0,
            custo: Number(p.preco_custo) || 0,
            valorVenda: (Number(p.preco) || 0) * p.estoque,
            valorCusto: (Number(p.preco_custo) || 0) * p.estoque,
          }))
          .sort((a, b) => (veCusto ? b.valorCusto - a.valorCusto : b.valorVenda - a.valorVenda))
        return {
          cards: [
            { label: "Produtos parados", valor: linhas.length, tipo: "num" },
            { label: "Unidades paradas", valor: linhas.reduce((s, l) => s + l.estoque, 0), tipo: "num" },
            veCusto
              ? { label: "Dinheiro parado (custo)", valor: linhas.reduce((s, l) => s + l.valorCusto, 0), tipo: "moeda" }
              : { label: "Valor de venda parado", valor: linhas.reduce((s, l) => s + l.valorVenda, 0), tipo: "moeda" },
          ],
          colunas: [
            { key: "nome", label: "Produto" },
            { key: "categoria", label: "Categoria" },
            { key: "estoque", label: "Estoque", tipo: "num" },
            { key: "preco", label: "Preço", tipo: "moeda" },
            ...(veCusto ? [{ key: "valorCusto", label: "Parado (custo)", tipo: "moeda" }] : []),
            { key: "valorVenda", label: "Parado (venda)", tipo: "moeda" },
          ],
          linhas,
          barra: veCusto ? "valorCusto" : "valorVenda",
          nota: "Dica: faça uma promoção ou um combo com esses produtos pra girar o estoque.",
        }
      }

      case "tecnico": {
        const de = dados.de, ate = dados.ate
        const entregues = dados.os.filter((o) => o.status === "Entregue" && o.entregue_em && o.entregue_em >= de && o.entregue_em <= ate)
        const abertas = dados.os.filter((o) => o.status !== "Entregue" && o.status !== "Cancelado")
        const mapa = new Map()
        for (const o of entregues) {
          const chave = o.tecnico_id ?? "sem"
          const r = mapa.get(chave) ?? { nome: o.tecnico_id ? nomeEquipe.get(o.tecnico_id) ?? "Ex-funcionário" : "Sem técnico", qtd: 0, total: 0, dias: 0, garantias: 0, abertas: 0 }
          r.qtd += 1
          r.total += Number(o.valor_final || 0)
          r.dias += Math.max(0, (new Date(o.entregue_em) - new Date(o.criado_em)) / 86400000)
          if (o.os_origem_id) r.garantias += 1
          mapa.set(chave, r)
        }
        for (const o of abertas) {
          const chave = o.tecnico_id ?? "sem"
          const r = mapa.get(chave) ?? { nome: o.tecnico_id ? nomeEquipe.get(o.tecnico_id) ?? "Ex-funcionário" : "Sem técnico", qtd: 0, total: 0, dias: 0, garantias: 0, abertas: 0 }
          r.abertas += 1
          mapa.set(chave, r)
        }
        const linhas = [...mapa.values()].sort((a, b) => b.total - a.total).map((r) => ({ ...r, ticket: r.qtd ? r.total / r.qtd : 0, prazo: r.qtd ? `${(r.dias / r.qtd).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} dias` : "—" }))
        const total = entregues.reduce((s, o) => s + Number(o.valor_final || 0), 0)
        return {
          cards: [
            { label: "Consertos entregues", valor: entregues.length, tipo: "num" },
            { label: "Faturado em consertos", valor: total, tipo: "moeda" },
            { label: "Ticket médio", valor: entregues.length ? total / entregues.length : 0, tipo: "moeda" },
            { label: "Na bancada agora", valor: abertas.length, tipo: "num" },
          ],
          colunas: [
            { key: "nome", label: "Técnico" },
            { key: "qtd", label: "Entregues", tipo: "num" },
            { key: "abertas", label: "Na bancada", tipo: "num" },
            { key: "prazo", label: "Tempo médio" },
            { key: "garantias", label: "Retornos em garantia", tipo: "num" },
            { key: "ticket", label: "Ticket médio", tipo: "moeda" },
            { key: "total", label: "Faturado", tipo: "moeda" },
          ],
          linhas,
          barra: "total",
          nota: "\"Sem técnico\" = OS antigas ou sem técnico escolhido. Dá pra escolher o técnico editando a OS.",
        }
      }
      default:
        return null
    }
  }, [dados, relId, agrupar, nomeEquipe, veCusto])

  const linhasDados = rel?.linhas?.filter((l) => !l.secao) ?? []
  const maxBarra = rel?.barra ? Math.max(0, ...linhasDados.map((l) => Number(l[rel.barra]) || 0)) : 0
  const textoPeriodo = `${dataBR(inicio)} a ${dataBR(fim)}`

  function exportarCsv() {
    if (!rel) return
    const esc = (v) => {
      const s = String(v ?? "")
      return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
    }
    const valorCsv = (v, tipo) =>
      tipo === "moeda" || tipo === "pct" ? (Number(v) || 0).toFixed(2).replace(".", ",") : v
    const linhas = [
      rel.colunas.map((c) => esc(c.label)).join(";"),
      ...rel.linhas.map((l) => (l.secao ? esc(l.secao) : rel.colunas.map((c) => esc(valorCsv(l[c.key], c.tipo))).join(";"))),
    ]
    const blob = new Blob(["\ufeff" + linhas.join("\r\n")], { type: "text/csv;charset=utf-8" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `${relAtual.titulo.replace(/[^\w\sÀ-ú-]/g, "").trim().replace(/\s+/g, "-").toLowerCase()}_${inicio}_${fim}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  function imprimir() {
    if (!rel) return
    const escHtml = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c])
    const cards = rel.cards.map((c) => `<div class="c"><small>${escHtml(c.label)}</small><b>${escHtml(formatar(c.valor, c.tipo))}</b></div>`).join("")
    const cab = rel.colunas.map((c) => `<th class="${c.tipo ? "n" : ""}">${escHtml(c.label)}</th>`).join("")
    const corpo = rel.linhas
      .map((l) => (l.secao ? `<tr><td colspan="${rel.colunas.length}" class="s">${escHtml(l.secao)}</td></tr>` : `<tr>${rel.colunas.map((c) => `<td class="${c.tipo ? "n" : ""}">${escHtml(formatar(l[c.key], c.tipo))}</td>`).join("")}</tr>`))
      .join("")
    const w = window.open("", "_blank")
    if (!w) { alert("O navegador bloqueou a janela de impressão. Libere os pop-ups."); return }
    w.document.write(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${escHtml(relAtual.titulo)}</title>
<style>body{font:12px Segoe UI,Arial,sans-serif;color:#111;margin:24px}h1{font-size:18px;margin:0}p{color:#555;margin:4px 0 14px}
.cs{display:flex;gap:10px;margin-bottom:14px;flex-wrap:wrap}.c{border:1px solid #ccc;border-radius:4px;padding:8px 12px}.c small{display:block;color:#666}.c b{font-size:14px}
table{width:100%;border-collapse:collapse}th,td{border-bottom:1px solid #ddd;padding:5px 6px;text-align:left}th{background:#f1f1f1}.n{text-align:right}.s{font-weight:bold;background:#fafafa}
small.r{display:block;margin-top:12px;color:#777}</style></head><body>
<h1>${escHtml(relAtual.titulo)}</h1><p>Período: ${escHtml(textoPeriodo)}</p><div class="cs">${cards}</div>
<table><thead><tr>${cab}</tr></thead><tbody>${corpo}</tbody></table>
${rel.nota ? `<small class="r">${escHtml(rel.nota)}</small>` : ""}
<script>window.onload=function(){window.print()}<\/script></body></html>`)
    w.document.close()
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[250px_minmax(0,1fr)]">
      {/* Lista de relatórios */}
      <nav aria-label="Relatórios" className="h-fit rounded-md border border-border bg-card p-2 lg:sticky lg:top-20">
        {CATALOGO.map((g) => (
          <div key={g.grupo} className="mb-2 last:mb-0">
            <p className="px-2 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{g.grupo}</p>
            {g.itens
              .filter((r) => !r.soDono || veCusto)
              .map((r) => {
                const Icone = r.icon
                const ativo = r.id === relId
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setRelId(r.id)}
                    aria-current={ativo ? "page" : undefined}
                    className={`flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[13px] transition-colors ${ativo ? "bg-accent font-semibold text-accent-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}
                  >
                    <Icone className="h-4 w-4 shrink-0" />
                    <span className="truncate">{r.titulo}</span>
                  </button>
                )
              })}
          </div>
        ))}
      </nav>

      {/* Relatório escolhido */}
      <section className="min-w-0 space-y-4">
        <div className="rounded-md border border-border bg-card p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-lg font-semibold">{relAtual?.titulo}</h2>
              <p className="text-sm text-muted-foreground">{relAtual?.desc}</p>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" className="gap-1.5" onClick={imprimir} disabled={!rel || carregando}>
                <Printer className="h-4 w-4" /> Imprimir
              </Button>
              <Button variant="outline" size="sm" className="gap-1.5" onClick={exportarCsv} disabled={!rel || carregando}>
                <Download className="h-4 w-4" /> Excel (CSV)
              </Button>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            {PRESETS.map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => escolherPreset(id)}
                className={`rounded border px-2.5 py-1 text-xs font-medium transition-colors ${preset === id ? "border-transparent bg-primary text-primary-foreground" : "border-border text-muted-foreground hover:text-foreground"}`}
              >
                {label}
              </button>
            ))}
            <div className="flex items-center gap-1.5">
              <Input type="date" aria-label="De" className="h-8 w-[9.5rem]" value={inicio} max={fim} onChange={(e) => { setPreset("custom"); setInicio(e.target.value) }} />
              <span className="text-xs text-muted-foreground">até</span>
              <Input type="date" aria-label="Até" className="h-8 w-[9.5rem]" value={fim} min={inicio} onChange={(e) => { setPreset("custom"); setFim(e.target.value) }} />
            </div>
            {relId === "periodo" && (
              <div className="ml-auto flex gap-1">
                {[["dia", "Por dia"], ["semana", "Por semana"], ["mes", "Por mês"]].map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setAgrupar(id)}
                    className={`rounded px-2.5 py-1 text-xs font-medium ${agrupar === id ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:text-foreground"}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {erro ? (
          <p className="text-sm text-red-500">Não deu pra carregar o relatório: {erro}</p>
        ) : carregando || !rel ? (
          <p className="text-sm text-muted-foreground">Carregando relatório...</p>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
              {rel.cards.map((c) => (
                <div key={c.label} className="rounded-md border border-border bg-card p-3">
                  <p className="text-xs text-muted-foreground">{c.label}</p>
                  <p className="mt-1 truncate text-lg font-semibold tabular-nums" title={String(formatar(c.valor, c.tipo))}>{formatar(c.valor, c.tipo)}</p>
                </div>
              ))}
            </div>

            <div className="overflow-hidden rounded-md border border-border bg-card">
              {linhasDados.length === 0 ? (
                <div className="flex flex-col items-center gap-2 p-10 text-center text-sm text-muted-foreground">
                  <BarChart3 className="h-8 w-8 opacity-40" />
                  Nada nesse período. Tente um período maior.
                </div>
              ) : (
                <div className="max-h-[65vh] overflow-auto">
                  <table className="w-full text-sm">
                    <thead className="sticky top-0 z-[1] bg-muted">
                      <tr>
                        {rel.colunas.map((c) => (
                          <th key={c.key} className={`whitespace-nowrap px-3 py-2 text-xs font-semibold text-muted-foreground ${c.tipo ? "text-right" : c.alinhar === "centro" ? "text-center" : "text-left"}`}>
                            {c.label}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {rel.linhas.map((l, idx) =>
                        l.secao ? (
                          <tr key={`s${idx}`} className="bg-muted/50">
                            <td colSpan={rel.colunas.length} className="px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{l.secao}</td>
                          </tr>
                        ) : (
                          <tr key={idx} className="border-t border-border">
                            {rel.colunas.map((c, ci) => {
                              const valor = formatar(l[c.key], c.tipo)
                              const ehBarra = rel.barra === c.key && maxBarra > 0
                              return (
                                <td key={c.key} className={`px-3 py-1.5 ${c.tipo ? "whitespace-nowrap text-right tabular-nums" : c.alinhar === "centro" ? "text-center" : ""} ${ci === 0 && !c.tipo ? "max-w-[22rem] truncate" : ""}`} title={ci === 0 ? String(valor) : undefined}>
                                  {c.selo ? (
                                    <span className={`inline-block min-w-6 rounded px-1.5 py-0.5 text-xs font-bold ${l[c.key] === "A" ? "bg-emerald-500/15 text-emerald-500" : l[c.key] === "B" ? "bg-amber-500/15 text-amber-500" : "bg-muted text-muted-foreground"}`}>{valor}</span>
                                  ) : ehBarra ? (
                                    <div className="flex items-center justify-end gap-2">
                                      <div className="hidden h-1.5 w-24 overflow-hidden rounded-full bg-muted sm:block">
                                        <div className="h-full rounded-full bg-primary" style={{ width: `${Math.max(2, (Math.max(0, Number(l[c.key]) || 0) / maxBarra) * 100)}%` }} />
                                      </div>
                                      <span className="font-medium">{valor}</span>
                                    </div>
                                  ) : (
                                    valor
                                  )}
                                </td>
                              )
                            })}
                          </tr>
                        )
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
            {rel.nota && <p className="text-xs text-muted-foreground">{rel.nota}</p>}
          </>
        )}
      </section>
    </div>
  )
}
