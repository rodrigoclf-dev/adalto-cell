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
import { Plus, Search } from "lucide-react"

const NOME_CLIENTE_AVULSO = "Avulsos"

export const STATUS_LISTA = [
  "Aguardando avaliação",
  "Aguardando peça",
  "Em conserto",
  "Pronto p/ retirada",
  "Entregue",
  "Cancelado",
]

export function OSFormDialog({ clientes, onAddOS, onEditOS, osEditando, trigger, open, onOpenChange }) {
  const [internalOpen, setInternalOpen] = useState(false)
  const isControlled = open !== undefined
  const dialogOpen = isControlled ? open : internalOpen
  const setOpen = isControlled ? onOpenChange : setInternalOpen

  const [modo, setModo] = useState("cadastrado") // "cadastrado" | "avulso"
  const [clienteId, setClienteId] = useState("")
  const [buscaCliente, setBuscaCliente] = useState("")
  const [clienteNomeAvulso, setClienteNomeAvulso] = useState("")
  const [clienteTelefoneAvulso, setClienteTelefoneAvulso] = useState("")
  const [aparelho, setAparelho] = useState("")
  const [defeito, setDefeito] = useState("")
  const [observacoes, setObservacoes] = useState("")
  const [valorOrcado, setValorOrcado] = useState("")
  const [valorFinal, setValorFinal] = useState("")
  const [status, setStatus] = useState(STATUS_LISTA[0])

  const isEditMode = !!osEditando

  const clientesFiltrados = clientes.filter((c) =>
    c.nome.toLowerCase().includes(buscaCliente.toLowerCase())
  )

  useEffect(() => {
    if (dialogOpen && osEditando) {
      setModo(osEditando.clienteId ? "cadastrado" : "avulso")
      setClienteId(osEditando.clienteId ? String(osEditando.clienteId) : "")
      setAparelho(osEditando.aparelho)
      setDefeito(osEditando.defeito)
      setObservacoes(osEditando.observacoes ?? "")
      setValorOrcado(String(osEditando.valorOrcado ?? ""))
      setValorFinal(String(osEditando.valorFinal ?? ""))
      setStatus(osEditando.status)
    } else if (dialogOpen && !osEditando) {
      resetForm()
    }
  }, [dialogOpen, osEditando])

  function resetForm() {
    setModo("cadastrado")
    setClienteId("")
    setBuscaCliente("")
    setClienteNomeAvulso("")
    setClienteTelefoneAvulso("")
    setAparelho("")
    setDefeito("")
    setObservacoes("")
    setValorOrcado("")
    setValorFinal("")
    setStatus(STATUS_LISTA[0])
  }

  function handleSubmit(e) {
    e.preventDefault()

    if (!aparelho.trim() || !defeito.trim()) return
    if (modo === "cadastrado" && !clienteId) return

    let clienteInfo
    if (modo === "cadastrado") {
      const cliente = clientes.find((c) => String(c.id) === clienteId)
      clienteInfo = {
        clienteId: cliente.id,
        clienteNome: cliente.nome,
        clienteTelefone: cliente.telefone,
      }
    } else {
      const clienteAvulso = clientes.find(
        (c) => c.nome.trim().toLowerCase() === NOME_CLIENTE_AVULSO.toLowerCase()
      )
      clienteInfo = {
        clienteId: clienteAvulso?.id ?? null,
        clienteNome: NOME_CLIENTE_AVULSO,
        clienteTelefone: null,
      }
    }

    const dadosOS = {
      ...clienteInfo,
      aparelho: aparelho.trim(),
      defeito: defeito.trim(),
      observacoes: observacoes.trim() || null,
      valorOrcado: Number(valorOrcado) || 0,
      valorFinal: Number(valorFinal) || 0,
      status,
    }

    if (isEditMode) {
      onEditOS({ ...osEditando, ...dadosOS })
    } else {
      onAddOS(dadosOS)
    }

    resetForm()
    setOpen(false)
  }

  return (
    <Dialog open={dialogOpen} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button className="gap-2">
            <Plus className="h-4 w-4" />
            Nova OS
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{isEditMode ? "Editar ordem de serviço" : "Nova ordem de serviço"}</DialogTitle>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-2 rounded-lg bg-muted p-1">
          <button
            type="button"
            onClick={() => setModo("cadastrado")}
            className={`rounded-md py-1.5 text-sm font-medium transition-colors ${
              modo === "cadastrado" ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Cliente cadastrado
          </button>
          <button
            type="button"
            onClick={() => setModo("avulso")}
            className={`rounded-md py-1.5 text-sm font-medium transition-colors ${
              modo === "avulso" ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Cliente avulso
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {modo === "cadastrado" ? (
            <div className="space-y-2">
              <Label>Cliente</Label>
              <Select
                value={clienteId}
                onValueChange={setClienteId}
                onOpenChange={(v) => {
                  if (!v) setBuscaCliente("")
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecione o cliente" />
                </SelectTrigger>
                <SelectContent>
                  <div
                    className="sticky -top-1 z-10 mb-1 bg-popover p-1.5"
                    onPointerDown={(e) => e.stopPropagation()}
                    onKeyDown={(e) => e.stopPropagation()}
                  >
                    <div className="relative">
                      <Search className="absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        placeholder="Buscar cliente..."
                        value={buscaCliente}
                        onChange={(e) => setBuscaCliente(e.target.value)}
                        className="h-8 pl-7 text-sm"
                        autoFocus
                      />
                    </div>
                  </div>
                  {clientesFiltrados.map((c) => (
                    <SelectItem key={c.id} value={String(c.id)}>
                      {c.nome}
                    </SelectItem>
                  ))}
                  {clientesFiltrados.length === 0 && (
                    <p className="py-3 text-center text-sm text-muted-foreground">
                      Nenhum cliente encontrado.
                    </p>
                  )}
                </SelectContent>
              </Select>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground pt-1">
              Esta OS será registrada para o cliente <span className="text-foreground font-medium">Avulsos</span>.
            </p>
          )}

          <div className="space-y-2">
            <Label htmlFor="aparelho">Aparelho</Label>
            <Input
              id="aparelho"
              placeholder="Ex: iPhone 13, Galaxy S23..."
              value={aparelho}
              onChange={(e) => setAparelho(e.target.value)}
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="defeito">Defeito relatado</Label>
            <Textarea
              id="defeito"
              placeholder="Ex: Tela quebrada, não liga, bateria viciada..."
              value={defeito}
              onChange={(e) => setDefeito(e.target.value)}
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="observacoes">Observações internas (opcional)</Label>
            <Textarea
              id="observacoes"
              placeholder="Ex: peça encomendada, senha do aparelho..."
              value={observacoes}
              onChange={(e) => setObservacoes(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="valorOrcado">Valor de custo (R$)</Label>
              <Input
                id="valorOrcado"
                type="number"
                step="0.01"
                min="0"
                placeholder="0,00"
                value={valorOrcado}
                onChange={(e) => setValorOrcado(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="valorFinal">Valor final (R$)</Label>
              <Input
                id="valorFinal"
                type="number"
                step="0.01"
                min="0"
                placeholder="0,00"
                value={valorFinal}
                onChange={(e) => setValorFinal(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label>Status</Label>
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {STATUS_LISTA.map((s) => (
                  <SelectItem key={s} value={s}>
                    {s}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit">{isEditMode ? "Salvar alterações" : "Abrir OS"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}