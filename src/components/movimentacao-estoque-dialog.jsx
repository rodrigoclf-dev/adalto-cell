import { useState, useEffect } from "react"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { ArrowDownCircle, ArrowUpCircle, SlidersHorizontal, Loader2 } from "lucide-react"
import { registrarEntrada, registrarSaida, registrarAjuste } from "@/lib/estoque"

// modo: "entrada" | "saida" | "ajuste"
const CONFIG_MODO = {
  entrada: {
    titulo: "Entrada de estoque",
    descricao: "Aumenta o estoque atual do produto e registra a movimentação.",
    icon: ArrowUpCircle,
    corIcon: "text-emerald-400",
    labelQtd: "Quantidade a adicionar",
    labelBotao: "Confirmar entrada",
  },
  saida: {
    titulo: "Saída de estoque",
    descricao: "Reduz o estoque atual do produto. Não deixa o estoque ficar negativo.",
    icon: ArrowDownCircle,
    corIcon: "text-red-400",
    labelQtd: "Quantidade a retirar",
    labelBotao: "Confirmar saída",
  },
  ajuste: {
    titulo: "Ajustar estoque",
    descricao: "Define o estoque atual como um valor exato (ex.: depois de uma contagem).",
    icon: SlidersHorizontal,
    corIcon: "text-amber-400",
    labelQtd: "Novo estoque",
    labelBotao: "Confirmar ajuste",
  },
}

export function MovimentacaoEstoqueDialog({ produto, modo, open, onOpenChange, onSucesso }) {
  const [quantidade, setQuantidade] = useState("")
  const [observacao, setObservacao] = useState("")
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState(null)

  const cfg = CONFIG_MODO[modo] ?? CONFIG_MODO.entrada
  const Icon = cfg.icon

  useEffect(() => {
    if (open) {
      setQuantidade(modo === "ajuste" ? String(produto?.estoque ?? "") : "")
      setObservacao("")
      setErro(null)
    }
  }, [open, modo, produto])

  async function handleConfirmar() {
    const valor = Number(quantidade)

    if (!produto?.id) return
    if (!Number.isFinite(valor) || (modo !== "ajuste" && valor <= 0) || (modo === "ajuste" && valor < 0)) {
      setErro("Informe uma quantidade válida.")
      return
    }

    setSalvando(true)
    setErro(null)

    let resultado
    if (modo === "entrada") {
      resultado = await registrarEntrada({
        produtoId: produto.id,
        quantidade: valor,
        origemTipo: "manual",
        observacao: observacao || null,
      })
    } else if (modo === "saida") {
      resultado = await registrarSaida({
        produtoId: produto.id,
        quantidade: valor,
        origemTipo: "manual",
        observacao: observacao || null,
      })
    } else {
      resultado = await registrarAjuste({
        produtoId: produto.id,
        novaQuantidade: valor,
        motivo: observacao || null,
      })
    }

    setSalvando(false)

    if (resultado.error) {
      setErro(resultado.error)
      return
    }

    onOpenChange(false)
    onSucesso?.()
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Icon className={`h-5 w-5 ${cfg.corIcon}`} />
            {cfg.titulo}
          </DialogTitle>
          <DialogDescription>
            {produto?.nome} {cfg.descricao}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="text-sm text-muted-foreground">
            Estoque atual: <span className="font-medium text-foreground">{produto?.estoque ?? 0} un.</span>
          </div>

          <div className="space-y-2">
            <Label htmlFor="mov-quantidade">{cfg.labelQtd}</Label>
            <Input
              id="mov-quantidade"
              type="number"
              min={modo === "ajuste" ? 0 : 1}
              value={quantidade}
              onChange={(e) => setQuantidade(e.target.value)}
              autoFocus
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="mov-obs">{modo === "ajuste" ? "Motivo (opcional)" : "Observação (opcional)"}</Label>
            <Textarea
              id="mov-obs"
              value={observacao}
              onChange={(e) => setObservacao(e.target.value)}
              placeholder={modo === "ajuste" ? "Ex.: contagem de inventário" : "Ex.: reposição de fornecedor"}
              rows={2}
            />
          </div>

          {erro && <p className="text-sm text-red-400">{erro}</p>}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={salvando}>
            Cancelar
          </Button>
          <Button onClick={handleConfirmar} disabled={salvando}>
            {salvando && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
            {cfg.labelBotao}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}