# Japa Sushi Express — Gestão de vendas e lucro (demo)

Demonstração do **Sistema de Gestão de Vendas e Lucro — iFood e Anota AI** (TASS Dev).
Roda sem backend com pedidos simulados, mas toda a entrada de pedidos já passa pelo
mesmo código que vai tratar os pedidos reais das duas plataformas.

```
npm run dev     # http://localhost:5173  (ou qualquer servidor estático)
npm test        # normalizadores iFood/Anota AI + cálculos
```

## O que tem

| Tela | O que faz | Contrato |
|---|---|---|
| **Painel** | Lucro líquido, faturamento, ticket, custos+taxas e gastos fixos por **dia, semana ou mês**, com comparação com o período anterior; para onde vai cada real; gráficos por hora/dia; iFood × Anota AI; formas de pagamento; produtos mais vendidos; resumo mensal | F06, F07, F08, F09 |
| **Pedidos** | Todos os pedidos do período, filtro por plataforma e pagamento, detalhe com custo, comissão e lucro de cada pedido | F02, F03 |
| **Cardápio** | Os 47 itens reais da loja, **preço por plataforma**, código de cada plataforma, **custo unitário**, lucro/un e margem já descontada a comissão. Itens que chegam em pedidos e não estão no cadastro aparecem para vincular ou cadastrar | F04 |
| **Gastos** | Gastos mensais (funcionários, aluguel, água, luz, motoboys, outros), copiar do mês anterior, resultado do mês | F05, F09 |
| **Integrações** | Demo ↔ API, comissões por plataforma, checklist para ligar cada API, último payload bruto recebido | F02, F03 |

Interface pensada para celular primeiro (navegação inferior), funcionando no computador (F10).
Login (F01) fica para a versão de produção.

## Definições de cálculo (`js/finance.js`)

- **Faturamento** = itens − desconto bancado pela loja (taxa de entrega fica de fora)
- **Custo dos produtos** = custo unitário × quantidade, gravado no momento da venda
- **Taxas** = comissão da plataforma sobre os itens + taxa de pagamento online
- **Lucro bruto** = faturamento − custo − taxas
- **Lucro líquido** = lucro bruto − gastos mensais rateados pelos dias do período
- Cancelados não entram.

## Cardápio

`js/catalog.js`: preços lidos do Anota AI e do iFood em 01/12/2026. Os 27 itens em comum têm
o mesmo preço nas duas; 13 são só do iFood (Poke, Yakisoba, Shimeji, Coca 2L) e 7 só do
Anota AI. **Os custos são de exemplo** (marcados na tela) até o cliente passar os reais.

## Como os pedidos entram

```
iFood  ──webhook──▶ api/webhooks/ifood.js ─┐
                                           ├─▶ normalizeOrder() ─▶ storage ─▶ GET /api/orders ─▶ tela
Anota AI ─webhook─▶ api/webhooks/anota.js ─┘        (js/integrations/*.js)
```

- `js/integrations/ifood.js` / `anota.js`: convertem o pedido bruto de cada plataforma no
  formato interno. São usados **pela demo e pelo servidor**: a simulação gera o JSON no formato
  da plataforma e passa por eles.
- Ligação item → produto: pelo **código externo** de cada plataforma (`ext.ifood` / `ext.anota`
  no cadastro); se não houver, pelo nome; senão vai para "itens não reconhecidos".
- Na tela, **Integrações → API (produção)** troca a origem para `/api/orders`.

## Para ligar de verdade

**iFood** (Merchant API, developer.ifood.com.br)
1. App centralizado com os módulos *Order* (e *Financial* para as taxas reais).
2. Lojista autoriza o app no Portal do Parceiro.
3. Webhook: `https://<domínio>/api/webhooks/ifood`
4. Variáveis: `IFOOD_CLIENT_ID`, `IFOOD_CLIENT_SECRET`, `IFOOD_MERCHANT_ID`.
5. Preencher o código PDV de cada item no iFood igual ao código do Cardápio.

**Anota AI**
1. Pedir ao suporte do Anota AI a integração por API/webhook para a loja.
2. Webhook: `https://<domínio>/api/webhooks/anota`
3. Variáveis: `ANOTA_WEBHOOK_SECRET` (e `ANOTA_TOKEN`).
4. Conferir o formato do pedido e ajustar `FIELDS` em `js/integrations/anota.js`.

**Antes de produção**
- Trocar `api/_lib/storage.js` (memória) por um banco (Postgres/Supabase/Redis). Mesmas funções.
- Produtos, gastos e configuração: hoje no `localStorage` (`js/store.js`), passar para o banco.
- Login dos 2 usuários (F01) protegendo a tela e `/api/orders`.
