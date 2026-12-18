# ERP para Lanchonete e Pastelaria — Demonstração

Versão de demonstração do Trabalho de Conclusão de Curso: um ERP para lanchonetes e pastelarias que integra pedidos, cozinha, entregas, estoque, financeiro e controle de acesso por perfil.

Esta versão roda apenas no navegador. A API Django foi substituída por um simulador em memória (`services/demo/`), alimentado com dados gravados do backend real. As alterações feitas durante a navegação ficam só na aba aberta, e fechar a aba restaura o cenário inicial.

O sistema completo (backend Django, PostgreSQL, Docker e CI) está em [TCC_erp](https://github.com/carlosbearzotti/TCC_erp).

## Acesso

Na tela de login, use os botões de acesso rápido ou entre com um dos usuários abaixo. A senha de todos é `demo1234`.

| Usuário | Perfil | O que mostrar |
| --- | --- | --- |
| `admin` | Administrador | Painel de vendas, financeiro, cardápio, estoque, equipe, permissões e robôs de automação |
| `atendente` | Atendente | Novo pedido e pedidos do balcão: pagamento, troco e fechamento do expediente |
| `cozinheiro` | Cozinha | Fila de preparo em colunas (na fila, no fogo, prontos) |
| `entregador` | Entregador | Turno, disponibilidade e confirmação de entrega por PIN (pedido de exemplo: `2468`) |
| `cliente` | Cliente | Cardápio, carrinho, pedido para retirada ou entrega e acompanhamento |

O cardápio do cliente também é acessível sem login em `/cliente`.

## Funcionalidades

- Fluxo de pedidos com estados validados: criado, confirmado, em preparo, pronto, entregue e finalizado.
- Fila da cozinha atualizada automaticamente.
- Delivery com atribuição de entregador, PIN de confirmação e registro de falha de entrega.
- Lançamento automático da receita no financeiro ao finalizar um pedido.
- Painel com faturamento por dia, canal e forma de pagamento, além de meta mensal.
- Ficha técnica dos produtos, com baixa de insumos no estoque.
- Matriz de permissões por perfil (RBAC) e trilha de auditoria.

## Tecnologias

Next.js 16, React 19, TypeScript, Tailwind CSS 4, SWR e Recharts.

## Executando localmente

```bash
npm ci
npm run dev
```

Acesse http://localhost:3000.

## Publicação na Vercel

Importe o repositório na Vercel sem configuração adicional: o framework é detectado automaticamente e não há variáveis de ambiente.

## Autor

Carlos Eduardo Bearzotti da Silva — [GitHub](https://github.com/carlosbearzotti) · [LinkedIn](https://www.linkedin.com/in/carloseduardobearzotti)
