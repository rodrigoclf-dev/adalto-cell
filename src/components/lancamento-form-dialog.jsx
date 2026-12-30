import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Plus, ArrowUpCircle, ArrowDownCircle } from "lucide-react"
import { CATEGORIAS_FINANCEIRO, FORMAS_PAGAMENTO } from "@/lib/financeiro"

// Sem "lancamento": cria (com opção de repetir todo mês).
// Com "lancamento" + open/onOpenChange: edita esse lançamento (onSalvar).
export function LancamentoFormDialog({ onCriar, lancamento, open: openControlado, onOpenChange, onSalvar, tipoInicial }) {
  const [openInterno, setOpenInterno] = useState(false)
  const controlado = openControlado !== undefined
  const open = controlado ? openControlado : openInterno
  const setOpen = (v) => (controlado ? onOpenChange?.(v) : setOpenInterno(v))
  const editando = !!lancamento
  const [salvando, setSalvando] = useState(false)
  const [repetir, setRepetir] = useState("1")

  const [tipo, setTipo] = useState("despesa") // "despesa" | "receita"
  const [descricao, setDescricao] = useState("")
  const [valor, setValor] = useState("")
  const [categoria, setCategoria] = useState(CATEGORIAS_FINANCEIRO[0])
  const [formaPagamento, setFormaPagamento] = useState(FORMAS_PAGAMENTO[0])
  const [dataVencimento, setDataVencimento] = useState("")
  const [jaPago, setJaPago] = useState(false)

  useEffect(() => {
    if (!open) return
    if (lancamento) {
      setTipo(lancamento.tipo)
      setDescricao(lancamento.descricao ?? "")
      setValor(String(lancamento.valor ?? ""))
      setCategoria(lancamento.categoria ?? CATEGORIAS_FINANCEIRO[0])
      setFormaPagamento(lancamento.formaPagamento ?? FORMAS_PAGAMENTO[0])
      setDataVencimento(lancamento.dataVencimento ?? "")
      setJaPago(lancamento.status === "Pago")
    } else if (tipoInicial) {
      setTipo(tipoInicial)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, lancamento?.id])

  function resetForm() {
    setRepetir("1")
    setTipo("despesa")
    setDescricao("")
    setValor("")
    setCategoria(CATEGORIAS_FINANCEIRO[0])
    setFormaPagamento(FORMAS_PAGAMENTO[0])
    setDataVencimento("")
    setJaPago(false)
  }

  async function handleSubmit(e) {
    e.preventDefault()
    const valorNum = Number(valor)
    if (!descricao || !valorNum || valorNum <= 0 || salvando) return

    setSalvando(true)
    const dados = {
      tipo,
      descricao,
      valor: valorNum,
      categoria,
      formaPagamento,
      dataVencimento: dataVencimento || null,
      jaPago,
      repeticoes: editando ? 1 : Math.max(1, Number(repetir) || 1),
    }
    if (editando) await onSalvar?.(lancamento, dados)
    else await onCriar(dados)
    setSalvando(false)
    resetForm()
    setOpen(false)
  }

  return (
    <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) resetForm() }}>
      {!controlado && (
        <DialogTrigger asChild>
          <Button className="gap-2">
            <Plus className="h-4 w-4" />
            Novo lançamento
          </Button>
        </DialogTrigger>
      )}
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{editando ? "Editar lançamento" : "Novo lançamento financeiro"}</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              variant={tipo === "despesa" ? "default" : "outline"}
              className="gap-2"
              onClick={() => setTipo("despesa")}
            >
              <ArrowDownCircle className="h-4 w-4" />
              Conta a pagar
            </Button>
            <Button
              type="button"
              variant={tipo === "receita" ? "default" : "outline"}
              className="gap-2"
              onClick={() => setTipo("receita")}
            >
              <ArrowUpCircle className="h-4 w-4" />
              Conta a receber
            </Button>
          </div>

          <div className="space-y-2">
            <Label htmlFor="descricao">Descrição</Label>
            <Input
              id="descricao"
              placeholder={tipo === "despesa" ? "Ex: Conta de luz, aluguel..." : "Ex: Serviço prestado, recebimento avulso..."}
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              autoFocus
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="valor">Valor (R$)</Label>
              <Input
                id="valor"
                type="number"
                step="0.01"
                min="0"
                placeholder="0,00"
                value={valor}
                onChange={(e) => setValor(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label>Categoria</Label>
              <Select value={categoria} onValueChange={setCategoria}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CATEGORIAS_FINANCEIRO.map((c) => (
                    <SelectItem key={c} value={c}>{c}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="vencimento">Vencimento</Label>
              <Input
                id="vencimento"
                type="date"
                value={dataVencimento}
                onChange={(e) => setDataVencimento(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label>Forma de pagamento</Label>
              <Select value={formaPagamento} onValueChange={setFormaPagamento}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {FORMAS_PAGAMENTO.map((f) => (
                    <SelectItem key={f} value={f}>{f}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {!editando && (
            <div className="space-y-2">
              <Label>Repetir</Label>
              <Select value={repetir} onValueChange={setRepetir}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="1">Não repete</SelectItem>
                  {[2, 3, 6, 12, 24].map((n) => (
                    <SelectItem key={n} value={String(n)}>Todo mês, {n} vezes</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {Number(repetir) > 1 && (
                <p className="text-xs text-muted-foreground">
                  Cria {repetir} lançamentos, um por mês{dataVencimento ? " a partir do vencimento escolhido" : " a partir de hoje"}. Bom pra aluguel, internet, parcelas.
                </p>
              )}
            </div>
          )}

          <label className="flex items-center gap-2 text-sm text-muted-foreground">
            <input
              type="checkbox"
              checked={jaPago}
              onChange={(e) => setJaPago(e.target.checked)}
              className="h-4 w-4 rounded border-border"
            />
            {tipo === "despesa" ? "Já foi pago" : "Já foi recebido"}
            {Number(repetir) > 1 && !editando ? " (só o primeiro)" : ""}
          </label>

          <DialogFooter>
            <Button type="submit" disabled={salvando} className="w-full">
              {salvando ? "Salvando..." : "Salvar lançamento"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
