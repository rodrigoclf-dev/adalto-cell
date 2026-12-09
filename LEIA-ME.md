# Sistema de permissões por cargo — o que mudou

## Como aplicar
1. Copie os arquivos deste zip para os mesmos caminhos dentro de
   `/home/rodri/Site Da Loja` (todos são **novos arquivos ou substituições
   diretas** de arquivos existentes — não é um patch/diff).
2. No Supabase (Painel > SQL Editor > New query), rode o conteúdo de
   `supabase/migration_permissoes_por_cargo.sql`.
3. Teste logando com um usuário de cada papel (Dono, Gerente, Caixa,
   Estoquista, Funcionário) e confira: menu lateral, acesso direto por URL
   às páginas que o papel não deveria ver, e as operações de
   criar/editar/excluir em cada módulo.

## Arquivos novos
- `src/lib/permissoes.js` — matriz fixa de permissões por papel (única fonte
  de verdade no frontend).
- `src/components/requer-permissao.jsx` — bloqueia acesso direto por URL a
  um módulo que o papel não pode ver (redireciona para `/`).
- `supabase/migration_permissoes_por_cargo.sql` — proteção de verdade, no
  banco (RLS por operação + papel).

## Arquivos alterados
- `src/App.jsx` — cada rota sensível agora é envolvida por
  `<RequerPermissao modulo="...">`. `CustoVisibilityProvider` foi movido pra
  dentro do `OperadorProvider` (agora depende do papel do operador).
  `RotaProtegida` **não foi tocada**.
- `src/components/app-sidebar.jsx` — menu lateral só mostra os módulos que o
  papel logado pode ver; botão "Configurações" só aparece para quem tem
  permissão.
- `src/contexts/operador-context.jsx` — ganhou os hooks `usePermissao()` e
  `usePodeVerCustoLucro()`, ambos derivados do papel real (nunca de
  localStorage). Identidade automática do operador não mudou.
- `src/contexts/custo-visibility.jsx` — deixou de ser um toggle puramente
  visual. Agora `custoVisivel` sempre depende de `podeVerCustoLucro(papel)`
  (fixo em Dono por enquanto); quem não tem permissão nunca vê custo/lucro,
  mesmo tentando alternar o botão.

## Correções feitas na mesma migration
- **Bug corrigido**: a proteção "empresa não pode ficar sem Dono" dentro de
  `gerenciar_usuario_empresa` tinha um erro de sintaxe (alias inexistente
  `d.papel`, faltando `and`) — provavelmente quebrava em runtime. Corrigido
  sem mudar a regra em si.
- **Ajuste de consistência encontrado durante a implementação**: o módulo
  Agenda permite Caixa ver/criar (fechamento de caixa e "gasto rápido"), mas
  a Agenda lê/grava direto na tabela `despesas`. Por isso o Caixa passou a
  ter ver/criar em Despesas também (antes eu tinha marcado como bloqueado) —
  senão o fechamento de caixa do Caixa quebraria.

## O que NÃO foi tocado
- Edge Functions do Mercado Pago (`mp-webhook`, `mp-criar-cobranca`,
  `mp-cobrar-maquininha`, `mp-listar-dispositivos`).
- Tabelas `empresas` e `usuarios_empresas` (cadastro/aprovação/SuperAdmin).
- `rota-protegida.jsx` (fluxo de autenticação/empresa continua idêntico).
- Nenhuma tabela nova, nenhuma dependência nova, nenhuma migration aplicada
  automaticamente — você decide quando rodar.

## Ponto de atenção para testar
- Em `assistencia.jsx`, finalizar uma Ordem de Serviço como venda faz um
  `insert` direto na tabela `vendas`. Funcionário/Estoquista têm permissão
  para **editar** uma OS, mas **não** têm permissão de `insert` em `vendas`
  na nova RLS — se esse fluxo específico for usado por esses papéis hoje,
  essa operação vai falhar e precisa de um ajuste pontual (me avise se for o
  caso e eu resolvo).
