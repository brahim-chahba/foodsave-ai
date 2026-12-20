import type { StaticImageData } from "next/image";
import seed from "../../data/moroccan-product-seed.json";
import jau002Image from "../../data/product-images/JAU-002/front.jpg";
import jau003Image from "../../data/product-images/JAU-003/front.jpg";
import jau004Image from "../../data/product-images/JAU-004/front.jpg";
import jau012Image from "../../data/product-images/JAU-012/front.jpg";
import coc002Image from "../../data/product-images/COC-002/front.jpg";
import coc004Image from "../../data/product-images/COC-004/front.jpg";
import coc005Image from "../../data/product-images/COC-005/front.jpg";
import coc006Image from "../../data/product-images/COC-006/front.jpg";
import coc008Image from "../../data/product-images/COC-008/front.jpg";

interface ProductImageAsset {
  image: StaticImageData;
  sourceProductUrl: string;
}

export interface CatalogProduct {
  id: string;
  brand: string;
  name: string;
  variant: string;
  packageSize: string;
  category: "dairy" | "beverage";
  image: StaticImageData;
  sourceProductUrl: string;
}

const imageAssets: Record<string, ProductImageAsset> = {
  "JAU-002": {
    image: jau002Image,
    sourceProductUrl: "https://world.openfoodfacts.org/product/6111242101197/lait-demi-ecreme-uht-jaouda",
  },
  "JAU-003": {
    image: jau003Image,
    sourceProductUrl: "https://world.openfoodfacts.org/product/6111242101203/linea-jaouda",
  },
  "JAU-004": {
    image: jau004Image,
    sourceProductUrl: "https://world.openfoodfacts.org/product/6111242107441/lait-sans-lactose-jaouda",
  },
  "JAU-012": {
    image: jau012Image,
    sourceProductUrl: "https://world.openfoodfacts.org/product/6111242105638/lait-sans-lactose-jaouda",
  },
  "COC-002": {
    image: coc002Image,
    sourceProductUrl: "https://world.openfoodfacts.org/product/5449000000996/coca-cola-2",
  },
  "COC-004": {
    image: coc004Image,
    sourceProductUrl: "https://world.openfoodfacts.org/product/5449000054227/coca-cola-original-taste",
  },
  "COC-005": {
    image: coc005Image,
    sourceProductUrl: "https://world.openfoodfacts.org/product/5000112565348/coca-cola-original-taste",
  },
  "COC-006": {
    image: coc006Image,
    sourceProductUrl: "https://world.openfoodfacts.org/product/06742708/coca-cola",
  },
  "COC-008": {
    image: coc008Image,
    sourceProductUrl: "https://world.openfoodfacts.org/product/5000112552157/coca-cola-zero-coca-cola-company",
  },
};

export const PRODUCT_CATALOG: CatalogProduct[] = seed.products.flatMap((product) => {
  const asset = imageAssets[product.id];
  if (!asset || product.images.length === 0) return [];
  if (product.category !== "dairy" && product.category !== "beverage") return [];

  return [{
    id: product.id,
    brand: product.brand,
    name: product.name,
    variant: product.variant,
    packageSize: product.packageSize,
    category: product.category,
    image: asset.image,
    sourceProductUrl: asset.sourceProductUrl,
  }];
});

export function getCatalogWeightKg(packageSize: string): number {
  const match = /^(\d+(?:[.,]\d+)?)\s*(kg|g|l|ml|cl)$/i.exec(packageSize.trim());
  if (!match) return 0.5;

  const quantity = Number(match[1].replace(",", "."));
  switch (match[2].toLowerCase()) {
    case "kg":
    case "l":
      return quantity;
    case "g":
    case "ml":
      return quantity / 1000;
    case "cl":
      return quantity / 100;
    default:
      return 0.5;
  }
}
