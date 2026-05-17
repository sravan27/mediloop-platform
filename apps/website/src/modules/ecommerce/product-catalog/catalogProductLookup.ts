import {
  CATALOG_COMPLIANCE_FIXTURES,
  type CatalogProduct,
  filterPublicCatalogProducts,
  normalizeCatalogProduct,
} from "./catalogCompliance";

/** Detail-page mock rows (extend with list catalog as needed). */
const DETAIL_BASE_PRODUCTS: CatalogProduct[] = [
  {
    id: "1",
    name: "Face Moisturizer",
    description:
      "Daily hydrating face cream with hyaluronic acid. Formulated with natural ingredients to provide long-lasting moisture and protection for all skin types.",
    price: 29.99,
    image: "https://images.unsplash.com/photo-1556228578-8c89e6adf883?w=800",
    category: "Parapharmacy",
    type: "Skincare",
    brand: "DermaHealth",
    stock: 45,
    regulationType: "parapharmacy",
    visibility: "public_marketplace",
    marketplaceDisplayMode: "purchasable",
  },
  {
    id: "2",
    name: "Multivitamin Complex",
    description: "Complete daily vitamin supplement with essential nutrients.",
    price: 19.99,
    image: "https://images.unsplash.com/photo-1550572017-edd951aa8f72?w=800",
    category: "Parapharmacy",
    type: "Vitamins",
    brand: "VitaPlus",
    stock: 120,
    regulationType: "wellness",
    visibility: "public_marketplace",
    marketplaceDisplayMode: "purchasable",
  },
  {
    id: "13",
    name: "Apple Watch Series 9",
    description: "Advanced health tracking smartwatch with ECG and fitness tracking.",
    price: 399.99,
    image: "https://images.unsplash.com/photo-1434494878577-86c23bcb06b9?w=800",
    category: "Wearables",
    type: "Smart Watches",
    brand: "Apple",
    stock: 25,
    regulationType: "wearable",
    visibility: "public_marketplace",
    marketplaceDisplayMode: "purchasable",
  },
  ...CATALOG_COMPLIANCE_FIXTURES,
];

const DETAIL_CATALOG: Map<string, CatalogProduct> = new Map(
  DETAIL_BASE_PRODUCTS.map((p) => {
    const normalized = normalizeCatalogProduct(p);
    return [normalized.id, normalized];
  }),
);

export function getCatalogProductById(id: string): CatalogProduct | undefined {
  return DETAIL_CATALOG.get(id);
}

export function getPublicCatalogProductById(id: string): CatalogProduct | undefined {
  const product = getCatalogProductById(id);
  if (!product) return undefined;
  const listed = filterPublicCatalogProducts([product]);
  return listed[0];
}
