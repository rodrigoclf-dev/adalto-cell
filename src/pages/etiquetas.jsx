// Etiquetas de preço com código de barras. Escolhe os produtos, quantas
// etiquetas de cada, o tamanho (impressora térmica ou folha A4) e imprime.
// Só LÊ dados — não muda nada no banco.
import { useEffect, useMemo, useState } from "react"
import { Printer, Search, Tag, Trash2, Plus, Minus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { supabase } from "@/lib/supabase"
import { useEmpresa } from "@/contexts/empresa-context"
import { codigoDoProduto, svgCode128, acharProdutoPorCodigo } from "@/lib/codigo-barras"
import { LeitorCodigo } from "@/components/leitor-codigo"

// Tamanhos de etiqueta (mm)
const MODELOS = [
  { id: "t50x30", nome: "Térmica 50 × 30 mm", tipo: "rolo", w: 50, h: 30 },
  { id: "t40x25", nome: "Térmica 40 × 25 mm", tipo: "rolo", w: 40, h: 25 },
  { id: "t60x40", nome: "Térmica 60 × 40 mm", tipo: "rolo", w: 60, h: 40 },
  { id: "a4x21", nome: "Folha A4 — 21 por folha (63,5 × 38,1 mm)", tipo: "folha", w: 63.5, h: 38.1, cols: 3, rows: 7, mt: 15.15, ml: 7.2, gx: 2.5, gy: 0 },
  { id: "a4x65", nome: "Folha A4 — 65 por folha (38,1 × 21,2 mm)", tipo: "folha", w: 38.1, h: 21.2, cols: 5, rows: 13, mt: 10.7, ml: 4.7, gx: 2.5, gy: 0 },
]

const moeda = (v) => (Number(v) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })
const escHtml = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c])

