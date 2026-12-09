-- Adiciona os campos "o que foi comprado" e "forma de pagamento combinada"
-- na tabela de notas promissórias. Rode uma vez no SQL Editor do Supabase.

alter table notas_promissorias
  add column if not exists itens_comprados text,
  add column if not exists forma_pagamento text;

-- forma_pagamento aceita: 'pix' | 'dinheiro' | 'cartao' | 'parcelado'
