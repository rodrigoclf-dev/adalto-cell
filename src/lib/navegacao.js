import { Home, Package, Boxes, Users, Users2, ShoppingCart, Truck, BarChart3, CalendarDays, Wrench, ShieldCheck, FileSignature, CreditCard, Hammer, Wallet, FileText, Target, Building2, PackageSearch, ClipboardList, Landmark, Scale, Tags, Barcode, FileCheck, CircleHelp } from "lucide-react"
import { MODULOS } from "@/lib/permissoes"

// Extraído de app-sidebar.jsx para ser reaproveitado também pela busca
// global do topbar — mesma fonte de verdade, mesma permissão por módulo,
// nenhuma lista paralela.
export const NAV_GROUPS = [
  {
    label: null,
    items: [
      { title: "Início", url: "/", icon: Home, modulo: MODULOS.DASHBOARD, accent: "var(--signal)" },
      { title: "Ajuda e primeiros passos", url: "/ajuda", icon: CircleHelp, modulo: MODULOS.DASHBOARD, accent: "var(--signal)" },
    ],
  },
  {
    label: "Vendas",
    icon: ShoppingCart,
    items: [
      { title: "Vendas", url: "/vendas", icon: ShoppingCart, modulo: MODULOS.VENDAS, accent: "var(--success)" },
      { title: "Orçamentos", url: "/orcamentos", icon: FileText, modulo: MODULOS.VENDAS, accent: "var(--success)" },
      { title: "Preços", url: "/precos", icon: Tags, modulo: MODULOS.PRODUTOS, papeis: ["Dono", "Gerente"], accent: "var(--success)" },
      { title: "Comissões e metas", url: "/comissoes", icon: Target, modulo: MODULOS.VENDAS, accent: "var(--success)" },
      { title: "Maquininha", url: "/maquininha", icon: CreditCard, modulo: MODULOS.MAQUININHA, accent: "var(--success)" },
      { title: "Notas promissórias", url: "/notas-promissorias", icon: FileSignature, modulo: MODULOS.NOTAS_PROMISSORIAS, accent: "var(--success)" },
    ],
  },
  {
    label: "Suprimentos",
    icon: Boxes,
    items: [
      { title: "Produtos", url: "/produtos", icon: Package, modulo: MODULOS.PRODUTOS, accent: "var(--stock)" },
      { title: "Etiquetas", url: "/etiquetas", icon: Barcode, modulo: MODULOS.PRODUTOS, accent: "var(--stock)" },
      { title: "Estoque", url: "/estoque", icon: Boxes, modulo: MODULOS.ESTOQUE, accent: "var(--stock)" },
      { title: "Compras", url: "/compras", icon: Truck, modulo: MODULOS.COMPRAS, accent: "var(--stock)" },
      { title: "Fornecedores", url: "/fornecedores", icon: Building2, modulo: MODULOS.COMPRAS, accent: "var(--stock)" },
      { title: "Reposição", url: "/reposicao", icon: PackageSearch, modulo: MODULOS.ESTOQUE, accent: "var(--stock)" },
      { title: "Inventário", url: "/inventario", icon: ClipboardList, modulo: MODULOS.ESTOQUE, accent: "var(--stock)" },
    ],
  },
  {
    label: "Clientes e serviços",
    icon: Users,
    items: [
      { title: "Clientes", url: "/clientes", icon: Users, modulo: MODULOS.CLIENTES, accent: "var(--people)" },
      { title: "Agenda", url: "/agenda", icon: CalendarDays, modulo: MODULOS.AGENDA, accent: "var(--people)" },
      { title: "Assistência", url: "/assistencia", icon: Wrench, modulo: MODULOS.ASSISTENCIA, accent: "var(--people)" },
      { title: "Mão de Obra", url: "/mao-de-obra", icon: Hammer, modulo: MODULOS.MAO_DE_OBRA, accent: "var(--people)" },
    ],
  },
  {
    label: "Finanças e gestão",
    icon: Wallet,
    items: [
      { title: "Financeiro", url: "/financeiro", icon: Wallet, modulo: MODULOS.FINANCEIRO, accent: "var(--success)" },
      { title: "Caixa", url: "/caixa", icon: Landmark, modulo: MODULOS.VENDAS, papeis: ["Dono", "Gerente", "Caixa"], accent: "var(--success)" },
      { title: "DRE", url: "/dre", icon: Scale, modulo: MODULOS.RELATORIOS, papeis: ["Dono"], accent: "var(--success)" },
      { title: "Dados fiscais", url: "/dados-fiscais", icon: FileCheck, modulo: MODULOS.PRODUTOS, papeis: ["Dono", "Gerente"], accent: "var(--success)" },
      { title: "Relatórios", url: "/relatorios", icon: BarChart3, modulo: MODULOS.RELATORIOS, accent: "var(--signal)" },
      { title: "Equipe", url: "/equipe", icon: Users2, modulo: MODULOS.EQUIPE, accent: "var(--people)" },
      { title: "Auditoria", url: "/auditoria", icon: ShieldCheck, modulo: MODULOS.AUDITORIA, accent: "var(--signal)" },
    ],
  },
]

// Lista achatada — usada pelo filtro de permissões da sidebar e pela
// categoria "Navegação" da busca global.
export const NAV_ITEMS_FLAT = NAV_GROUPS.flatMap((g) => g.items)
