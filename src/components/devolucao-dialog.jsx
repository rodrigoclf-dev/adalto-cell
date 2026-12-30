import { useEffect, useState } from "react"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Undo2, Ban } from "lucide-react"
import { useEmpresa } from "@/contexts/empresa-context"
import { registrarDevolucao, FORMAS_ESTORNO } from "@/lib/vendas"
import { registrarAuditoria } from "@/lib/auditoria"

function reais(v) {
  return `R$ ${Number(v).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

// Devolução de itens de uma venda, ou cancelamento da venda inteira
// (cancelamento = devolve tudo e marca a venda como cancelada).
export function DevolucaoDialog({ venda, cancelamento = false, open, onOpenChange, onConcluido }) {
  const { empresaId } = useEmpresa()
  const [qtds, setQtds] = useState({})
  const [motivo, setMotivo] = useState("")
  const [formaEstorno, setFormaEstorno] = useState("dinheiro")
  const [salvando, setSalvando] = useState(false)

  const itensDisponiveis = (venda?.itens ?? []).filter((i) => Number(i.quantidade) > 0)

  useEffect(() => {
    if (!open || !venda) return
    const inicial = {}
    for (const i of itensDisponiveis) inicial[i.itemId] = cancelamento ? Number(i.quantidade) : 0
    setQtds(inicial)
    setMotivo("")
    setFormaEstorno(venda.formaPagamento === "pix" ? "pix" : ["credito", "debito", "maquininha"].includes(venda.formaPagamento) ? "cartao" : "dinheiro")
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, venda?.id, cancelamento])

  if (!venda) return null

  const itensDevolver = itensDisponiveis
    .map((i) => ({ ...i, quantidade: Math.min(Number(i.quantidade), Math.max(0, Number(qtds[i.itemId]) || 0)) }))
    .filter((i) => i.quantidade > 0)
  const valor = Math.min(venda.total, itensDevolver.reduce((s, i) => s + i.preco * i.quantidade, 0))
  const fiado = venda.formaPagamento === "fiado"

  async function confirmar() {
    if (!itensDevolver.length) return
    setSalvando(true)
    const { data, erro, avisos } = await registrarDevolucao({
      empresaId,
      venda,
      itensDevolver,
      motivo: cancelamento ? motivo || "Venda cancelada" : motivo,
      formaEstorno: fiado ? null : formaEstorno,
      cancelamento,
    })
    setSalvando(false)
    if (erro) {
      alert(erro)
      return
    }
    registrarAuditoria({
      acao: cancelamento ? "cancelar" : "devolucao",
      entidade: "venda",
      entidadeId: venda.id,
      entidadeNome: `${cancelamento ? "Cancelamento" : "Devolução"} da venda de ${venda.clienteNome} — ${reais(valor)}`,
      empresaId,
    })
    if (avisos?.length) alert("Feito, mas atenção: " + avisos.join(", ") + ".")
    onConcluido?.(data)
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {cancelamento ? <Ban className="h-4 w-4 text-[var(--destructive)]" /> : <Undo2 className="h-4 w-4 text-[var(--signal)]" />}
            {cancelamento ? `Cancelar venda #${venda.id}` : `Devolução da venda #${venda.id}`}
          </DialogTitle>
          <p className="text-sm text-muted-foreground">
            {cancelamento
              ? "Todos os itens voltam pro estoque, o valor sai do faturamento e o cliente recebe o estorno."
              : "Escolha o que o cliente está devolvendo. O estoque volta e o valor é estornado."}
          </p>
        </DialogHeader>

        <div className="space-y-2">
          {itensDisponiveis.map((i) => (
            <div key={i.itemId} className="flex items-center gap-3 rounded-lg border border-border px-3 py-2">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{i.nome}</p>
                <p className="text-xs text-muted-foreground">
                  {i.quantidade} vendido{i.quantidade > 1 ? "s" : ""} · {reais(i.preco)} cada
                </p>
              </div>
              <Input
                type="number"
                min="0"
                max={i.quantidade}
                className="w-20"
                disabled={cancelamento}
                value={qtds[i.itemId] ?? 0}
                onChange={(e) => setQtds((prev) => ({ ...prev, [i.itemId]: e.target.value }))}
              />
            </div>
          ))}
        </div>

        <div className="space-y-2">
          <Label htmlFor="dev-motivo">Motivo {cancelamento ? "(opcional)" : ""}</Label>
          <Textarea id="dev-motivo" rows={2} placeholder="Ex: defeito, desistência, troca de modelo..." value={motivo} onChange={(e) => setMotivo(e.target.value)} />
        </div>

        {fiado ? (
          <p className="text-sm text-muted-foreground">Venda no fiado: o valor só sai do que o cliente ainda deve.</p>
        ) : (
          <div className="space-y-2">
            <Label>Como o cliente recebe de volta</Label>
            <Select value={formaEstorno} onValueChange={setFormaEstorno}>
              <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                {Object.entries(FORMAS_ESTORNO).map(([id, label]) => (
                  <SelectItem key={id} value={id}>{label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        <div className="flex items-center justify-between border-t border-border pt-3">
          <span className="text-sm text-muted-foreground">Valor a estornar</span>
          <span className="font-mono text-xl font-bold tabular-nums">{reais(valor)}</span>
        </div>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="outline" onClick={() => onOpenChange(false)}>Voltar</Button>
          <Button
            variant={cancelamento ? "destructive" : "default"}
            disabled={salvando || itensDevolver.length === 0}
            onClick={confirmar}
          >
            {salvando ? "Salvando..." : cancelamento ? "Cancelar venda" : "Confirmar devolução"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
