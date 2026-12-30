import { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Minus,
  Pencil,
  Phone,
  Plus,
  ShoppingBag,
  Truck,
  X,
} from 'lucide-react';
import { formatLKR, isSafeUrl } from '../lib/format';
import type { Product, ProductPrivate } from '../types';
import { ProductVisual } from './ProductVisual';

interface ProductDetailModalProps {
  product: Product | null;
  transferPhone: string;
  isAdmin: boolean;
  privateDetails?: ProductPrivate;
  onClose: () => void;
  onAddToCart: (product: Product, quantity: number) => void;
  onEditAsAdmin?: (product: Product) => void;
}

export function ProductDetailModal({
  product,
  transferPhone,
  isAdmin,
  privateDetails,
  onClose,
  onAddToCart,
  onEditAsAdmin,
}: ProductDetailModalProps) {
  const [activeImage, setActiveImage] = useState(0);
  const [qty, setQty] = useState(1);

  useEffect(() => {
    setActiveImage(0);
    setQty(1);
  }, [product?.id]);

  useEffect(() => {
    if (!product) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [product, onClose]);

  if (!product) return null;

  const images = product.images.length > 0 ? product.images : [''];
  const currentSrc = images[activeImage] || '';
  const hasMultiple = images.length > 1;
  const outOfStock = product.stock <= 0;

  const prevImg = () => {
    setActiveImage((i) => (i === 0 ? images.length - 1 : i - 1));
  };

  const nextImg = () => {
    setActiveImage((i) => (i === images.length - 1 ? 0 : i + 1));
  };

  const handleAdd = () => {
    if (outOfStock) return;
    onAddToCart(product, qty);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/75 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={product.name}
    >
      <div
        className="relative w-full max-w-4xl max-h-[90vh] overflow-y-auto bg-[#0D1424] border border-[#1F2D4A] rounded-2xl shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close product details"
          className="absolute top-4 right-4 z-10 w-10 h-10 rounded-lg bg-[#070B14]/80 border border-[#1F2D4A] text-slate-300 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="grid grid-cols-1 md:grid-cols-2">
          {/* Left: Multi-Image Gallery */}
          <div className="p-5 sm:p-6 bg-[#090F1C] flex flex-col gap-4 md:border-r border-[#1F2D4A]">
            <div className="relative aspect-[4/3] w-full rounded-xl overflow-hidden border border-[#1F2D4A]">
              <ProductVisual
                src={currentSrc}
                alt={`${product.name} — view ${activeImage + 1}`}
                category={product.category}
                sku={product.sku}
                accentTone={product.accentTone}
                className="w-full h-full"
              />
              {hasMultiple && (
                <>
                  <button
                    type="button"
                    onClick={prevImg}
                    aria-label="Previous image"
                    className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-lg bg-[#070B14]/85 border border-[#1F2D4A] text-slate-200 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={nextImg}
                    aria-label="Next image"
                    className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-lg bg-[#070B14]/85 border border-[#1F2D4A] text-slate-200 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </>
              )}
            </div>

            {hasMultiple && (
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {images.map((url, idx) => (
                  <button
                    key={`${url}-${idx}`}
                    type="button"
                    onClick={() => setActiveImage(idx)}
                    aria-label={`Select image ${idx + 1}`}
                    className={`relative shrink-0 w-16 h-12 rounded-lg overflow-hidden border transition-colors cursor-pointer ${
                      idx === activeImage
                        ? 'border-amber-400'
                        : 'border-[#1F2D4A] opacity-70 hover:opacity-100'
                    }`}
                  >
                    <ProductVisual
                      src={url}
                      alt={`${product.name} thumbnail ${idx + 1}`}
                      category={product.category}
                      accentTone={product.accentTone}
                      compact
                      className="w-full h-full"
                    />
                  </button>
                ))}
              </div>
            )}

            {product.specs && (
              <div className="pt-2 border-t border-[#1F2D4A]/80">
                <p className="text-xs font-medium text-slate-400 mb-1.5">Specifications</p>
                <p className="text-xs text-slate-300 leading-relaxed">{product.specs}</p>
              </div>
            )}
          </div>

          {/* Right: Contiguous Purchase Module */}
          <div className="p-5 sm:p-7 flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <div className="flex items-center flex-wrap gap-2 text-xs text-slate-400 pr-10">
                <span>{product.category}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono">{product.sku}</span>
                <span aria-hidden="true">·</span>
                <span className={outOfStock ? 'text-rose-400 font-medium' : 'text-emerald-400 font-medium'}>
                  {outOfStock ? 'Out of stock' : `${product.stock} in stock`}
                </span>
              </div>

              <h2 className="text-2xl sm:text-3xl font-semibold text-white tracking-tight leading-tight">
                {product.name}
              </h2>

              <div className="flex items-baseline gap-3 tabular-nums">
                <span className="text-2xl font-mono font-semibold text-amber-400">
                  {formatLKR(product.price)}
                </span>
                {product.compareAtPrice && product.compareAtPrice > product.price && (
                  <span className="text-sm font-mono text-slate-500 line-through">
                    {formatLKR(product.compareAtPrice)}
                  </span>
                )}
              </div>

              <p className="text-sm text-slate-300 leading-relaxed">
                {product.description || 'Quality gear curated and tested by HurryBuy LK.'}
              </p>

              {/* Owner-only supplier link preview */}
              {isAdmin && (
                <div className="p-3.5 rounded-xl bg-[#090F1C] border border-amber-500/25 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-amber-300">
                      Owner-Only Sourcing Info
                    </span>
                    {onEditAsAdmin && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onEditAsAdmin(product);
                        }}
                        className="inline-flex items-center gap-1 text-xs text-sky-400 hover:text-sky-300 cursor-pointer whitespace-nowrap"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        Edit Product
                      </button>
                    )}
                  </div>
                  {privateDetails?.supplierLink && isSafeUrl(privateDetails.supplierLink) ? (
                    <a
                      href={privateDetails.supplierLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs text-sky-400 hover:text-sky-300 break-all"
                    >
                      <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                      {privateDetails.supplierLink}
                    </a>
                  ) : (
                    <p className="text-xs text-slate-400">No supplier link saved yet.</p>
                  )}
                  {privateDetails?.supplierCost ? (
                    <p className="text-xs text-slate-400 font-mono tabular-nums">
                      Cost: {formatLKR(privateDetails.supplierCost)} · Margin:{' '}
                      {formatLKR(product.price - privateDetails.supplierCost)}
                    </p>
                  ) : null}
                </div>
              )}
            </div>

            <div className="space-y-4 pt-4 border-t border-[#1F2D4A]">
              <div className="flex items-center gap-3">
                <div className="inline-flex items-center rounded-lg border border-[#1F2D4A] bg-[#070B14]">
                  <button
                    type="button"
                    disabled={qty <= 1 || outOfStock}
                    onClick={() => setQty((q) => Math.max(1, q - 1))}
                    aria-label="Decrease quantity"
                    className="w-10 h-10 flex items-center justify-center text-slate-300 hover:text-white disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="w-10 text-center font-mono text-sm tabular-nums text-white">
                    {outOfStock ? 0 : qty}
                  </span>
                  <button
                    type="button"
                    disabled={qty >= product.stock || outOfStock}
                    onClick={() => setQty((q) => Math.min(product.stock, q + 1))}
                    aria-label="Increase quantity"
                    className="w-10 h-10 flex items-center justify-center text-slate-300 hover:text-white disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>

                <button
                  type="button"
                  disabled={outOfStock}
                  onClick={handleAdd}
                  className="flex-1 h-10 px-5 rounded-lg bg-amber-500 text-slate-950 font-semibold text-sm inline-flex items-center justify-center gap-2 hover:bg-amber-400 transition-colors disabled:bg-slate-800 disabled:text-slate-500 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                >
                  <ShoppingBag className="w-4 h-4" />
                  {outOfStock ? 'Out of Stock' : `Add to Cart · ${formatLKR(product.price * qty)}`}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-slate-400">
                <div className="flex items-start gap-2">
                  <Truck className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <span>Cash on Delivery available island-wide</span>
                </div>
                <div className="flex items-start gap-2">
                  <Phone className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
                  <span>
                    Bank transfer inquiries:{' '}
                    <a
                      href={`tel:${transferPhone}`}
                      className="text-slate-200 hover:text-sky-300 font-mono"
                    >
                      {transferPhone}
                    </a>
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
