import { useState, useEffect } from "react"
import { NotasPromissorias as NotasPromissoriasCard } from "@/components/notas-promissorias"
import { supabase } from "@/lib/supabase"
import { useEmpresa } from "@/contexts/empresa-context"
import { carregarVendasCompletas } from "@/lib/vendas"
import { clienteParaFront } from "@/pages/vendas"

// Página própria pra Notas Promissórias — antes isso vivia no rodapé de
// Vendas e exigia rolar a página inteira pra achar. Agora é um item de
// menu com acesso direto, independente do cluster de botões flutuantes.
export function NotasPromissoriasPage({ clientes: clientesMemoria = [], vendas: vendasMemoria = [] }) {
  const { empresaId } = useEmpresa()
  const [configLoja, setConfigLoja] = useState(null)
  // Clientes e vendas do banco (antes vinham da memória do site: abrindo esta tela direto,
  // a lista de clientes vinha vazia ou com clientes de exemplo).
  const [clientesDb, setClientesDb] = useState(null)
  const [vendasDb, setVendasDb] = useState(null)
  useEffect(() => {
    if (!empresaId) return
    supabase.from("clientes").select("*").order("nome").then(({ data }) => data && setClientesDb(data.map(clienteParaFront)))
    carregarVendasCompletas().then(({ data }) => data && setVendasDb(data))
  }, [empresaId])
  const clientes = clientesDb ?? clientesMemoria
  const vendas = vendasDb ?? vendasMemoria

  useEffect(() => {
    if (!empresaId) return

    async function carregarConfig() {
      const { data, error } = await supabase
        .from("configuracoes")
        .select("nome_loja, cidade, chave_pix, logo_url, endereco, whatsapp")
        .eq("empresa_id", empresaId)
        .maybeSingle()

      if (!error && data) {
        setConfigLoja({
          nomeLoja: data.nome_loja,
          cidade: data.cidade,
          chavePix: data.chave_pix,
          logoUrl: data.logo_url,
          endereco: data.endereco,
          whatsapp: data.whatsapp,
        })
      }
    }
    carregarConfig()
  }, [empresaId])

  return (
    <div className="space-y-6">
      <div>
        <p className="lg-eyebrow">Cobrança</p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight sm:text-4xl">Notas promissórias</h1>
        <p className="text-sm text-muted-foreground">Parcelas a receber, vencimentos e cobranças</p>
      </div>

      <NotasPromissoriasCard clientes={clientes} vendas={vendas} configLoja={configLoja} />
    </div>
  )
}
