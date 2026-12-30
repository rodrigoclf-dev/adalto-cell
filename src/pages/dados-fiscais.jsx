// Dados fiscais: deixa a loja e os produtos prontos pra nota fiscal.
// Não emite nota (precisa de certificado digital + serviço emissor).
import { useEffect, useMemo, useState } from "react"
import { CheckCircle2, AlertTriangle, Building2, Package, Search, Info, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { supabase } from "@/lib/supabase"
import { useEmpresa } from "@/contexts/empresa-context"
import { useOperador } from "@/contexts/operador-context"
import { registrarAuditoria } from "@/lib/auditoria"
import {
  REGIMES, ORIGENS, CSOSNS, CFOPS, UNIDADES, NCMS_SUGERIDOS,
  pendenciasLoja, pendenciasProduto, buscarCep, aplicarFiscalEmLote, cnpjValido,
} from "@/lib/fiscal"

const CAMPOS_LOJA = ["cnpj", "razao_social", "inscricao_estadual", "inscricao_municipal", "regime_tributario", "cep", "logradouro", "numero", "complemento", "bairro", "municipio", "codigo_municipio", "uf"]
const LOTE_VAZIO = { ncm: "", cest: "", cfop: "", csosn: "", origem: "", unidade: "" }
const selectCls = "h-9 w-full rounded-md border border-input bg-transparent px-2 text-sm disabled:opacity-60"

export function DadosFiscais() {
  const { empresaId } = useEmpresa()
  const { operador } = useOperador()
  const ehDono = operador?.papel === "Dono"

  const [loja, setLoja] = useState(null)
  const [lojaSalva, setLojaSalva] = useState(null)
  const [temConfig, setTemConfig] = useState(false)
  const [produtos, setProdutos] = useState([])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState(null)
  const [salvandoLoja, setSalvandoLoja] = useState(false)
  const [avisoLoja, setAvisoLoja] = useState(null)
  const [buscandoCep, setBuscandoCep] = useState(false)

  const [filtro, setFiltro] = useState("faltando")
  const [categoria, setCategoria] = useState("")
  const [busca, setBusca] = useState("")
  const [selecionados, setSelecionados] = useState(() => new Set())
  const [lote, setLote] = useState(LOTE_VAZIO)
  const [aplicando, setAplicando] = useState(false)
  const [avisoLote, setAvisoLote] = useState(null)

  useEffect(() => {
    if (!empresaId) return
    async function carregar() {
      setCarregando(true)
      const [cRes, pRes] = await Promise.all([
        supabase.from("configuracoes").select(CAMPOS_LOJA.join(", ")).eq("empresa_id", empresaId).maybeSingle(),
        supabase.from("produtos").select("id, nome, modelo, categoria, ncm, cest, cfop, origem, unidade, csosn").order("nome").range(0, 4999),
      ])
      if (cRes.error || pRes.error) { setErro((cRes.error ?? pRes.error).message); setCarregando(false); return }
      const base = Object.fromEntries(CAMPOS_LOJA.map((k) => [k, cRes.data?.[k] ?? ""]))
      setLoja(base)
      setLojaSalva(base)
      setTemConfig(!!cRes.data)
      setProdutos(pRes.data)
      setErro(null)
      setCarregando(false)
    }
    carregar()
  }, [empresaId])

  const faltaLoja = useMemo(() => pendenciasLoja(lojaSalva), [lojaSalva])
  const produtosComFalta = useMemo(() => produtos.filter((p) => pendenciasProduto(p).length > 0), [produtos])
  const categorias = useMemo(() => [...new Set(produtos.map((p) => p.categoria).filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR")), [produtos])

  const lista = useMemo(() => {
    const q = busca.trim().toLowerCase()
    return produtos.filter((p) => {
      const falta = pendenciasProduto(p).length > 0
      if (filtro === "faltando" && !falta) return false
      if (filtro === "completos" && falta) return false
      if (categoria && p.categoria !== categoria) return false
      if (q && !`${p.nome} ${p.modelo ?? ""} ${p.ncm ?? ""}`.toLowerCase().includes(q)) return false
      return true
    })
  }, [produtos, filtro, categoria, busca])

  const mudarLoja = (k, v) => setLoja((l) => ({ ...l, [k]: v }))

  async function preencherPeloCep() {
    setBuscandoCep(true)
    const { data, erro: e } = await buscarCep(loja.cep)
    setBuscandoCep(false)
    if (e) { setAvisoLoja({ ok: false, texto: e }); return }
    setLoja((l) => ({ ...l, ...Object.fromEntries(Object.entries(data).filter(([, v]) => v)) }))
    setAvisoLoja({ ok: true, texto: "Endereço preenchido pelo CEP. Confira e complete o número." })
  }

  async function salvarLoja(e) {
    e.preventDefault()
    if (!ehDono) return
    if (loja.cnpj && !cnpjValido(loja.cnpj)) { setAvisoLoja({ ok: false, texto: "Esse CNPJ não é válido. Confira os números." }); return }
    setSalvandoLoja(true)
    const dados = Object.fromEntries(CAMPOS_LOJA.map((k) => [k, String(loja[k] ?? "").trim() || null]))
    dados.uf = dados.uf ? dados.uf.toUpperCase() : null
    const { error } = temConfig
      ? await supabase.from("configuracoes").update(dados).eq("empresa_id", empresaId)
      : await supabase.from("configuracoes").insert({ ...dados, empresa_id: empresaId })
    setSalvandoLoja(false)
    if (error) { setAvisoLoja({ ok: false, texto: "Não deu pra salvar: " + error.message }); return }
    const base = Object.fromEntries(CAMPOS_LOJA.map((k) => [k, dados[k] ?? ""]))
    setLoja(base)
    setLojaSalva(base)
    setTemConfig(true)
    setAvisoLoja({ ok: true, texto: "Dados da empresa salvos." })
    registrarAuditoria({ acao: "editar", entidade: "configuracoes", entidadeNome: "Dados fiscais da empresa", empresaId })
  }

  function alternar(id) {
    setSelecionados((s) => {
      const n = new Set(s)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })
  }

  const todosMarcados = lista.length > 0 && lista.every((p) => selecionados.has(p.id))
  function marcarTodos() {
    setSelecionados((s) => {
      const n = new Set(s)
      if (todosMarcados) lista.forEach((p) => n.delete(p.id))
      else lista.forEach((p) => n.add(p.id))
      return n
    })
  }

  async function aplicarLote() {
    const ids = [...selecionados]
    const campos = {
      ncm: lote.ncm.replace(/\D/g, "") || undefined,
      cest: lote.cest.replace(/\D/g, "") || undefined,
      cfop: lote.cfop || undefined,
      csosn: lote.csosn || undefined,
      origem: lote.origem === "" ? undefined : Number(lote.origem),
      unidade: lote.unidade || undefined,
    }
    if (campos.ncm && campos.ncm.length !== 8) { setAvisoLote({ ok: false, texto: "O NCM precisa ter 8 números." }); return }
    if (!confirm(`Aplicar esses dados fiscais em ${ids.length} produto${ids.length > 1 ? "s" : ""}? Os campos em branco não mudam.`)) return
    setAplicando(true)
    const { erro: e, feitos } = await aplicarFiscalEmLote(ids, campos)
    setAplicando(false)
    if (e) { setAvisoLote({ ok: false, texto: `Parou com erro depois de ${feitos ?? 0}: ${e}` }); return }
    const limpo = Object.fromEntries(Object.entries(campos).filter(([, v]) => v !== undefined))
    setProdutos((prev) => prev.map((p) => (selecionados.has(p.id) ? { ...p, ...limpo } : p)))
    setSelecionados(new Set())
    setLote(LOTE_VAZIO)
    setAvisoLote({ ok: true, texto: `Pronto: ${feitos} produto${feitos > 1 ? "s" : ""} atualizado${feitos > 1 ? "s" : ""}.` })
    registrarAuditoria({ acao: "editar", entidade: "produto", entidadeNome: `Dados fiscais em lote (${feitos} produtos)`, empresaId })
  }

  if (carregando) return <p className="text-muted-foreground">Carregando dados fiscais...</p>
  if (erro) return <p className="text-red-500">Não deu pra carregar: {erro}</p>

  const prontoLoja = faltaLoja.length === 0
  const prontoProdutos = produtosComFalta.length === 0

  return (
    <div className="space-y-6">
      <div>
        <p className="lg-eyebrow">Nota fiscal</p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight sm:text-4xl">Dados fiscais</h1>
        <p className="text-sm text-muted-foreground">Deixe a loja e os produtos prontos. Quando contratar o emissor de nota, é só ligar.</p>
      </div>

      {/* Situação */}
      <div className="grid gap-3 md:grid-cols-3">
        <div className="rounded-md border border-border bg-card p-4">
          <div className="flex items-center gap-2 text-sm font-semibold">
            {prontoLoja ? <CheckCircle2 className="h-4 w-4 text-emerald-500" /> : <AlertTriangle className="h-4 w-4 text-amber-500" />}
            Dados da empresa
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {prontoLoja ? "Tudo preenchido." : `Falta: ${faltaLoja.slice(0, 4).join(", ")}${faltaLoja.length > 4 ? ` e mais ${faltaLoja.length - 4}` : ""}.`}
          </p>
        </div>
        <div className="rounded-md border border-border bg-card p-4">
          <div className="flex items-center gap-2 text-sm font-semibold">
            {prontoProdutos ? <CheckCircle2 className="h-4 w-4 text-emerald-500" /> : <AlertTriangle className="h-4 w-4 text-amber-500" />}
            Produtos
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {prontoProdutos ? "Todos com dados fiscais." : `${produtosComFalta.length} de ${produtos.length} ainda sem NCM, CFOP, origem ou CSOSN.`}
          </p>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-primary" style={{ width: `${produtos.length ? ((produtos.length - produtosComFalta.length) / produtos.length) * 100 : 0}%` }} />
          </div>
        </div>
        <div className="rounded-md border border-border bg-card p-4">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Info className="h-4 w-4 text-primary" />
            Pra emitir de verdade
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Falta o certificado digital A1 da empresa, o CSC da SEFAZ (pra NFC-e) e contratar um serviço emissor de nota.
          </p>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-[420px_minmax(0,1fr)]">
        {/* Empresa */}
        <form onSubmit={salvarLoja} className="h-fit space-y-3 rounded-md border border-border bg-card p-4">
          <div className="flex items-center gap-2">
            <Building2 className="h-4 w-4 text-muted-foreground" />
            <h2 className="font-semibold">Dados da empresa</h2>
          </div>
          {!ehDono && <p className="text-xs text-muted-foreground">Só o Dono pode mudar esses dados.</p>}
          <fieldset disabled={!ehDono} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2 space-y-1.5 sm:col-span-1">
                <Label htmlFor="f-cnpj">CNPJ</Label>
                <Input id="f-cnpj" inputMode="numeric" placeholder="00.000.000/0000-00" value={loja.cnpj} onChange={(e) => mudarLoja("cnpj", e.target.value)} />
              </div>
              <div className="col-span-2 space-y-1.5 sm:col-span-1">
                <Label htmlFor="f-regime">Regime tributário</Label>
                <select id="f-regime" className={selectCls} value={loja.regime_tributario} onChange={(e) => mudarLoja("regime_tributario", e.target.value)}>
                  <option value="">—</option>
                  {REGIMES.map((r) => <option key={r.id} value={r.id}>{r.nome}</option>)}
                </select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="f-razao">Razão social</Label>
              <Input id="f-razao" placeholder="Nome que está no CNPJ" value={loja.razao_social} onChange={(e) => mudarLoja("razao_social", e.target.value)} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="f-ie">Inscrição estadual</Label>
                <Input id="f-ie" placeholder="Ou ISENTO" value={loja.inscricao_estadual} onChange={(e) => mudarLoja("inscricao_estadual", e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="f-im">Inscrição municipal</Label>
                <Input id="f-im" placeholder="Se tiver" value={loja.inscricao_municipal} onChange={(e) => mudarLoja("inscricao_municipal", e.target.value)} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="f-cep">CEP</Label>
              <div className="flex gap-2">
                <Input id="f-cep" inputMode="numeric" placeholder="00000-000" value={loja.cep} onChange={(e) => mudarLoja("cep", e.target.value)} />
                <Button type="button" variant="outline" onClick={preencherPeloCep} disabled={buscandoCep || !ehDono}>
                  {buscandoCep ? <Loader2 className="h-4 w-4 animate-spin" /> : "Buscar"}
                </Button>
              </div>
            </div>
            <div className="grid grid-cols-[1fr_6rem] gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="f-rua">Rua</Label>
                <Input id="f-rua" value={loja.logradouro} onChange={(e) => mudarLoja("logradouro", e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="f-num">Número</Label>
                <Input id="f-num" value={loja.numero} onChange={(e) => mudarLoja("numero", e.target.value)} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="f-comp">Complemento</Label>
                <Input id="f-comp" value={loja.complemento} onChange={(e) => mudarLoja("complemento", e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="f-bairro">Bairro</Label>
                <Input id="f-bairro" value={loja.bairro} onChange={(e) => mudarLoja("bairro", e.target.value)} />
              </div>
            </div>
            <div className="grid grid-cols-[1fr_6.5rem_4rem] gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="f-cidade">Cidade</Label>
                <Input id="f-cidade" value={loja.municipio} onChange={(e) => mudarLoja("municipio", e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="f-ibge">Cód. IBGE</Label>
                <Input id="f-ibge" inputMode="numeric" maxLength={7} value={loja.codigo_municipio} onChange={(e) => mudarLoja("codigo_municipio", e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="f-uf">UF</Label>
                <Input id="f-uf" maxLength={2} className="uppercase" value={loja.uf} onChange={(e) => mudarLoja("uf", e.target.value.toUpperCase())} />
              </div>
            </div>
          </fieldset>
          {avisoLoja && <p className={`text-xs font-medium ${avisoLoja.ok ? "text-emerald-500" : "text-red-500"}`} role="status">{avisoLoja.texto}</p>}
          {ehDono && (
            <Button type="submit" className="w-full" disabled={salvandoLoja}>
              {salvandoLoja ? "Salvando..." : "Salvar dados da empresa"}
            </Button>
          )}
        </form>

        {/* Produtos */}
        <section className="min-w-0 space-y-3 rounded-md border border-border bg-card p-4">
          <div className="flex items-center gap-2">
            <Package className="h-4 w-4 text-muted-foreground" />
            <h2 className="font-semibold">Produtos</h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {[["faltando", `Faltando dados (${produtosComFalta.length})`], ["completos", `Completos (${produtos.length - produtosComFalta.length})`], ["todos", "Todos"]].map(([id, label]) => (
              <button key={id} type="button" onClick={() => setFiltro(id)} className={`rounded border px-2.5 py-1 text-xs font-medium ${filtro === id ? "border-transparent bg-primary text-primary-foreground" : "border-border text-muted-foreground hover:text-foreground"}`}>
                {label}
              </button>
            ))}
            <select aria-label="Categoria" className="h-8 rounded-md border border-input bg-transparent px-2 text-xs" value={categoria} onChange={(e) => setCategoria(e.target.value)}>
              <option value="">Todas as categorias</option>
              {categorias.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <div className="relative min-w-[12rem] flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input className="h-8 pl-8 text-sm" placeholder="Buscar produto ou NCM..." value={busca} onChange={(e) => setBusca(e.target.value)} />
            </div>
          </div>

          {/* Aplicar em lote */}
          <div className="space-y-2 rounded-md border border-dashed border-border p-3">
            <p className="text-xs font-semibold text-muted-foreground">
              Preencher nos selecionados ({selecionados.size}) — campo em branco não muda
            </p>
            <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-6">
              <div>
                <Input list="ncms-lote" inputMode="numeric" aria-label="NCM" placeholder="NCM" className="h-8 text-sm" value={lote.ncm} onChange={(e) => setLote((l) => ({ ...l, ncm: e.target.value }))} />
                <datalist id="ncms-lote">{NCMS_SUGERIDOS.map((n) => <option key={n.ncm} value={n.ncm}>{n.nome}</option>)}</datalist>
              </div>
              <Input inputMode="numeric" aria-label="CEST" placeholder="CEST" className="h-8 text-sm" value={lote.cest} onChange={(e) => setLote((l) => ({ ...l, cest: e.target.value }))} />
              <select aria-label="CFOP" className="h-8 rounded-md border border-input bg-transparent px-2 text-xs" value={lote.cfop} onChange={(e) => setLote((l) => ({ ...l, cfop: e.target.value }))}>
                <option value="">CFOP</option>
                {CFOPS.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
              </select>
              <select aria-label="CSOSN" className="h-8 rounded-md border border-input bg-transparent px-2 text-xs" value={lote.csosn} onChange={(e) => setLote((l) => ({ ...l, csosn: e.target.value }))}>
                <option value="">CSOSN</option>
                {CSOSNS.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
              </select>
              <select aria-label="Origem" className="h-8 rounded-md border border-input bg-transparent px-2 text-xs" value={lote.origem} onChange={(e) => setLote((l) => ({ ...l, origem: e.target.value }))}>
                <option value="">Origem</option>
                {ORIGENS.map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}
              </select>
              <select aria-label="Unidade" className="h-8 rounded-md border border-input bg-transparent px-2 text-xs" value={lote.unidade} onChange={(e) => setLote((l) => ({ ...l, unidade: e.target.value }))}>
                <option value="">Unidade</option>
                {UNIDADES.map((u) => <option key={u} value={u}>{u}</option>)}
              </select>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" size="sm" disabled={!selecionados.size || aplicando} onClick={aplicarLote}>
                {aplicando ? "Aplicando..." : `Aplicar em ${selecionados.size} produto${selecionados.size === 1 ? "" : "s"}`}
              </Button>
              {avisoLote && <span className={`text-xs font-medium ${avisoLote.ok ? "text-emerald-500" : "text-red-500"}`} role="status">{avisoLote.texto}</span>}
            </div>
          </div>

          <div className="max-h-[60vh] overflow-auto rounded-md border border-border">
            <table className="w-full text-sm">
              <thead className="sticky top-0 z-[1] bg-muted">
                <tr>
                  <th className="w-9 px-3 py-2"><input type="checkbox" aria-label="Marcar todos" checked={todosMarcados} onChange={marcarTodos} className="h-4 w-4" /></th>
                  <th className="px-3 py-2 text-left text-xs font-semibold text-muted-foreground">Produto</th>
                  <th className="px-3 py-2 text-left text-xs font-semibold text-muted-foreground">NCM</th>
                  <th className="px-3 py-2 text-left text-xs font-semibold text-muted-foreground">CFOP</th>
                  <th className="px-3 py-2 text-left text-xs font-semibold text-muted-foreground">CSOSN</th>
                  <th className="px-3 py-2 text-left text-xs font-semibold text-muted-foreground">Origem</th>
                  <th className="px-3 py-2 text-left text-xs font-semibold text-muted-foreground">Falta</th>
                </tr>
              </thead>
              <tbody>
                {lista.length === 0 ? (
                  <tr><td colSpan={7} className="p-8 text-center text-sm text-muted-foreground">Nenhum produto aqui.</td></tr>
                ) : (
                  lista.map((p) => {
                    const falta = pendenciasProduto(p)
                    return (
                      <tr key={p.id} className="border-t border-border hover:bg-muted/40">
                        <td className="px-3 py-1.5"><input type="checkbox" aria-label={`Marcar ${p.nome}`} checked={selecionados.has(p.id)} onChange={() => alternar(p.id)} className="h-4 w-4" /></td>
                        <td className="max-w-[18rem] truncate px-3 py-1.5" title={p.nome}>
                          {p.nome}{p.modelo ? <span className="text-muted-foreground"> · {p.modelo}</span> : null}
                          {p.categoria && <span className="block text-[11px] text-muted-foreground">{p.categoria}</span>}
                        </td>
                        <td className="px-3 py-1.5 font-mono text-xs">{p.ncm || "—"}</td>
                        <td className="px-3 py-1.5 font-mono text-xs">{p.cfop || "—"}</td>
                        <td className="px-3 py-1.5 font-mono text-xs">{p.csosn || "—"}</td>
                        <td className="px-3 py-1.5 font-mono text-xs">{p.origem ?? "—"}</td>
                        <td className="px-3 py-1.5 text-xs">
                          {falta.length ? <span className="text-amber-500">{falta.join(", ")}</span> : <span className="text-emerald-500">Completo</span>}
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
          <p className="text-[11px] text-muted-foreground">
            Dica: filtre por categoria (ex: Capinhas), marque todos e preencha de uma vez. Os NCMs sugeridos são só um ponto de partida: confirme com o contador.
          </p>
        </section>
      </div>
    </div>
  )
}
