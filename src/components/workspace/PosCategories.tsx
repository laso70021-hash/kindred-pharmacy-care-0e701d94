import { useMemo } from "react";
import { productCategoryLabel, STANDARD_CATEGORIES } from "@/lib/product-categories";

export function PosCategories({
  products,
  selected,
  onSelect,
}: {
  products: readonly { category?: string | null }[];
  selected: string;
  onSelect: (category: string) => void;
}) {
  const categories = useMemo(() => {
    const labels = new Set<string>(Object.values(STANDARD_CATEGORIES));
    for (const product of products) labels.add(productCategoryLabel(product.category));
    return ["", ...labels];
  }, [products]);
  return (
    <div className="till-categories" role="group" aria-label="Product category">
      {categories.map((category) => (
        <button
          type="button"
          key={category}
          aria-pressed={selected === category}
          onClick={() => onSelect(category)}
        >
          {category || "All"}
        </button>
      ))}
    </div>
  );
}