export function Etiquetas() {
  const { empresaId } = useEmpresa()
  const [produtos, setProdutos] = useState([])
  const [nomeLoja, setNomeLoja] = useState("")
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState(null)
  const [busca, setBusca] = useState("")
  const [fila, setFila] = useState([]) // [{ produto, qtd }]
  const [modeloId, setModeloId] = useState(() => localStorage.getItem("etiqueta-modelo") || "t50x30")
  const [mostrar, setMostrar] = useState(() => {
    try { return { loja: true, preco: true, modelo: true, ...JSON.parse(localStorage.getItem("etiqueta-mostrar") || "{}") } } catch { return { loja: true, preco: true, modelo: true } }
  })
  const [inicio, setInicio] = useState(1)

  useEffect(() => { localStorage.setItem("etiqueta-modelo", modeloId) }, [modeloId])
  useEffect(() => { localStorage.setItem("etiqueta-mostrar", JSON.stringify(mostrar)) }, [mostrar])

  useEffect(() => {
    if (!empresaId) return
    async function carregar() {
      setCarregando(true)
      const [pRes, cRes] = await Promise.all([
        supabase.from("produtos").select("id, nome, modelo, categoria, preco, estoque, codigo_barras").order("nome").range(0, 4999),
        supabase.from("configuracoes").select("nome_loja").eq("empresa_id", empresaId).maybeSingle(),
      ])
      if (pRes.error) { setErro(pRes.error.message); setCarregando(false); return }
      setProdutos(pRes.data.map((p) => ({ id: p.id, nome: p.nome, modelo: p.modelo, categoria: p.categoria, preco: Number(p.preco) || 0, estoque: p.estoque ?? 0, codigoBarras: p.codigo_barras })))
      setNomeLoja(cRes.data?.nome_loja ?? "")
      setErro(null)
      setCarregando(false)
    }
    carregar()
  }, [empresaId])

  const modelo = MODELOS.find((m) => m.id === modeloId) ?? MODELOS[0]
  const q = busca.trim().toLowerCase()
  const resultados = useMemo(() => {
    if (!q) return []
    const porCodigo = acharProdutoPorCodigo(produtos, q)
    if (porCodigo) return [porCodigo]
    return produtos.filter((p) => `${p.nome} ${p.modelo ?? ""} ${p.categoria ?? ""}`.toLowerCase().includes(q)).slice(0, 30)
  }, [q, produtos])

  function adicionar(produto, qtd = 1) {
    setFila((prev) => {
      const i = prev.findIndex((f) => f.produto.id === produto.id)
      if (i >= 0) return prev.map((f, idx) => (idx === i ? { ...f, qtd: f.qtd + qtd } : f))
      return [...prev, { produto, qtd }]
    })
  }

  function mudarQtd(id, qtd) {
    setFila((prev) => prev.map((f) => (f.produto.id === id ? { ...f, qtd: Math.max(1, Math.min(999, Number(qtd) || 1)) } : f)))
  }

  const totalEtiquetas = fila.reduce((s, f) => s + f.qtd, 0)

  function htmlEtiqueta(p) {
    const codigo = codigoDoProduto(p)
    const pequena = modelo.h < 26
    const nome = p.nome + (mostrar.modelo && p.modelo ? ` · ${p.modelo}` : "")
    return `<div class="et">
      ${mostrar.loja && nomeLoja && !pequena ? `<div class="loja">${escHtml(nomeLoja)}</div>` : ""}
      <div class="nome">${escHtml(nome)}</div>
      ${mostrar.preco ? `<div class="preco">${escHtml(moeda(p.preco))}</div>` : ""}
      <div class="bar">${svgCode128(codigo, { altura: 40 })}</div>
      <div class="cod">${escHtml(codigo)}</div>
    </div>`
  }

  function imprimir() {
    if (!fila.length) return
    const lista = []
    for (const f of fila) for (let i = 0; i < f.qtd; i++) lista.push(f.produto)
    const m = modelo
    const base = Math.min(m.w, m.h * 1.6)
    const fs = { loja: base * 0.11, nome: base * 0.13, preco: base * 0.24, cod: base * 0.1 } // em mm → usamos pt aproximado
    let corpo
    let css
    if (m.tipo === "rolo") {
      corpo = lista.map((p) => `<div class="pg">${htmlEtiqueta(p)}</div>`).join("")
      css = `@page{size:${m.w}mm ${m.h}mm;margin:0}.pg{width:${m.w}mm;height:${m.h}mm;page-break-after:always;overflow:hidden}`
    } else {
      const porFolha = m.cols * m.rows
      const vazias = Math.max(0, Math.min(porFolha - 1, (Number(inicio) || 1) - 1))
      const cel = [...Array(vazias).fill(null), ...lista]
      const folhas = []
      for (let i = 0; i < cel.length; i += porFolha) folhas.push(cel.slice(i, i + porFolha))
      corpo = folhas
        .map((f) => `<div class="folha">${f.map((p) => `<div class="cel">${p ? htmlEtiqueta(p) : ""}</div>`).join("")}</div>`)
        .join("")
      css = `@page{size:A4;margin:0}.folha{width:210mm;height:297mm;padding:${m.mt}mm 0 0 ${m.ml}mm;box-sizing:border-box;display:grid;grid-template-columns:repeat(${m.cols},${m.w}mm);grid-auto-rows:${m.h}mm;column-gap:${m.gx}mm;row-gap:${m.gy}mm;page-break-after:always;align-content:start}.cel{overflow:hidden}`
    }
    const w = window.open("", "_blank")
    if (!w) { alert("O navegador bloqueou a janela de impressão. Libere os pop-ups."); return }
    w.document.write(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Etiquetas</title><style>
*{margin:0;padding:0;box-sizing:border-box}body{font-family:Arial,Helvetica,sans-serif;color:#000;-webkit-print-color-adjust:exact;print-color-adjust:exact}
${css}
.et{width:100%;height:100%;padding:1.4mm 2mm;display:flex;flex-direction:column;align-items:center;justify-content:space-between;text-align:center;overflow:hidden}
.loja{font-size:${fs.loja}mm;font-weight:bold;text-transform:uppercase;letter-spacing:.04em;line-height:1.1}
.nome{font-size:${fs.nome}mm;line-height:1.15;max-height:2.3em;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;width:100%}
.preco{font-size:${fs.preco}mm;font-weight:bold;line-height:1}
.bar{width:92%;flex:1;min-height:${m.h * 0.22}mm;max-height:${m.h * 0.38}mm;margin-top:.6mm}.bar svg{width:100%;height:100%;display:block}
.cod{font-size:${fs.cod}mm;font-family:monospace;letter-spacing:.08em;line-height:1.1}
@media screen{body{background:#ddd;padding:10px}.pg,.folha{background:#fff;margin:0 auto 10px;box-shadow:0 1px 4px #0003}}
</style></head><body>${corpo}<script>window.onload=function(){setTimeout(function(){window.print()},150)}<\/script></body></html>`)
    w.document.close()
  }

  // Prévia da primeira etiqueta na tela
  const exemplo = fila[0]?.produto ?? produtos[0]

  return (
    <div className="space-y-6">
      <div>
        <p className="lg-eyebrow">Catálogo</p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight sm:text-4xl">Etiquetas</h1>
        <p className="text-sm text-muted-foreground">Imprima etiquetas de preço com código de barras pra bipar na hora da venda.</p>
      </div>

      {erro && <p className="text-sm text-red-500">Não deu pra carregar os produtos: {erro}</p>}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        {/* Escolher produtos */}
        <section className="min-w-0 space-y-4">
          <div className="space-y-3 rounded-md border border-border bg-card p-4">
            <Label>Adicionar produtos</Label>
            <LeitorCodigo produtos={produtos} onProduto={(p) => adicionar(p)} />
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input className="h-9 pl-8" placeholder={carregando ? "Carregando produtos..." : "Ou procure pelo nome, modelo ou categoria..."} value={busca} onChange={(e) => setBusca(e.target.value)} disabled={carregando} />
            </div>
            {q && (
              <div className="max-h-72 divide-y divide-border overflow-y-auto rounded-md border border-border">
                {resultados.length === 0 ? (
                  <p className="p-4 text-center text-sm text-muted-foreground">Nenhum produto encontrado.</p>
                ) : (
                  resultados.map((p) => (
                    <div key={p.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">{p.nome}{p.modelo ? <span className="font-normal text-muted-foreground"> · {p.modelo}</span> : null}</p>
                        <p className="text-xs text-muted-foreground">{moeda(p.preco)} · {p.estoque} em estoque · {codigoDoProduto(p)}</p>
                      </div>
                      <Button type="button" size="sm" variant="outline" onClick={() => adicionar(p)}>+1</Button>
                      <Button type="button" size="sm" variant="outline" disabled={p.estoque < 1} title="Uma etiqueta pra cada unidade em estoque" onClick={() => adicionar(p, Math.max(1, p.estoque))}>
                        Estoque ({p.estoque})
                      </Button>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>

          <div className="overflow-hidden rounded-md border border-border bg-card">
            <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
              <p className="text-sm font-semibold">Para imprimir</p>
              {fila.length > 0 && (
                <button type="button" className="text-xs text-muted-foreground hover:text-red-500" onClick={() => setFila([])}>Limpar tudo</button>
              )}
            </div>
            {fila.length === 0 ? (
              <div className="flex flex-col items-center gap-2 p-10 text-center text-sm text-muted-foreground">
                <Tag className="h-8 w-8 opacity-40" />
                Bipe ou procure os produtos acima pra montar as etiquetas.
              </div>
            ) : (
              <table className="w-full text-sm">
                <thead className="bg-muted">
                  <tr>
                    <th className="px-3 py-2 text-left text-xs font-semibold text-muted-foreground">Produto</th>
                    <th className="px-3 py-2 text-left text-xs font-semibold text-muted-foreground">Código</th>
                    <th className="px-3 py-2 text-right text-xs font-semibold text-muted-foreground">Preço</th>
                    <th className="px-3 py-2 text-center text-xs font-semibold text-muted-foreground">Etiquetas</th>
                    <th className="w-10" />
                  </tr>
                </thead>
                <tbody>
                  {fila.map(({ produto: p, qtd }) => (
                    <tr key={p.id} className="border-t border-border">
                      <td className="max-w-[16rem] truncate px-3 py-1.5">{p.nome}{p.modelo ? <span className="text-muted-foreground"> · {p.modelo}</span> : null}</td>
                      <td className="px-3 py-1.5 font-mono text-xs text-muted-foreground">
                        {codigoDoProduto(p)}{!p.codigoBarras && <span className="ml-1 font-sans">(interno)</span>}
                      </td>
                      <td className="whitespace-nowrap px-3 py-1.5 text-right tabular-nums">{moeda(p.preco)}</td>
                      <td className="px-3 py-1.5">
                        <div className="flex items-center justify-center gap-1">
                          <button type="button" aria-label="Menos" className="rounded p-1 text-muted-foreground hover:bg-muted" onClick={() => mudarQtd(p.id, qtd - 1)}><Minus className="h-3.5 w-3.5" /></button>
                          <Input type="number" min="1" max="999" aria-label="Quantidade de etiquetas" className="h-7 w-14 text-center" value={qtd} onChange={(e) => mudarQtd(p.id, e.target.value)} />
                          <button type="button" aria-label="Mais" className="rounded p-1 text-muted-foreground hover:bg-muted" onClick={() => mudarQtd(p.id, qtd + 1)}><Plus className="h-3.5 w-3.5" /></button>
                        </div>
                      </td>
                      <td className="px-2">
                        <button type="button" aria-label="Tirar" className="rounded p-1 text-muted-foreground hover:text-red-500" onClick={() => setFila((prev) => prev.filter((f) => f.produto.id !== p.id))}><Trash2 className="h-3.5 w-3.5" /></button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>

        {/* Configuração e prévia */}
        <aside className="h-fit space-y-4 rounded-md border border-border bg-card p-4 lg:sticky lg:top-20">
          <div className="space-y-2">
            <Label htmlFor="et-modelo">Tamanho da etiqueta</Label>
            <select id="et-modelo" value={modeloId} onChange={(e) => setModeloId(e.target.value)} className="h-9 w-full rounded-md border border-input bg-transparent px-2 text-sm">
              {MODELOS.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
            </select>
          </div>

          {modelo.tipo === "folha" && (
            <div className="space-y-2">
              <Label htmlFor="et-inicio">Começar na etiqueta nº</Label>
              <Input id="et-inicio" type="number" min="1" max={modelo.cols * modelo.rows} value={inicio} onChange={(e) => setInicio(e.target.value)} />
              <p className="text-[11px] text-muted-foreground">Pra aproveitar uma folha que já foi usada pela metade.</p>
            </div>
          )}

          <div className="space-y-1.5">
            <Label>Mostrar na etiqueta</Label>
            {[["loja", "Nome da loja"], ["modelo", "Modelo"], ["preco", "Preço"]].map(([k, label]) => (
              <label key={k} className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={!!mostrar[k]} onChange={(e) => setMostrar((m) => ({ ...m, [k]: e.target.checked }))} className="h-4 w-4 accent-[var(--primary)]" />
                {label}
              </label>
            ))}
          </div>

          {exemplo && (
            <div className="space-y-1.5">
              <Label>Prévia</Label>
              <div className="flex justify-center rounded-md bg-muted p-3">
                <div
                  className="flex flex-col items-center justify-between overflow-hidden rounded-sm bg-white px-2 py-1.5 text-center text-black shadow"
                  style={{ width: `${modelo.w * 3.4}px`, height: `${modelo.h * 3.4}px` }}
                >
                  {mostrar.loja && nomeLoja && modelo.h >= 26 && <p className="text-[9px] font-bold uppercase leading-tight tracking-wide">{nomeLoja}</p>}
                  <p className="line-clamp-2 w-full text-[10px] leading-tight">{exemplo.nome}{mostrar.modelo && exemplo.modelo ? ` · ${exemplo.modelo}` : ""}</p>
                  {mostrar.preco && <p className="text-base font-bold leading-none">{moeda(exemplo.preco)}</p>}
                  <div className="h-[30%] w-[92%]" dangerouslySetInnerHTML={{ __html: svgCode128(codigoDoProduto(exemplo), { altura: 40 }).replace("<svg ", '<svg style="width:100%;height:100%;display:block" ') }} />
                  <p className="font-mono text-[8px] tracking-wider">{codigoDoProduto(exemplo)}</p>
                </div>
              </div>
            </div>
          )}

          <Button type="button" className="w-full gap-2" disabled={!fila.length} onClick={imprimir}>
            <Printer className="h-4 w-4" />
            Imprimir {totalEtiquetas > 0 ? `${totalEtiquetas} etiqueta${totalEtiquetas > 1 ? "s" : ""}` : "etiquetas"}
          </Button>
          <p className="text-[11px] text-muted-foreground">
            Na janela de impressão, escolha a impressora de etiquetas e deixe a escala em 100% (sem "ajustar à página").
          </p>
        </aside>
      </div>
    </div>
  )
}
