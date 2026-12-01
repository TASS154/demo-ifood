// Cardápio do Japa Sushi Express, nas duas plataformas (lido em 01/12/2026).
//   Anota AI: pedido.anota.ai/loja/anota-japa-sushi-express
//   iFood:    ifood.com.br/delivery/embu-guacu-sp/japa-sushi-express-centro/f137f576-...
// null = o item não é vendido naquela plataforma.
// Custos: valores de EXEMPLO (~35–45% do preço) até o cliente informar os reais.
// `ifoodItem` = id do item no iFood (o "prato=" da URL), guardado como referência.

export const CATEGORIES = [
  "Promoção", "Super Promoção", "Hot Roll", "Temaki", "Yakisoba", "Sushi", "Uramaki",
  "Hosomaki", "Especiais", "Sashimi", "Porções", "Tepan yaki", "Harumaki",
  "Hamburguer Salmão", "Bebidas"
];

// [id, categoria, nome, preço Anota AI, preço iFood, custo de exemplo, peso na simulação, id no iFood]
const MENU = [
  ["shoyu-sakura-150", "Promoção", "Molho Shoyu Sakura Tradicional 150 Ml", 10.49, 10.49, 5.9, 1, "952337a3-5eca-478d-b362-8d05a8454a70"],
  ["hot-dog-coreano", "Promoção", "Hot Dog Coreano", 10.0, null, 3.8, 2, null],
  ["2x-hot-temaki", "Promoção", "2x Hot Temaki", 37.98, 37.98, 15.6, 5, "32a75b35-bf21-431c-8925-9d105a4381d3"],
  ["festival-42", "Super Promoção", "Festival de Sushi - 42 peças", 59.99, 59.99, 26.5, 7, "13530034-56ec-48dc-9dbb-a27a919f5ef2"],
  ["festival-58", "Super Promoção", "Festival de Sushi - 58 peças", 69.99, 69.99, 32.4, 6, "41ea78b7-39e7-47c3-9734-a2504a1a6332"],
  ["poke", "Super Promoção", "Poke", null, 35.0, 15.2, 4, "20bbcb21-94a4-4450-b10a-e3263e1db94e"],
  ["cream-cheese-extra", "Hot Roll", "Cream cheese", 4.0, 4.0, 1.3, 3, "31ed229a-440e-42c7-82c4-29c7f13c2130"],
  ["hot-roll-12", "Hot Roll", "Hot roll salmão 12 unidades", 17.99, null, 6.9, 8, null],
  ["hot-roll-18", "Hot Roll", "Hot roll salmão porção G 18 uni", 22.99, 22.99, 9.2, 7, "be0a33ff-f713-4b10-bec4-ca18520840f8"],
  ["temaki-salmao-cru", "Temaki", "Temaki de salmão cru", 17.99, 17.99, 7.4, 6, "f8595c21-a9e6-4540-ae9f-d1c7c26fe8f4"],
  ["hot-temaki", "Temaki", "Hot temaki", 19.99, 19.99, 8.1, 6, "d668d079-bcdd-4250-bb03-facaec44bb12"],
  ["temaki-salmao-grelhado", "Temaki", "Temaki de salmão grelhado", 17.99, 17.99, 7.4, 4, "6aed2cac-b3c7-46fa-b97c-5cd8ae7953bd"],
  ["temaki-sem-arroz", "Temaki", "Temaki sem arroz", 34.99, 34.99, 16.8, 2, "6d2b63a3-9f64-46a5-9444-d00be97a60df"],
  ["temaki-skin", "Temaki", "Temaki de Skin", 17.99, 17.99, 5.6, 2, "b177365c-d29d-442f-aacf-eb45e4ce7f34"],
  ["temaki-kani", "Temaki", "Temaki de Kani", 17.99, 17.99, 5.2, 2, "5c128454-7f69-4281-b249-c29b9bb67be0"],
  ["temaki-shimeji", "Temaki", "Temaki de Shimeji", null, 17.99, 5.9, 1, "7865fb8f-fb13-43b2-903f-bd0c439deee2"],
  ["yakisoba-misto-g", "Yakisoba", "Yakisoba misto G", null, 26.0, 10.4, 3, "b92ac93e-99fd-4ccc-9aa0-01cb527719d6"],
  ["yakisoba-misto-p", "Yakisoba", "Yakisoba misto P", null, 21.0, 8.1, 2, "50f3821c-d86d-4546-993c-ea410ff96933"],
  ["yakisoba-carne-g", "Yakisoba", "Yakisoba de carne G", null, 36.0, 14.8, 2, "3818d50c-edde-49ab-9387-70d3cd3e0590"],
  ["yakisoba-carne-p", "Yakisoba", "Yakisoba de carne P", null, 31.0, 11.9, 1, "20502d53-d34d-41a5-923c-7e6916a0005a"],
  ["yakisoba-frango-g", "Yakisoba", "Yakisoba frango G", null, 30.0, 10.8, 2, "4192d1ae-a4b7-4bcb-b4b9-4f6ff5d3bbf9"],
  ["yakisoba-frango-p", "Yakisoba", "Yakisoba Frango P", null, 26.0, 8.6, 1, "37836a09-c7d4-4489-886b-509924a40808"],
  ["yakisoba-veg-g", "Yakisoba", "Yakisoba vegetariano G", null, 25.0, 7.6, 1, "daadc8a1-30b2-4cbb-8a7f-724d9bd7d76c"],
  ["yakisoba-veg-p", "Yakisoba", "Yakisoba vegetariano P", null, 19.0, 5.8, 1, "29ee9b9b-7746-4949-954c-f9d969deeba0"],
  ["sushi-salmao", "Sushi", "Sushi de Salmão", 18.99, 18.99, 7.8, 4, "41cc4c0b-64b1-499c-8ba5-4fdd558e1bf7"],
  ["sushi-kani", "Sushi", "Sushi de Kani", 17.99, 17.99, 5.4, 2, "83c33ae8-7373-4300-a495-7ef5b437d257"],
  ["uramaki-salmao", "Uramaki", "Uramaki de salmão", 18.99, 18.99, 7.6, 4, "d7074459-54ce-469a-8bcb-6a86b7d5fef7"],
  ["uramaki-kani", "Uramaki", "Uramaki Kani", 17.99, 17.99, 5.4, 2, "b323fb53-47f9-4401-bb93-d849b660c1e5"],
  ["hosomaki-kani", "Hosomaki", "Hosomaki de Kani", 17.99, 17.99, 5.0, 1, "80040b00-d5b8-4a35-949d-1dddac827d4b"],
  ["hosomaki-salmao", "Hosomaki", "Hosomaki de Salmão", 16.99, 16.99, 6.6, 3, "e3c00986-8974-45e7-a250-154346782c75"],
  ["hosomaki-pepino", "Hosomaki", "Hosomaki Pepino", 17.99, 17.99, 3.2, 1, "ff960b20-0e38-4787-b17a-15c1a218952b"],
  ["chico-cesar", "Especiais", "Chico Cesar", 22.99, null, 9.4, 2, null],
  ["niguiri-salmao", "Especiais", "Niguiri de Salmão", 19.0, null, 8.2, 2, null],
  ["carpaccio-salmao", "Sashimi", "Carpaccio de salmão", 30.0, 30.0, 14.5, 1, "6a112e24-693a-4c02-9f54-6fe0004a71a7"],
  ["porcao-shimeji", "Porções", "Porção de Shimeji", null, 12.0, 4.6, 1, "4414c2ff-e78d-4044-bece-76b9612a592a"],
  ["tepan-salmao", "Tepan yaki", "Tepam de salmão", 40.0, 40.0, 17.9, 1, "7c2ae133-292b-4d0e-bb40-45948734309e"],
  ["harumaki-chocolate", "Harumaki", "Rolinho prim. Chocolate com avela", 12.0, 12.0, 4.1, 2, "a9239843-52f0-40b2-8c4f-7b2a34cc7639"],
  ["harumaki-queijo", "Harumaki", "Rolinho primavera de queijo", 12.0, 12.0, 3.9, 2, "3389908a-e373-464d-9877-f43a5b18d0a6"],
  ["gyouza", "Harumaki", "Gyouza", 20.99, 20.99, 7.9, 2, "b9bd360a-8da9-42d9-b07c-3bac54627906"],
  ["hamburguer-salmao", "Hamburguer Salmão", "Hamburguer Salmão", 24.99, null, 10.6, 2, null],
  ["coca-zero-200", "Bebidas", "Coca cola zero 200 ml", 4.19, 4.19, 2.1, 4, "44261d5d-ed77-42b1-bd56-af4bc4b605b9"],
  ["coca-200", "Bebidas", "Coca cola 200 ml", 4.19, null, 2.1, 5, null],
  ["sprite-200", "Bebidas", "Sprite 200ml", 3.49, 3.49, 1.8, 2, "4857e06a-4729-4c41-ba92-1c12554ec764"],
  ["sprite-zero-200", "Bebidas", "Refrigerante Sprite Zero 200ml", 3.49, 3.49, 1.8, 1, "e8bb30a5-b172-4d26-8dfd-46573dc95f02"],
  ["kuat-2l", "Bebidas", "Kuat 2 L", 14.0, null, 7.2, 2, null],
  ["coca-zero-2l", "Bebidas", "Coca-Cola zero 2 L", null, 16.0, 8.9, 2, "c64034f6-774e-43ee-82cb-8193c53cc40b"],
  ["coca-2l", "Bebidas", "Coca- Cola 2 Litros.", null, 16.0, 8.9, 3, "27d7c669-42b9-447e-be89-8e30c1f3e55c"]
];

