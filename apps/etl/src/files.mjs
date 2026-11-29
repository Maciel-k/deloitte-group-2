// Os 9 CSV: separador, tabela de staging e colunas (os nomes de colunas da BD são
// os do cabeçalho, normalizados; as células guardam-se como texto, sem alterar).

const policyCols = Array.from({ length: 18 }, (_, i) => `c${i + 1}`);

export const FILES = [
  {
    file: 'Customer_Order.csv',
    table: 'stg_customer_order',
    delimiter: ';',
    columns: ['codCustomer', 'orderNumber', 'orderToCollect', 'reference', 'size', 'quantity', 'creationDate', 'waveNumber', 'operator'],
    rule: 'customer_order',
  },
  {
    file: 'Picking_Wave.csv',
    table: 'stg_picking_wave',
    delimiter: ';',
    columns: ['waveNumber', 'reference', 'size', 'quantityToPick', 'locations', 'operator'],
    rule: 'picking_wave',
  },
  {
    file: 'Product.csv',
    table: 'stg_product',
    delimiter: ';',
    columns: ['reference', 'abcCod', 'sector'],
  },
  {
    file: 'Storage_Location.csv',
    table: 'stg_storage_location',
    delimiter: ',',
    columns: ['originalLocation', 'position', 'x', 'y', 'z'],
    rule: 'storage_location',
  },
  {
    file: 'Support_Points_Navigation.csv',
    table: 'stg_support_points_navigation',
    delimiter: ';',
    columns: ['pointsSpecified', 'labels'],
  },
  { file: 'Class_Based_Storage.csv', table: 'stg_class_based_storage', delimiter: ';', columns: ['location', 'abcCod', ...policyCols] },
  { file: 'Dedicated_Storage.csv', table: 'stg_dedicated_storage', delimiter: ';', columns: ['location', 'xyzCod', ...policyCols] },
  { file: 'Hybrid_Storage.csv', table: 'stg_hybrid_storage', delimiter: ';', columns: ['location', 'xyzCod', ...policyCols] },
  { file: 'Random_Storage.csv', table: 'stg_random_storage', delimiter: ',', columns: ['originalLocation', ...policyCols] },
];

/** camelCase -> snake_case, para nomes de colunas SQL. */
export const colName = (c) => c.replace(/[A-Z]/g, (m) => '_' + m.toLowerCase());
