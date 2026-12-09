import { useEffect, useMemo, useState } from "react"
import { Loader2, Play } from "lucide-react"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { supabase } from "@/lib/supabase"
import { LABEL_FORMA_PAGAMENTO, registrarVenda } from "@/lib/vendas"
import { registrarAuditoria } from "@/lib/auditoria"

const AVULSO = "Avulsos"
const brl = (v) => Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })

/** "Lançar" um serviço de mão de obra que foi FEITO: vira venda (Vendas, Agenda, Financeiro, Relatórios). */
export function LancarServicoDialog({ servico, empresaId, aberto, aoFechar, aoLancado }) {
  const [clientes, setClientes] = useState([])
  const [busca, setBusca] = useState("")
  const [clienteId, setClienteId] = useState("")
  const [quantidade, setQuantidade] = useState("1")
  const [valor, setValor] = useState("")
  const [detalhe, setDetalhe] = useState("")
  const [forma, setForma] = useState("dinheiro")
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState(null)

  useEffect(() => {
    if (!aberto || !servico) return
    setQuantidade("1"); setValor(String(servico.preco ?? "")); setDetalhe(""); setForma("dinheiro"); setErro(null); setBusca("")
    supabase.from("clientes").select("id, nome, telefone").order("nome").then(({ data }) => {
      const lista = data ?? []
      setClientes(lista)
      const avulso = lista.find((c) => c.nome.trim().toLowerCase() === AVULSO.toLowerCase())
      setClienteId(avulso ? String(avulso.id) : "")
    })
  }, [aberto, servico])

  const filtrados = useMemo(() => {
    const q = busca.trim().toLowerCase()
    const lista = q ? clientes.filter((c) => `${c.nome} ${c.telefone ?? ""}`.toLowerCase().includes(q)) : clientes
    return lista.slice(0, 60)
  }, [clientes, busca])

  const preco = Number(String(valor).replace(",", ".")) || 0
  const qtd = Math.max(1, parseInt(quantidade, 10) || 1)
  const total = preco * qtd

  async function lancar() {
    setErro(null)
    if (!clienteId) return setErro(`Escolha o cliente (ou cadastre um cliente "${AVULSO}" em Clientes).`)
    if (preco <= 0) return setErro("Coloque o valor cobrado.")
    setSalvando(true)
    const cliente = clientes.find((c) => String(c.id) === clienteId)
    const nome = `Mão de obra - ${servico.nome}${detalhe.trim() ? ` (${detalhe.trim()})` : ""}`
    const { data, erro, avisos } = await registrarVenda({
      empresaId, clienteId: Number(clienteId), clienteNome: cliente?.nome, formaPagamento: forma,
      itens: [{ produtoId: null, nome, preco, custoUnitario: 0, quantidade: qtd }],
    })
    setSalvando(false)
    if (erro) return setErro(erro)
    registrarAuditoria({ acao: "criar", entidade: "venda", entidadeId: data.id, entidadeNome: `${nome} — ${brl(total)}`, empresaId })
    aoLancado?.({ venda: data, avisos })
    aoFechar()
  }

  return (
    <Dialog open={aberto} onOpenChange={(v) => !v && aoFechar()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Lançar serviço feito</DialogTitle>
          <DialogDescription>{servico?.nome}: entra em Vendas, na Agenda e no Financeiro.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label>Cliente</Label>
            <Input placeholder="Buscar cliente..." value={busca} onChange={(e) => setBusca(e.target.value)} />
            <Select value={clienteId} onValueChange={setClienteId}>
              <SelectTrigger><SelectValue placeholder="Escolha o cliente" /></SelectTrigger>
              <SelectContent>
                {filtrados.map((c) => <SelectItem key={c.id} value={String(c.id)}>{c.nome}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="ls-det">Detalhe <span className="font-normal text-muted-foreground">(opcional)</span></Label>
            <Input id="ls-det" placeholder="Ex.: iPhone 11, troca de conector" value={detalhe} maxLength={80} onChange={(e) => setDetalhe(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="ls-valor">Valor cobrado (R$)</Label>
              <Input id="ls-valor" inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="ls-qtd">Quantidade</Label>
              <Input id="ls-qtd" inputMode="numeric" value={quantidade} onChange={(e) => setQuantidade(e.target.value)} />
            </div>
          </div>
          <div className="space-y-2">
            <Label>Forma de pagamento</Label>
            <Select value={forma} onValueChange={setForma}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {Object.entries(LABEL_FORMA_PAGAMENTO).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center justify-between rounded-lg bg-muted/50 px-3 py-2">
            <span className="text-sm text-muted-foreground">Total</span>
            <span className="text-lg font-bold">{brl(total)}</span>
          </div>
          {erro && <p className="text-sm text-red-500">{erro}</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={aoFechar}>Cancelar</Button>
          <Button onClick={lancar} disabled={salvando} className="gap-2">
            {salvando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />} Lançar {brl(total)}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
