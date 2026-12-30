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
import { Plus } from "lucide-react"
import { listarListasPreco } from "@/lib/precos"

export function ClientFormDialog({
  onAddClient,
  onEditClient,
  clienteEditando,
  trigger,
  open,
  onOpenChange,
}) {
  const [internalOpen, setInternalOpen] = useState(false)
  const isControlled = open !== undefined
  const dialogOpen = isControlled ? open : internalOpen
  const setOpen = isControlled ? onOpenChange : setInternalOpen

  const [nome, setNome] = useState("")
  const [telefone, setTelefone] = useState("")
  const [email, setEmail] = useState("")
  const [cidade, setCidade] = useState("")
  const [tipo, setTipo] = useState("cadastrado")
  const [listaPrecoId, setListaPrecoId] = useState("")
  const [listas, setListas] = useState([])

  useEffect(() => {
    if (!dialogOpen) return
    listarListasPreco().then(({ data }) => setListas(data ?? []))
  }, [dialogOpen])

  const isEditMode = !!clienteEditando

  useEffect(() => {
    if (dialogOpen && clienteEditando) {
      setNome(clienteEditando.nome)
      setTelefone(clienteEditando.telefone)
      setEmail(clienteEditando.email)
      setCidade(clienteEditando.cidade)
      setTipo(clienteEditando.tipo ?? "cadastrado")
      setListaPrecoId(clienteEditando.listaPrecoId ? String(clienteEditando.listaPrecoId) : "")
    } else if (dialogOpen && !clienteEditando) {
      resetForm()
    }
  }, [dialogOpen, clienteEditando])

  function resetForm() {
    setNome("")
    setTelefone("")
    setEmail("")
    setCidade("")
    setTipo("cadastrado")
    setListaPrecoId("")
  }

  function handleSubmit(e) {
    e.preventDefault()

    if (!nome.trim()) return

    if (isEditMode) {
      onEditClient({
        ...clienteEditando,
        nome: nome.trim(),
        telefone: telefone.trim(),
        email: email.trim(),
        cidade: cidade.trim(),
        tipo,
        listaPrecoId: listaPrecoId ? Number(listaPrecoId) : null,
      })
    } else {
      onAddClient({
        id: Date.now(),
        nome: nome.trim(),
        telefone: telefone.trim(),
        email: email.trim(),
        cidade: cidade.trim(),
        tipo,
        listaPrecoId: listaPrecoId ? Number(listaPrecoId) : null,
        totalCompras: 0,
      })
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
            Novo cliente
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{isEditMode ? "Editar cliente" : "Novo cliente"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="nome">Nome completo</Label>
            <Input
              id="nome"
              placeholder="Ex: João da Silva"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="telefone">Telefone</Label>
            <Input
              id="telefone"
              placeholder="(00) 00000-0000"
              value={telefone}
              onChange={(e) => setTelefone(e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="email">E-mail</Label>
            <Input
              id="email"
              type="email"
              placeholder="joao@email.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="cidade">Cidade</Label>
            <Input
              id="cidade"
              placeholder="Ex: Luiziana"
              value={cidade}
              onChange={(e) => setCidade(e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <Label>Tipo de cliente</Label>
            <div className="flex gap-2">
              <Button
                type="button"
                variant={tipo === "cadastrado" ? "default" : "outline"}
                className="flex-1"
                onClick={() => setTipo("cadastrado")}
              >
                Cadastrado
              </Button>
              <Button
                type="button"
                variant={tipo === "avulso" ? "default" : "outline"}
                className="flex-1"
                onClick={() => setTipo("avulso")}
              >
                Avulso
              </Button>
            </div>
          </div>

          {listas.length > 0 && (
            <div className="space-y-2">
              <Label htmlFor="cliente-lista">Lista de preço</Label>
              <select
                id="cliente-lista"
                className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
                value={listaPrecoId}
                onChange={(e) => setListaPrecoId(e.target.value)}
              >
                <option value="">Preço normal</option>
                {listas.map((l) => (
                  <option key={l.id} value={String(l.id)}>
                    {l.nome}{l.ajustePercentual ? ` (${l.ajustePercentual > 0 ? "+" : ""}${l.ajustePercentual}%)` : ""}
                  </option>
                ))}
              </select>
              <p className="text-xs text-muted-foreground">Na venda pra esse cliente, já vem nessa lista.</p>
            </div>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit">{isEditMode ? "Salvar alterações" : "Salvar cliente"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}