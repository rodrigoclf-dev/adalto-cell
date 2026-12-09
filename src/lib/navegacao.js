import { Home, Package, Boxes, Users, Users2, ShoppingCart, Truck, BarChart3, CalendarDays, Wrench, ShieldCheck, FileSignature, CreditCard, Hammer, Wallet } from "lucide-react"
import { MODULOS } from "@/lib/permissoes"

// Extraído de app-sidebar.jsx para ser reaproveitado também pela busca
// global do topbar — mesma fonte de verdade, mesma permissão por módulo,
// nenhuma lista paralela.
export const NAV_GROUPS = [
  {
    label: null,
    items: [
      { title: "Dashboard", url: "/", icon: Home, modulo: MODULOS.DASHBOARD, accent: "var(--signal)" },
    ],
  },
  {
    label: "Vendas",
    items: [
      { title: "Vendas", url: "/vendas", icon: ShoppingCart, modulo: MODULOS.VENDAS, accent: "var(--success)" },
      { title: "Maquininha", url: "/maquininha", icon: CreditCard, modulo: MODULOS.MAQUININHA, accent: "var(--success)" },
      { title: "Notas promissórias", url: "/notas-promissorias", icon: FileSignature, modulo: MODULOS.NOTAS_PROMISSORIAS, accent: "var(--success)" },
    ],
  },
  {
    label: "Estoque",
    items: [
      { title: "Produtos", url: "/produtos", icon: Package, modulo: MODULOS.PRODUTOS, accent: "var(--stock)" },
      { title: "Estoque", url: "/estoque", icon: Boxes, modulo: MODULOS.ESTOQUE, accent: "var(--stock)" },
      { title: "Compras", url: "/compras", icon: Truck, modulo: MODULOS.COMPRAS, accent: "var(--stock)" },
    ],
  },
  {
    label: "Clientes",
    items: [
      { title: "Clientes", url: "/clientes", icon: Users, modulo: MODULOS.CLIENTES, accent: "var(--people)" },
      { title: "Agenda", url: "/agenda", icon: CalendarDays, modulo: MODULOS.AGENDA, accent: "var(--people)" },
      { title: "Assistência", url: "/assistencia", icon: Wrench, modulo: MODULOS.ASSISTENCIA, accent: "var(--people)" },
      { title: "Mão de Obra", url: "/mao-de-obra", icon: Hammer, modulo: MODULOS.MAO_DE_OBRA, accent: "var(--people)" },
    ],
  },
  {
    label: "Gestão",
    items: [
      { title: "Financeiro", url: "/financeiro", icon: Wallet, modulo: MODULOS.FINANCEIRO, accent: "var(--success)" },
      { title: "Relatórios", url: "/relatorios", icon: BarChart3, modulo: MODULOS.RELATORIOS, accent: "var(--signal)" },
      { title: "Equipe", url: "/equipe", icon: Users2, modulo: MODULOS.EQUIPE, accent: "var(--people)" },
      { title: "Auditoria", url: "/auditoria", icon: ShieldCheck, modulo: MODULOS.AUDITORIA, accent: "var(--signal)" },
    ],
  },
]

// Lista achatada — usada pelo filtro de permissões da sidebar e pela
// categoria "Navegação" da busca global.
export const NAV_ITEMS_FLAT = NAV_GROUPS.flatMap((g) => g.items)