export function seedProducts() {
  return MENU.map(([id, category, name, anota, ifood, cost, weight, ifoodItem]) => ({
    id,
    category,
    name,
    cost,
    costIsExample: true,
    weight,
    prices: { anota, ifood },
    priceSource: { anota: anota == null ? null : "anota", ifood: ifood == null ? null : "ifood" },
    // Código do item em cada plataforma: é o que liga o pedido que chega ao
    // produto cadastrado. No iFood é o "externalCode" (código PDV) do item;
    // no Anota AI, o código externo do item. Na demo usamos o próprio id.
    ext: { ifood: id, anota: id },
    ifoodItem,
    active: { ifood: ifood != null, anota: anota != null }
  }));
}

// Gastos mensais de EXEMPLO (o cliente lança os reais na tela Gastos).
export const SEED_EXPENSES = [
  ["Funcionários", "Sushiman", 3800],
  ["Funcionários", "Auxiliar de cozinha", 2400],
  ["Funcionários", "Atendente / embalagem", 1900],
  ["Aluguel", "Ponto comercial", 2600],
  ["Água", "Sabesp", 240],
  ["Luz", "Enel", 780],
  ["Motoboys", "Diárias + taxa por entrega", 4300],
  ["Outros", "Gás", 320],
  ["Outros", "Embalagens, hashis e sachês", 1450],
  ["Outros", "Contador", 450],
  ["Outros", "Mensalidade Anota AI", 149.9]
];

export const EXPENSE_CATEGORIES = ["Funcionários", "Aluguel", "Água", "Luz", "Motoboys", "Outros"];
