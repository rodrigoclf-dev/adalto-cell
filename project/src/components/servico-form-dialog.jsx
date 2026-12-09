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
import { Hammer, Plus } from "lucide-react"

// Formulário (criar/editar) de um serviço de mão de obra: nome, descrição
// e preço. Aproveita o mesmo padrão visual do cadastro de produto/OS.
export function ServicoFormDialog({
  onAddServico,
  onEditServico,
  servicoEditando,
  open,
  onOpenChange,
  trigger,
}) {
  const [internalOpen, setInternalOpen] = useState(false)
  const isControlled = open !== undefined
  const dialogOpen = isControlled ? open : internalOpen
  const setOpen = isControlled ? onOpenChange : setInternalOpen

  const [nome, setNome] = useState("")
  const [descricao, setDescricao] = useState("")
  const [preco, setPreco] = useState("")

  const isEditMode = !!servicoEditando

  useEffect(() => {
    if (dialogOpen && servicoEditando) {
      setNome(servicoEditando.nome)
      setDescricao(servicoEditando.descricao ?? "")
      setPreco(String(servicoEditando.preco ?? ""))
    } else if (dialogOpen && !servicoEditando) {
      setNome("")
      setDescricao("")
      setPreco("")
    }
  }, [dialogOpen, servicoEditando])

  function handleSubmit(e) {
    e.preventDefault()

    const precoNum = Number(preco)

    if (!nome.trim() || !precoNum || precoNum < 0) return

    const dadosServico = {
      nome: nome.trim(),
      descricao: descricao.trim() || null,
      preco: precoNum,
    }

    if (isEditMode) {
      onEditServico({ ...servicoEditando, ...dadosServico })
    } else {
      onAddServico(dadosServico)
    }

    setOpen(false)
  }

  return (
    <Dialog open={dialogOpen} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button className="gap-2">
            <Plus className="h-4 w-4" />
            Novo serviço
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-500/15 text-violet-400">
              <Hammer className="h-4 w-4" />
            </span>
            {isEditMode ? "Editar serviço" : "Novo serviço"}
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="nomeServico">Nome do serviço</Label>
            <Input
              id="nomeServico"
              placeholder="Ex: Troca de tela, Manutenção, Formatação..."
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="descricaoServico">Descrição (opcional)</Label>
            <Textarea
              id="descricaoServico"
              placeholder="Detalhes do serviço, peças inclusas, tempo previsto..."
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              rows={3}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="precoServico">Preço / valor (R$)</Label>
            <Input
              id="precoServico"
              type="number"
              step="0.01"
              min="0"
              placeholder="0,00"
              value={preco}
              onChange={(e) => setPreco(e.target.value)}
              required
            />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit">{isEditMode ? "Salvar alterações" : "Salvar serviço"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}