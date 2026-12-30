import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog"
import { Target, Percent, Pencil, ChevronLeft, ChevronRight, Trophy } from "lucide-react"
import { supabase } from "@/lib/supabase"
import { useEmpresa } from "@/contexts/empresa-context"
import { useOperador } from "@/contexts/operador-context"
import { listarVendedoresConfig, salvarVendedorConfig } from "@/lib/comissoes"

function reais(v) {
  return `R$ ${Number(v ?? 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

function inicioDoMes(ano, mes) {
  return new Date(ano, mes, 1)
}

// Comissão e meta por vendedor, mês a mês. A venda conta pra quem estava
// logado quando ela foi registrada (vendas.vendedor_id).
export function Comissoes() {
  const { empresaId } = useEmpresa()
  const { operador, equipe } = useOperador()
  const ehGestor = operador?.papel === "Dono" || operador?.papel === "Gerente"

  const hoje = new Date()
  const [ano, setAno] = useState(hoje.getFullYear())
  const [mes, setMes] = useState(hoje.getMonth())
  const [vendas, setVendas] = useState([])
  const [configs, setConfigs] = useState([])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState(null)
  const [editando, setEditando] = useState(null)

  useEffect(() => {
    carregar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [empresaId, ano, mes])

  async function carregar() {
    if (!empresaId) {
      setCarregando(false)
      return
    }
    setCarregando(true)
    const de = inicioDoMes(ano, mes)
    const ate = inicioDoMes(ano, mes + 1)
    const [vendasRes, cfgRes] = await Promise.all([
      supabase
        .from("vendas")
        .select("id, total, situacao, vendedor_id, criado_em")
        .gte("criado_em", de.toISOString())
        .lt("criado_em", ate.toISOString()),
      listarVendedoresConfig(empresaId),
    ])
    if (vendasRes.error || cfgRes.erro) {
      setErro(vendasRes.error?.message ?? cfgRes.erro)
      setCarregando(false)
      return
    }
    setVendas(vendasRes.data ?? [])
    setConfigs(cfgRes.data)
    setErro(null)
    setCarregando(false)
  }

  function mudarMes(delta) {
    const d = new Date(ano, mes + delta, 1)
    setAno(d.getFullYear())
    setMes(d.getMonth())
  }

  const validas = vendas.filter((v) => v.situacao !== "cancelada")
  const membros = (ehGestor ? equipe : equipe.filter((m) => m.usuario_id === operador?.id))
    .filter((m) => m.ativo !== false)

  const linhas = membros
    .map((m) => {
      const cfg = configs.find((c) => c.usuarioId === m.usuario_id) ?? { comissaoPercentual: 0, metaMensal: 0, descontoMaximoPercentual: 0 }
      const minhas = validas.filter((v) => v.vendedor_id === m.usuario_id)
      const vendido = minhas.reduce((s, v) => s + Number(v.total), 0)
      return {
        usuarioId: m.usuario_id,
        nome: m.nome_exibicao?.trim() || m.email,
        papel: m.papel,
        qtd: minhas.length,
        vendido,
        comissao: (vendido * cfg.comissaoPercentual) / 100,
        pctMeta: cfg.metaMensal > 0 ? (vendido / cfg.metaMensal) * 100 : null,
        cfg,
      }
    })
    .sort((a, b) => b.vendido - a.vendido)

  const semVendedor = validas.filter((v) => !v.vendedor_id)
  const totalComissoes = linhas.reduce((s, l) => s + l.comissao, 0)
  const totalVendido = linhas.reduce((s, l) => s + l.vendido, 0)
  const rotuloMes = new Date(ano, mes, 1).toLocaleDateString("pt-BR", { month: "long", year: "numeric" })

  return (
    <div className="lg-canvas space-y-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="lg-eyebrow">Operação comercial</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight sm:text-4xl">Comissões e metas</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {ehGestor ? "Quanto cada vendedor vendeu no mês, a comissão e o quanto falta pra meta." : "Suas vendas do mês, sua comissão e sua meta."}
          </p>
        </div>
        <div className="flex items-center gap-1 rounded-full border border-border bg-card p-1">
          <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full" onClick={() => mudarMes(-1)} aria-label="Mês anterior">
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="min-w-36 text-center text-sm font-medium capitalize">{rotuloMes}</span>
          <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full" onClick={() => mudarMes(1)} aria-label="Próximo mês">
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {carregando ? (
        <p className="text-muted-foreground">Carregando...</p>
      ) : erro ? (
        <p className="text-red-500">Erro ao carregar: {erro}</p>
      ) : (
        <>
          {ehGestor && (
            <section className="grid gap-3 sm:grid-cols-3">
              <div className="lg-solid rounded-2xl p-4">
                <p className="text-xs font-medium text-muted-foreground">Vendido pela equipe</p>
                <p className="mt-1 font-display text-2xl font-semibold tabular-nums">{reais(totalVendido)}</p>
              </div>
              <div className="lg-solid rounded-2xl p-4">
                <p className="text-xs font-medium text-muted-foreground">Comissões a pagar</p>
                <p className="mt-1 font-display text-2xl font-semibold tabular-nums">{reais(totalComissoes)}</p>
              </div>
              <div className="lg-solid rounded-2xl p-4">
                <p className="text-xs font-medium text-muted-foreground">Vendas sem vendedor</p>
                <p className="mt-1 font-display text-2xl font-semibold tabular-nums">{semVendedor.length}</p>
                <p className="mt-1 text-[11px] text-muted-foreground">vendas antigas, de antes desta função</p>
              </div>
            </section>
          )}

          <div className="lg-glass overflow-hidden rounded-2xl">
            {linhas.length === 0 ? (
              <p className="px-6 py-12 text-center text-sm text-muted-foreground">Ninguém da equipe encontrado.</p>
            ) : (
              <div className="divide-y divide-border">
                {linhas.map((l, i) => (
                  <div key={l.usuarioId} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center">
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold text-muted-foreground">
                        {i === 0 && l.vendido > 0 && ehGestor ? <Trophy className="h-4 w-4 text-[var(--signal)]" /> : i + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">{l.nome}</p>
                        <p className="text-xs text-muted-foreground">
                          {l.papel} · {l.qtd} venda{l.qtd === 1 ? "" : "s"} · comissão {l.cfg.comissaoPercentual.toLocaleString("pt-BR")}% · desconto até {l.cfg.descontoMaximoPercentual.toLocaleString("pt-BR")}%
                        </p>
                        {l.pctMeta != null && (
                          <div className="mt-2 flex items-center gap-2">
                            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                              <div
                                className="h-full rounded-full"
                                style={{
                                  width: `${Math.min(100, l.pctMeta)}%`,
                                  background: l.pctMeta >= 100 ? "var(--success)" : "var(--signal)",
                                }}
                              />
                            </div>
                            <span className="w-28 shrink-0 text-right text-[11px] tabular-nums text-muted-foreground">
                              {Math.round(l.pctMeta)}% de {reais(l.cfg.metaMensal)}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-4 sm:justify-end">
                      <div className="text-right">
                        <p className="text-[11px] text-muted-foreground">Vendido</p>
                        <p className="font-mono font-semibold tabular-nums">{reais(l.vendido)}</p>
                      </div>
                      <div className="text-right">
                        <p className="text-[11px] text-muted-foreground">Comissão</p>
                        <p className="font-mono font-semibold tabular-nums text-[var(--success)]">{reais(l.comissao)}</p>
                      </div>
                      {ehGestor && (
                        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setEditando(l)} aria-label={`Configurar ${l.nome}`}>
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            Vendas canceladas não contam. Devoluções já saem do valor vendido.
          </p>
        </>
      )}

      <ConfigVendedorDialog
        linha={editando}
        empresaId={empresaId}
        onOpenChange={(v) => !v && setEditando(null)}
        onSalvo={() => {
          setEditando(null)
          carregar()
        }}
      />
    </div>
  )
}

function ConfigVendedorDialog({ linha, empresaId, onOpenChange, onSalvo }) {
  const [comissao, setComissao] = useState("")
  const [meta, setMeta] = useState("")
  const [desconto, setDesconto] = useState("")
  const [salvando, setSalvando] = useState(false)

  useEffect(() => {
    if (!linha) return
    setComissao(String(linha.cfg.comissaoPercentual))
    setMeta(String(linha.cfg.metaMensal))
    setDesconto(String(linha.cfg.descontoMaximoPercentual))
  }, [linha])

  if (!linha) return null
  const gestor = linha.papel === "Dono" || linha.papel === "Gerente"

  async function salvar(e) {
    e.preventDefault()
    setSalvando(true)
    const { erro } = await salvarVendedorConfig({
      empresaId,
      usuarioId: linha.usuarioId,
      comissaoPercentual: comissao,
      metaMensal: meta,
      descontoMaximoPercentual: desconto,
    })
    setSalvando(false)
    if (erro) {
      alert(erro)
      return
    }
    onSalvo()
  }

  return (
    <Dialog open={!!linha} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{linha.nome}</DialogTitle>
          <p className="text-sm text-muted-foreground">Comissão, meta do mês e quanto de desconto pode dar sem pedir pro gerente.</p>
        </DialogHeader>
        <form onSubmit={salvar} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="cfg-comissao" className="flex items-center gap-1.5"><Percent className="h-3.5 w-3.5" />Comissão (% sobre o vendido)</Label>
            <Input id="cfg-comissao" type="number" min="0" max="100" step="0.1" value={comissao} onChange={(e) => setComissao(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="cfg-meta" className="flex items-center gap-1.5"><Target className="h-3.5 w-3.5" />Meta mensal (R$)</Label>
            <Input id="cfg-meta" type="number" min="0" step="0.01" value={meta} onChange={(e) => setMeta(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="cfg-desconto">Desconto máximo sem liberação (%)</Label>
            <Input id="cfg-desconto" type="number" min="0" max="100" step="0.1" value={desconto} disabled={gestor} onChange={(e) => setDesconto(e.target.value)} />
            {gestor && <p className="text-xs text-muted-foreground">Dono e Gerente não têm limite de desconto.</p>}
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Voltar</Button>
            <Button type="submit" disabled={salvando}>{salvando ? "Salvando..." : "Salvar"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
