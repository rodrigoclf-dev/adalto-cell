import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog"
import { Wallet, Lock, LockOpen, ArrowDownToLine, ArrowUpFromLine, RefreshCw, History } from "lucide-react"
import { useEmpresa } from "@/contexts/empresa-context"
import { useOperador } from "@/contexts/operador-context"
import { registrarAuditoria } from "@/lib/auditoria"
import {
  NOMES_FORMA, buscarCaixaAberto, listarCaixasFechados, abrirCaixa, listarMovimentos,
  lancarMovimento, calcularResumoCaixa, fecharCaixa,
} from "@/lib/caixa"

const moeda = (v) => (Number(v) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })
const dataHora = (iso) => (iso ? new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "")

function Linha({ label, valor, sinal, forte }) {
  const cor = sinal === "-" ? "var(--destructive)" : sinal === "+" ? "var(--success)" : undefined
  return (
    <div className={`flex items-center justify-between py-1.5 text-sm ${forte ? "border-t border-border pt-3 text-base font-semibold" : ""}`}>
      <span className={forte ? "" : "text-muted-foreground"}>{label}</span>
      <span className="font-mono tabular-nums" style={{ color: cor }}>
        {sinal && Number(valor) !== 0 ? `${sinal} ` : ""}{moeda(valor)}
      </span>
    </div>
  )
}

function Diferenca({ valor }) {
  const v = Math.round((Number(valor) || 0) * 100) / 100
  if (v === 0) return <span className="font-medium text-[var(--success)]">Bateu certinho</span>
  return (
    <span className="font-medium" style={{ color: v > 0 ? "var(--stock)" : "var(--destructive)" }}>
      {v > 0 ? `Sobrou ${moeda(v)}` : `Faltou ${moeda(-v)}`}
    </span>
  )
}

