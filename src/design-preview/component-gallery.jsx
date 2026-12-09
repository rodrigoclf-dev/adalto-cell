import { useState } from "react"
import {
  Plus, Trash2, Download, ChevronDown, Inbox, Wrench, Check,
  Search, Bell, Settings, User, Calendar, ShoppingCart, Wallet,
  Boxes, Truck, Users, LayoutGrid,
} from "lucide-react"
import {
  Button,
  IconButton,
  Card,
  Badge,
  Input,
  Label,
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent,
  Dialog,
  DialogTrigger,
  DialogContent,
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  Alert,
  Skeleton,
  Spinner,
  EmptyState,
} from "./ui"

function Secao({ titulo, descricao, children }) {
  return (
    <section className="flex flex-col gap-4">
      <div>
        <h3 className="dp-display text-[15px] font-semibold text-[var(--dp-text)]">{titulo}</h3>
        {descricao && <p className="mt-0.5 text-[13px] text-[var(--dp-text-muted)]">{descricao}</p>}
      </div>
      {children}
    </section>
  )
}

const ICONES = [Search, Bell, Settings, User, Calendar, ShoppingCart, Wallet, Boxes, Truck, Users, LayoutGrid, Wrench]

export function ComponentGallery() {
  const [loadingDemo, setLoadingDemo] = useState(false)
  const [selecionado, setSelecionado] = useState("pix")

  return (
    <div className="dp-enter flex w-full flex-col gap-10 px-1 pb-16">
      <Secao titulo="Botões" descricao="Peso visual por hierarquia de ação, não por tamanho.">
        <Card className="flex flex-wrap items-center gap-3 p-5" hover={false}>
          <Button variant="primary">Nova venda</Button>
          <Button variant="secondary">Exportar</Button>
          <Button variant="ghost">Cancelar</Button>
          <Button variant="danger">Excluir</Button>
          <Button variant="primary" disabled>Processando…</Button>
          <IconButton variant="secondary"><Plus className="h-4 w-4" /></IconButton>
          <IconButton variant="ghost"><Trash2 className="h-4 w-4" /></IconButton>
        </Card>
      </Secao>

      <Secao titulo="Cards" descricao="Acento opcional por módulo — mesma forma, identidade coerente.">
        <div className="grid gap-3 sm:grid-cols-3">
          <Card className="p-5" accent="var(--dp-signal)">
            <p className="text-[13px] text-[var(--dp-text-faint)]">Vendas hoje</p>
            <p className="dp-mono mt-1 text-2xl font-semibold text-[var(--dp-text)]">R$ 4.230</p>
          </Card>
          <Card className="p-5" accent="var(--dp-stock)">
            <p className="text-[13px] text-[var(--dp-text-faint)]">Produtos ativos</p>
            <p className="dp-mono mt-1 text-2xl font-semibold text-[var(--dp-text)]">318</p>
          </Card>
          <Card className="p-5" accent="var(--dp-people)">
            <p className="text-[13px] text-[var(--dp-text-faint)]">Clientes atendidos</p>
            <p className="dp-mono mt-1 text-2xl font-semibold text-[var(--dp-text)]">42</p>
          </Card>
        </div>
      </Secao>

      <Secao titulo="Inputs & selects">
        <Card className="grid gap-4 p-5 sm:grid-cols-2" hover={false}>
          <div className="flex flex-col gap-1.5">
            <Label>Nome do cliente</Label>
            <Input placeholder="Ex: João da Silva" />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label>Forma de pagamento</Label>
            <Select defaultValue="pix">
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="pix">Pix</SelectItem>
                <SelectItem value="cartao">Cartão</SelectItem>
                <SelectItem value="dinheiro">Dinheiro</SelectItem>
                <SelectItem value="boleto">Boleto</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </Card>
      </Secao>

      <Secao titulo="Ícones" descricao="Um único peso de traço (1.75) e uma única grade de tamanho — nunca misturar estilos.">
        <Card className="flex flex-wrap gap-2 p-5" hover={false}>
          {ICONES.map((Icone, idx) => (
            <span
              key={idx}
              className="flex h-10 w-10 items-center justify-center rounded-[var(--dp-radius-md)] text-[var(--dp-text-muted)] transition-colors hover:bg-[var(--dp-surface-3)] hover:text-[var(--dp-text)]"
            >
              <Icone className="h-[18px] w-[18px]" strokeWidth={1.75} />
            </span>
          ))}
        </Card>
      </Secao>

      <Secao titulo="Seleção" descricao="Estado de escolha — contorno de acento e marca de check, sem depender só da cor.">
        <Card className="flex flex-wrap gap-2.5 p-5" hover={false}>
          {[
            { id: "pix", label: "Pix" },
            { id: "cartao", label: "Cartão" },
            { id: "dinheiro", label: "Dinheiro" },
          ].map((op) => {
            const ativo = selecionado === op.id
            return (
              <button
                key={op.id}
                onClick={() => setSelecionado(op.id)}
                className="dp-focus-ring flex items-center gap-2 rounded-[var(--dp-radius-pill)] px-4 py-2 text-[13px] font-medium transition-all"
                style={{
                  background: ativo ? "color-mix(in srgb, var(--dp-signal) 10%, var(--dp-surface))" : "var(--dp-surface-3)",
                  color: ativo ? "var(--dp-signal)" : "var(--dp-text-muted)",
                  boxShadow: ativo ? "inset 0 0 0 1.5px var(--dp-signal)" : "inset 0 0 0 1px transparent",
                  transitionDuration: "var(--dp-dur)",
                  transitionTimingFunction: "var(--dp-ease)",
                }}
              >
                {ativo && <Check className="h-3.5 w-3.5" strokeWidth={2.25} />}
                {op.label}
              </button>
            )
          })}
        </Card>
      </Secao>

      <Secao titulo="Badges" descricao="Status usa a mesma paleta de acentos do restante do produto.">
        <Card className="flex flex-wrap gap-2 p-5" hover={false}>
          <Badge tone="money">Pago</Badge>
          <Badge tone="alert">Vencido</Badge>
          <Badge tone="stock">Estoque baixo</Badge>
          <Badge tone="people">Em atendimento</Badge>
          <Badge tone="signal">Novo</Badge>
          <Badge tone="neutral">Arquivado</Badge>
        </Card>
      </Secao>

      <Secao titulo="Tabela" descricao="Compacta, com respiro — não uma grade densa de planilha.">
        <Card className="overflow-hidden p-0" hover={false}>
          <table className="w-full text-left text-[13px]">
            <thead>
              <tr className="border-b border-[var(--dp-border-soft)] text-[12px] text-[var(--dp-text-faint)]">
                <th className="px-5 py-3 font-medium">Produto</th>
                <th className="px-5 py-3 font-medium">Categoria</th>
                <th className="px-5 py-3 font-medium">Estoque</th>
                <th className="px-5 py-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {[
                ["iPhone 13 128GB", "Smartphone", "12", "money", "Em estoque"],
                ["Película 3D universal", "Acessório", "4", "stock", "Estoque baixo"],
                ["Fone Bluetooth X20", "Acessório", "0", "alert", "Esgotado"],
              ].map((row, idx) => (
                <tr key={idx} className="border-b border-[var(--dp-border-soft)] last:border-0 transition-colors hover:bg-[var(--dp-surface-2)]">
                  <td className="px-5 py-3 text-[var(--dp-text)]">{row[0]}</td>
                  <td className="px-5 py-3 text-[var(--dp-text-muted)]">{row[1]}</td>
                  <td className="dp-mono px-5 py-3 text-[var(--dp-text)]">{row[2]}</td>
                  <td className="px-5 py-3"><Badge tone={row[3]}>{row[4]}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </Secao>

      <Secao titulo="Modal, dropdown & tabs">
        <Card className="flex flex-wrap items-center gap-3 p-5" hover={false}>
          <Dialog>
            <DialogTrigger asChild>
              <Button variant="secondary">Abrir modal</Button>
            </DialogTrigger>
            <DialogContent title="Nova despesa" description="Lance uma conta a pagar avulsa.">
              <div className="flex flex-col gap-3">
                <div className="flex flex-col gap-1.5">
                  <Label>Descrição</Label>
                  <Input placeholder="Ex: Conta de energia" />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label>Valor</Label>
                  <Input placeholder="R$ 0,00" />
                </div>
                <div className="mt-2 flex justify-end gap-2">
                  <Button variant="ghost">Cancelar</Button>
                  <Button variant="primary">Salvar</Button>
                </div>
              </div>
            </DialogContent>
          </Dialog>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="secondary" className="gap-1.5">
                Ações <ChevronDown className="h-3.5 w-3.5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuItem><Download className="h-3.5 w-3.5" /> Exportar CSV</DropdownMenuItem>
              <DropdownMenuItem>Duplicar</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem>Excluir</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <Tabs defaultValue="a">
            <TabsList>
              <TabsTrigger value="a">Ativos</TabsTrigger>
              <TabsTrigger value="b">Arquivados</TabsTrigger>
            </TabsList>
          </Tabs>
        </Card>
      </Secao>

      <Secao titulo="Alertas">
        <div className="flex flex-col gap-3">
          <Alert tone="info" title="Sincronização concluída">Todos os produtos foram atualizados com o fornecedor.</Alert>
          <Alert tone="success" title="Venda registrada">O recibo foi enviado por Pix para o cliente.</Alert>
          <Alert tone="warning" title="Estoque baixo">5 produtos estão com menos de 3 unidades.</Alert>
          <Alert tone="danger" title="Pagamento recusado">O cartão do cliente foi recusado pela maquininha.</Alert>
        </div>
      </Secao>

      <Secao titulo="Carregamento & estado vazio">
        <div className="grid gap-3 sm:grid-cols-2">
          <Card className="flex flex-col gap-3 p-5" hover={false}>
            <div className="flex items-center gap-3">
              <Skeleton className="h-10 w-10 rounded-full" />
              <div className="flex flex-1 flex-col gap-2">
                <Skeleton className="h-3 w-2/3" />
                <Skeleton className="h-3 w-1/3" />
              </div>
            </div>
            <Button
              variant="secondary"
              size="sm"
              className="mt-1 w-fit gap-2"
              onClick={() => setLoadingDemo((v) => !v)}
            >
              {loadingDemo && <Spinner />}
              {loadingDemo ? "Carregando…" : "Simular carregamento"}
            </Button>
          </Card>

          <Card className="p-2" hover={false}>
            <EmptyState
              icon={Inbox}
              title="Nenhuma ordem de serviço"
              description="Quando um cliente trouxer um aparelho para reparo, ele aparece aqui."
              action={
                <Button variant="secondary" size="sm" className="gap-2">
                  <Wrench className="h-3.5 w-3.5" /> Abrir OS
                </Button>
              }
            />
          </Card>
        </div>
      </Secao>
    </div>
  )
}
