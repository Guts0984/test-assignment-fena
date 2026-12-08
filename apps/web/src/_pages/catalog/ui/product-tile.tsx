import type { ProductView } from '@fena/api-schema';
import { ProductCard } from '@/entities/product';
import { AddToCart } from '@/features/add-to-cart';

/** A catalogue grid cell: the product card with the add-to-cart control in its action slot. */
export const ProductTile = ({ product }: { readonly product: ProductView }) => (
  <ProductCard product={product} action={<AddToCart product={product} />} />
);