// Caixa do dia: abrir com o troco, sangria/suprimento e fechar contando a gaveta.
export function Caixa() {
  const { empresaId } = useEmpresa()
  const { operador, equipe } = useOperador()
  const papel = operador?.papel
  const podeUsar = papel === "Dono" || papel === "Gerente" || papel === "Caixa"

  const [caixa, setCaixa] = useState(null)
  const [movimentos, setMovimentos] = useState([])
  const [resumo, setResumo] = useState(null)
  const [historico, setHistorico] = useState([])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState(null)
  const [atualizando, setAtualizando] = useState(false)

  const [valorAbertura, setValorAbertura] = useState("")
  const [movimento, setMovimento] = useState(null) // "sangria" | "suprimento"
  const [fechando, setFechando] = useState(false)
  const [detalhe, setDetalhe] = useState(null)

  useEffect(() => {
    carregar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [empresaId])

  const nomeDe = (id) => equipe?.find((m) => m.usuario_id === id)?.nome_exibicao || ""

  async function carregar() {
    if (!empresaId) return
    setCarregando(true)
    const [resAberto, resHist] = await Promise.all([buscarCaixaAberto(), listarCaixasFechados()])
    if (resAberto.error || resHist.error) {
      setErro(resAberto.error ?? resHist.error)
      setCarregando(false)
      return
    }
    setHistorico(resHist.data)
    setCaixa(resAberto.data)
    if (resAberto.data) await carregarTurno(resAberto.data)
    else {
      setMovimentos([])
      setResumo(null)
    }
    setErro(null)
    setCarregando(false)
  }

  async function carregarTurno(cx, movs) {
    setAtualizando(true)
    const lista = movs ?? (await listarMovimentos(cx.id)).data
    setMovimentos(lista)
    const { data, error } = await calcularResumoCaixa({ caixa: cx, movimentos: lista })
    if (error) alert("Erro ao calcular o caixa: " + error)
    setResumo(data)
    setAtualizando(false)
  }

  async function handleAbrir(e) {
    e.preventDefault()
    const { data, error } = await abrirCaixa({ empresaId, valorAbertura: Number(valorAbertura) || 0 })
    if (error) {
      alert(error)
      carregar()
      return
    }
    registrarAuditoria({ acao: "abrir", entidade: "caixa", entidadeId: data.id, entidadeNome: `Caixa aberto com ${moeda(data.valorAbertura)}`, empresaId })
    setValorAbertura("")
    setCaixa(data)
    carregarTurno(data, [])
  }

  if (!podeUsar) return <p className="text-muted-foreground">Só Dono, Gerente ou Caixa usam o caixa.</p>
  if (carregando) return <p className="text-muted-foreground">Carregando caixa...</p>
  if (erro) return <p className="text-red-500">Erro ao carregar o caixa: {erro}</p>

  return (
    <div className="lg-canvas space-y-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="lg-eyebrow">Finanças</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight sm:text-4xl">Caixa</h1>
          <p className="mt-1 text-sm text-muted-foreground">Abra com o troco, tire ou coloque dinheiro e feche contando a gaveta.</p>
        </div>
        {caixa && (
          <div className="flex flex-wrap gap-2">
            <Button variant="ghost" size="icon" title="Atualizar" disabled={atualizando} onClick={() => carregarTurno(caixa, movimentos)}>
              <RefreshCw className={`h-4 w-4 ${atualizando ? "animate-spin" : ""}`} />
            </Button>
            <Button variant="outline" className="gap-2" onClick={() => setMovimento("sangria")}>
              <ArrowUpFromLine className="h-4 w-4" />Sangria
            </Button>
            <Button variant="outline" className="gap-2" onClick={() => setMovimento("suprimento")}>
              <ArrowDownToLine className="h-4 w-4" />Suprimento
            </Button>
            <Button variant="signal" className="gap-2" disabled={!resumo} onClick={() => setFechando(true)}>
              <Lock className="h-4 w-4" />Fechar caixa
            </Button>
          </div>
        )}
      </div>

      {!caixa ? (
        <form onSubmit={handleAbrir} className="lg-glass mx-auto max-w-md space-y-4 rounded-2xl p-6 text-center">
          <LockOpen className="mx-auto h-7 w-7 text-muted-foreground" />
          <div>
            <p className="text-lg font-semibold">O caixa está fechado</p>
            <p className="mt-1 text-sm text-muted-foreground">Quanto de troco tem na gaveta agora?</p>
          </div>
          <Input
            type="number"
            step="0.01"
            min="0"
            inputMode="decimal"
            placeholder="0,00"
            aria-label="Valor de abertura"
            className="text-center text-lg"
            value={valorAbertura}
            onChange={(e) => setValorAbertura(e.target.value)}
          />
          <Button type="submit" variant="signal" className="w-full gap-2">
            <Wallet className="h-4 w-4" />Abrir caixa
          </Button>
        </form>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
          <section className="lg-glass rounded-2xl p-5">
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-semibold">Dinheiro na gaveta</h2>
              <span className="text-xs text-muted-foreground">
                Aberto {dataHora(caixa.abertoEm)}{nomeDe(caixa.abertoPor) ? ` por ${nomeDe(caixa.abertoPor)}` : ""}
              </span>
            </div>
            {!resumo ? (
              <p className="text-sm text-muted-foreground">Calculando...</p>
            ) : (
              <>
                <Linha label="Troco da abertura" valor={resumo.abertura} />
                <Linha label="Vendas em dinheiro" valor={resumo.vendasDinheiro} sinal="+" />
                <Linha label="Outros recebimentos em dinheiro" valor={resumo.receitasDinheiro} sinal="+" />
                <Linha label="Suprimentos" valor={resumo.suprimentos} sinal="+" />
                <Linha label="Devoluções em dinheiro" valor={resumo.devolucoesDinheiro} sinal="-" />
                <Linha label="Despesas pagas em dinheiro" valor={resumo.despesasDinheiro} sinal="-" />
                <Linha label="Sangrias" valor={resumo.sangrias} sinal="-" />
                <Linha label="Deve ter na gaveta" valor={resumo.esperado} forte />
              </>
            )}
          </section>

          <div className="space-y-4">
            <section className="lg-solid rounded-2xl p-5">
              <h2 className="mb-2 font-semibold">Vendido no turno</h2>
              {!resumo ? (
                <p className="text-sm text-muted-foreground">Calculando...</p>
              ) : (
                <>
                  <p className="font-display text-2xl font-semibold tabular-nums">{moeda(resumo.totalVendido)}</p>
                  <p className="mb-2 text-xs text-muted-foreground">{resumo.qtdVendas} venda{resumo.qtdVendas === 1 ? "" : "s"}</p>
                  {Object.entries(resumo.porForma).map(([forma, valor]) => (
                    <Linha key={forma} label={NOMES_FORMA[forma] ?? forma} valor={valor} />
                  ))}
                </>
              )}
            </section>

            <section className="lg-solid rounded-2xl p-5">
              <h2 className="mb-2 font-semibold">Sangrias e suprimentos</h2>
              {movimentos.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nenhum ainda.</p>
              ) : (
                <div className="divide-y divide-border">
                  {movimentos.map((m) => (
                    <div key={m.id} className="flex items-center justify-between py-2 text-sm">
                      <div className="min-w-0">
                        <p className="font-medium">{m.tipo === "sangria" ? "Sangria" : "Suprimento"}</p>
                        <p className="truncate text-xs text-muted-foreground">
                          {dataHora(m.criadoEm)}{m.motivo ? ` · ${m.motivo}` : ""}
                        </p>
                      </div>
                      <span className="font-mono tabular-nums" style={{ color: m.tipo === "sangria" ? "var(--destructive)" : "var(--success)" }}>
                        {m.tipo === "sangria" ? "- " : "+ "}{moeda(m.valor)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      <section className="space-y-3">
        <h2 className="flex items-center gap-2 font-semibold"><History className="h-4 w-4 text-muted-foreground" />Caixas fechados</h2>
        <div className="lg-glass overflow-hidden rounded-2xl">
          {historico.length === 0 ? (
            <p className="px-6 py-10 text-center text-sm text-muted-foreground">Nenhum caixa fechado ainda.</p>
          ) : (
            <div className="divide-y divide-border">
              {historico.map((h) => (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => setDetalhe(h)}
                  className="flex w-full flex-col gap-1 px-5 py-3 text-left hover:bg-muted/40 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{dataHora(h.abertoEm)} até {dataHora(h.fechadoEm)}</p>
                    <p className="text-xs text-muted-foreground">
                      {nomeDe(h.fechadoPor) ? `Fechado por ${nomeDe(h.fechadoPor)} · ` : ""}
                      vendeu {moeda(h.resumo?.totalVendido)}
                    </p>
                  </div>
                  <div className="text-sm sm:text-right">
                    <p className="font-mono tabular-nums">Contado {moeda(h.valorContado)}</p>
                    <Diferenca valor={(h.valorContado ?? 0) - (h.valorEsperado ?? 0)} />
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      <MovimentoDialog
        tipo={movimento}
        onOpenChange={(v) => !v && setMovimento(null)}
        onSalvar={async ({ valor, motivo }) => {
          const { data, error } = await lancarMovimento({ empresaId, caixaId: caixa.id, tipo: movimento, valor, motivo })
          if (error) {
            alert("Erro: " + error)
            return false
          }
          registrarAuditoria({
            acao: movimento,
            entidade: "caixa",
            entidadeId: caixa.id,
            entidadeNome: `${movimento === "sangria" ? "Sangria" : "Suprimento"} de ${moeda(data.valor)}${motivo ? " — " + motivo : ""}`,
            empresaId,
          })
          const lista = [...movimentos, data]
          carregarTurno(caixa, lista)
          return true
        }}
      />

      <FecharDialog
        open={fechando}
        onOpenChange={setFechando}
        resumo={resumo}
        onFechar={async ({ valorContado, observacao }) => {
          // Recalcula na hora pra pegar venda feita com a tela aberta.
          const { data: final, error: e1 } = await calcularResumoCaixa({ caixa, movimentos })
          if (e1) {
            alert("Erro ao calcular o caixa: " + e1)
            return
          }
          const { data, error } = await fecharCaixa({ caixa, valorContado, resumo: final, observacao, usuarioId: operador?.id })
          if (error) {
            alert(error)
            return
          }
          const dif = Math.round((valorContado - final.esperado) * 100) / 100
          registrarAuditoria({
            acao: "fechar",
            entidade: "caixa",
            entidadeId: caixa.id,
            entidadeNome: `Caixa fechado: contado ${moeda(valorContado)}, esperado ${moeda(final.esperado)}${dif ? ` (diferença ${moeda(dif)})` : ""}`,
            empresaId,
          })
          setFechando(false)
          setCaixa(null)
          setResumo(null)
          setMovimentos([])
          setHistorico((prev) => [data, ...prev])
          setDetalhe(data)
        }}
      />

      <DetalheDialog caixa={detalhe} nomeDe={nomeDe} onOpenChange={(v) => !v && setDetalhe(null)} />
    </div>
  )
}

function MovimentoDialog({ tipo, onOpenChange, onSalvar }) {
  const [valor, setValor] = useState("")
  const [motivo, setMotivo] = useState("")
  const [salvando, setSalvando] = useState(false)

  useEffect(() => {
    if (tipo) {
      setValor("")
      setMotivo("")
    }
  }, [tipo])

  async function enviar(e) {
    e.preventDefault()
    const v = Number(valor)
    if (!v || v <= 0) return
    setSalvando(true)
    const ok = await onSalvar({ valor: v, motivo: motivo.trim() })
    setSalvando(false)
    if (ok) onOpenChange(false)
  }

  return (
    <Dialog open={!!tipo} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{tipo === "sangria" ? "Sangria (tirar dinheiro)" : "Suprimento (colocar troco)"}</DialogTitle>
          <p className="text-sm text-muted-foreground">
            {tipo === "sangria" ? "Dinheiro que saiu da gaveta, por exemplo pra guardar ou levar pro banco." : "Dinheiro que entrou na gaveta sem ser venda, por exemplo mais troco."}
          </p>
        </DialogHeader>
        <form onSubmit={enviar} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="mov-valor">Valor (R$)</Label>
            <Input id="mov-valor" type="number" step="0.01" min="0" inputMode="decimal" autoFocus value={valor} onChange={(e) => setValor(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="mov-motivo">Motivo (opcional)</Label>
            <Input id="mov-motivo" placeholder={tipo === "sangria" ? "Ex: Guardado no cofre" : "Ex: Troco extra"} value={motivo} onChange={(e) => setMotivo(e.target.value)} />
          </div>
          <DialogFooter>
            <Button type="submit" variant="signal" className="w-full" disabled={salvando || !(Number(valor) > 0)}>
              {salvando ? "Salvando..." : "Salvar"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function FecharDialog({ open, onOpenChange, resumo, onFechar }) {
  const [contado, setContado] = useState("")
  const [observacao, setObservacao] = useState("")
  const [salvando, setSalvando] = useState(false)

  useEffect(() => {
    if (open) {
      setContado("")
      setObservacao("")
    }
  }, [open])

  const preenchido = contado !== "" && Number(contado) >= 0
  const dif = preenchido && resumo ? Number(contado) - resumo.esperado : 0

  async function enviar(e) {
    e.preventDefault()
    if (!preenchido) return
    setSalvando(true)
    await onFechar({ valorContado: Number(contado), observacao: observacao.trim() })
    setSalvando(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Fechar caixa</DialogTitle>
          <p className="text-sm text-muted-foreground">Conte o dinheiro da gaveta e digite o total.</p>
        </DialogHeader>
        <form onSubmit={enviar} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="fechar-contado">Dinheiro contado (R$)</Label>
            <Input id="fechar-contado" type="number" step="0.01" min="0" inputMode="decimal" autoFocus className="text-lg" value={contado} onChange={(e) => setContado(e.target.value)} />
          </div>
          {preenchido && resumo && (
            <div className="rounded-xl bg-muted/50 px-3 py-2 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Deveria ter</span>
                <span className="font-mono tabular-nums">{moeda(resumo.esperado)}</span>
              </div>
              <div className="mt-1 text-right"><Diferenca valor={dif} /></div>
            </div>
          )}
          <div className="space-y-2">
            <Label htmlFor="fechar-obs">Observação (opcional)</Label>
            <Textarea id="fechar-obs" rows={2} placeholder="Ex: faltou R$ 5 do troco de uma venda" value={observacao} onChange={(e) => setObservacao(e.target.value)} />
          </div>
          <DialogFooter>
            <Button type="submit" variant="signal" className="w-full" disabled={salvando || !preenchido}>
              {salvando ? "Fechando..." : "Fechar caixa"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function DetalheDialog({ caixa, nomeDe, onOpenChange }) {
  const r = caixa?.resumo
  return (
    <Dialog open={!!caixa} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Caixa #{caixa?.id}</DialogTitle>
          <p className="text-sm text-muted-foreground">
            {dataHora(caixa?.abertoEm)} até {dataHora(caixa?.fechadoEm)}
            {caixa && nomeDe(caixa.fechadoPor) ? ` · fechado por ${nomeDe(caixa.fechadoPor)}` : ""}
          </p>
        </DialogHeader>
        {r && (
          <div>
            <Linha label="Troco da abertura" valor={r.abertura} />
            <Linha label="Vendas em dinheiro" valor={r.vendasDinheiro} sinal="+" />
            <Linha label="Outros recebimentos em dinheiro" valor={r.receitasDinheiro} sinal="+" />
            <Linha label="Suprimentos" valor={r.suprimentos} sinal="+" />
            <Linha label="Devoluções em dinheiro" valor={r.devolucoesDinheiro} sinal="-" />
            <Linha label="Despesas pagas em dinheiro" valor={r.despesasDinheiro} sinal="-" />
            <Linha label="Sangrias" valor={r.sangrias} sinal="-" />
            <Linha label="Deveria ter" valor={r.esperado} forte />
            <Linha label="Contado" valor={caixa.valorContado} />
            <div className="pt-1 text-right text-sm"><Diferenca valor={(caixa.valorContado ?? 0) - (caixa.valorEsperado ?? 0)} /></div>
            <div className="mt-4 border-t border-border pt-3">
              <p className="text-sm font-medium">Vendido: {moeda(r.totalVendido)} em {r.qtdVendas} venda{r.qtdVendas === 1 ? "" : "s"}</p>
              {Object.entries(r.porForma ?? {}).map(([forma, valor]) => (
                <Linha key={forma} label={NOMES_FORMA[forma] ?? forma} valor={valor} />
              ))}
            </div>
            {caixa.observacao && <p className="mt-3 rounded-xl bg-muted/50 px-3 py-2 text-sm">{caixa.observacao}</p>}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
