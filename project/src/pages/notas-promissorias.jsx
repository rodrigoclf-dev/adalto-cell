import { useState, useEffect } from "react"
import { NotasPromissorias as NotasPromissoriasCard } from "@/components/notas-promissorias"
import { supabase } from "@/lib/supabase"

// Página própria pra Notas Promissórias — antes isso vivia no rodapé de
// Vendas e exigia rolar a página inteira pra achar. Agora é um item de
// menu com acesso direto, independente do cluster de botões flutuantes.
export function NotasPromissoriasPage({ clientes, vendas }) {
  const [configLoja, setConfigLoja] = useState(null)

  useEffect(() => {
    async function carregarConfig() {
      const { data, error } = await supabase
        .from("configuracoes")
        .select("*")
        .eq("id", 1)
        .single()

      if (!error) {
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
  }, [])

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Notas promissórias</h1>
        <p className="text-sm text-muted-foreground">Parcelas a receber, vencimentos e cobranças</p>
      </div>

      <NotasPromissoriasCard clientes={clientes} vendas={vendas} configLoja={configLoja} />
    </div>
  )
}
