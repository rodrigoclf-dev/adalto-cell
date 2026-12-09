// src/components/nota-promissoria-form-dialog.jsx
import { useState, useEffect } from "react"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { FileSignature } from "lucide-react"

// clientes: array vindo do App (mesmo formato usado em Vendas.jsx)
// vendas: array vindo do App (mesmo formato usado em Vendas.jsx)
// onCreate(parcelas[]): recebe o array de parcelas já calculadas e cuida de salvar no Supabase
export function NotaPromissoriaFormDialog({ clientes, vendas, onCreate }) {
  const [open, setOpen] = useState(false)

  const [origem, setOrigem] = useState("avulso") // "avulso" | "vinculado"
  const [clienteId, setClienteId] = useState("")
  const [vendaId, setVendaId] = useState("")

  const [nomeDevedor, setNomeDevedor] = useState("")
  const [cpfDevedor, setCpfDevedor] = useState("")
  const [itensComprados, setItensComprados] = useState("")
  const [formaPagamento, setFormaPagamento] = useState("pix") // "pix" | "dinheiro" | "cartao" | "parcelado"
  const [valorTotal, setValorTotal] = useState("")
  const [totalParcelas, setTotalParcelas] = useState("1")
  const [primeiroVencimento, setPrimeiroVencimento] = useState("")
  const [intervaloDias, setIntervaloDias] = useState("30")
  const [observacoes, setObservacoes] = useState("")

  const vendasDoCliente = vendas.filter((v) => String(v.clienteId) === String(clienteId))

  useEffect(() => {
    if (!open) resetForm()
  }, [open])

  // Ao escolher um cliente vinculado, já puxa o nome dele
  useEffect(() => {
    if (origem === "vinculado" && clienteId) {
      const cliente = clientes.find((c) => String(c.id) === String(clienteId))
      if (cliente) setNomeDevedor(cliente.nome)
    }
  }, [clienteId, origem, clientes])

  // Ao escolher uma venda específica, sugere o valor e os itens dela
  useEffect(() => {
    if (vendaId) {
      const venda = vendas.find((v) => String(v.id) === String(vendaId))
      if (venda) {
        setValorTotal(String(venda.total))
        if (venda.itens?.length) {
          setItensComprados(
            venda.itens.map((i) => `${i.quantidade}x ${i.nome}`).join(", ")
          )
        }
      }
    }
  }, [vendaId, vendas])

  function resetForm() {
    setOrigem("avulso")
    setClienteId("")
    setVendaId("")
    setNomeDevedor("")
    setCpfDevedor("")
    setItensComprados("")
    setFormaPagamento("pix")
    setValorTotal("")
    setTotalParcelas("1")
    setPrimeiroVencimento("")
    setIntervaloDias("30")
    setObservacoes("")
  }

  function handleSubmit(e) {
    e.preventDefault()

    if (!nomeDevedor.trim() || !valorTotal || !primeiroVencimento) return

    const valor = Number(valorTotal)
    const qtdParcelas = formaPagamento === "parcelado" ? Math.max(1, Number(totalParcelas) || 1) : 1
    const intervalo = Math.max(0, Number(intervaloDias) || 0)
    const valorParcela = Math.round((valor / qtdParcelas) * 100) / 100

    const parcelas = Array.from({ length: qtdParcelas }, (_, i) => {
      const vencimento = new Date(primeiroVencimento + "T00:00:00")
      vencimento.setDate(vencimento.getDate() + i * intervalo)

      // ajusta a última parcela pra fechar o total certinho (evita diferença de centavos)
      const isUltima = i === qtdParcelas - 1
      const somaAnteriores = valorParcela * i
      const valorDestaParcela = isUltima
        ? Math.round((valor - somaAnteriores) * 100) / 100
        : valorParcela

      return {
        clienteId: origem === "vinculado" && clienteId ? Number(clienteId) : null,
        vendaId: origem === "vinculado" && vendaId ? Number(vendaId) : null,
        nomeDevedor: nomeDevedor.trim(),
        cpfDevedor: cpfDevedor.trim() || null,
        itensComprados: itensComprados.trim() || null,
        formaPagamento,
        valor: valorDestaParcela,
        numeroParcela: i + 1,
        totalParcelas: qtdParcelas,
        dataVencimento: vencimento.toISOString().slice(0, 10),
        observacoes: observacoes.trim() || null,
      }
    })

    onCreate(parcelas)
    setOpen(false)
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" className="gap-2">
          <FileSignature className="h-4 w-4" />
          Nova nota promissória
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Nova nota promissória</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label>Origem</Label>
            <Select value={origem} onValueChange={(v) => { setOrigem(v); setClienteId(""); setVendaId("") }}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="avulso">Avulsa (preencher na hora)</SelectItem>
                <SelectItem value="vinculado">Vincular a cliente/venda</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {origem === "vinculado" && (
            <>
              <div className="space-y-2">
                <Label>Cliente</Label>
                <Select value={clienteId} onValueChange={setClienteId}>
                  <SelectTrigger><SelectValue placeholder="Selecione o cliente" /></SelectTrigger>
                  <SelectContent>
                    {clientes.map((c) => (
                      <SelectItem key={c.id} value={String(c.id)}>{c.nome}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {clienteId && vendasDoCliente.length > 0 && (
                <div className="space-y-2">
                  <Label>Venda (opcional, só pra puxar o valor)</Label>
                  <Select value={vendaId} onValueChange={setVendaId}>
                    <SelectTrigger><SelectValue placeholder="Nenhuma venda específica" /></SelectTrigger>
                    <SelectContent>
                      {vendasDoCliente.map((v) => (
                        <SelectItem key={v.id} value={String(v.id)}>
                          {new Date(v.data).toLocaleDateString("pt-BR")} — R$ {v.total.toLocaleString("pt-BR")}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </>
          )}

          <div className="space-y-2">
            <Label htmlFor="nomeDevedor">Nome do devedor</Label>
            <Input
              id="nomeDevedor"
              placeholder="Nome completo"
              value={nomeDevedor}
              onChange={(e) => setNomeDevedor(e.target.value)}
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="cpfDevedor">CPF/CNPJ (opcional)</Label>
            <Input
              id="cpfDevedor"
              placeholder="000.000.000-00"
              value={cpfDevedor}
              onChange={(e) => setCpfDevedor(e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="itensComprados">O que comprou</Label>
            <Textarea
              id="itensComprados"
              placeholder="Ex: 1x capinha de celular, 1x película"
              value={itensComprados}
              onChange={(e) => setItensComprados(e.target.value)}
              rows={2}
            />
          </div>

          <div className="space-y-2">
            <Label>Forma de pagamento</Label>
            <Select value={formaPagamento} onValueChange={setFormaPagamento}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="pix">Pix</SelectItem>
                <SelectItem value="dinheiro">Dinheiro</SelectItem>
                <SelectItem value="cartao">Cartão</SelectItem>
                <SelectItem value="parcelado">Parcelado</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className={formaPagamento === "parcelado" ? "grid grid-cols-2 gap-4" : ""}>
            <div className="space-y-2">
              <Label htmlFor="valorTotal">Valor total (R$)</Label>
              <Input
                id="valorTotal"
                type="number"
                step="0.01"
                min="0"
                placeholder="0,00"
                value={valorTotal}
                onChange={(e) => setValorTotal(e.target.value)}
                required
              />
            </div>
            {formaPagamento === "parcelado" && (
              <div className="space-y-2">
                <Label htmlFor="totalParcelas">Nº de parcelas</Label>
                <Input
                  id="totalParcelas"
                  type="number"
                  min="1"
                  value={totalParcelas}
                  onChange={(e) => setTotalParcelas(e.target.value)}
                />
              </div>
            )}
          </div>

          <div className={formaPagamento === "parcelado" && Number(totalParcelas) > 1 ? "grid grid-cols-2 gap-4" : ""}>
            <div className="space-y-2">
              <Label htmlFor="primeiroVencimento">
                {formaPagamento === "parcelado" ? "1º vencimento" : "Vencimento"}
              </Label>
              <Input
                id="primeiroVencimento"
                type="date"
                value={primeiroVencimento}
                onChange={(e) => setPrimeiroVencimento(e.target.value)}
                required
              />
            </div>
            {formaPagamento === "parcelado" && Number(totalParcelas) > 1 && (
              <div className="space-y-2">
                <Label htmlFor="intervaloDias">Intervalo (dias)</Label>
                <Input
                  id="intervaloDias"
                  type="number"
                  min="0"
                  value={intervaloDias}
                  onChange={(e) => setIntervaloDias(e.target.value)}
                />
              </div>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="observacoes">Observações (opcional)</Label>
            <Textarea
              id="observacoes"
              placeholder="Ex: referente à compra de..."
              value={observacoes}
              onChange={(e) => setObservacoes(e.target.value)}
            />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit">
              Gerar nota{formaPagamento === "parcelado" && Number(totalParcelas) > 1 ? "s" : ""}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}