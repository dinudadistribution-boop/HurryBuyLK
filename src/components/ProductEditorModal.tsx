import { useEffect, useRef, useState, type ChangeEvent, type DragEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowUp,
  ImagePlus,
  Link2,
  Loader2,
  Lock,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { parseReadableError } from '../lib/firebase';
import { formatLKR, isSafeImageSrc, isSafeUrl, normalizeImageUrl } from '../lib/format';
import { compressImageFile } from '../lib/imageUpload';
import { saveProductWithPrivate } from '../services/storeService';
import {
  LIMITS,
  type AccentTone,
  type Product,
  type ProductPrivate,
} from '../types';
import { ProductVisual } from './ProductVisual';

interface ProductEditorModalProps {
  open: boolean;
  product: Product | null;
  privateDetails?: ProductPrivate;
  onClose: () => void;
  onSaved: (message: string) => void;
}

const ACCENT_OPTIONS: { value: AccentTone; label: string; swatch: string }[] = [
  { value: 'amber', label: 'Amber', swatch: 'bg-amber-400' },
  { value: 'sky', label: 'Sky', swatch: 'bg-sky-400' },
  { value: 'emerald', label: 'Emerald', swatch: 'bg-emerald-400' },
  { value: 'indigo', label: 'Indigo', swatch: 'bg-indigo-400' },
  { value: 'slate', label: 'Slate', swatch: 'bg-slate-400' },
];

export function ProductEditorModal({
  open,
  product,
  privateDetails,
  onClose,
  onSaved,
}: ProductEditorModalProps) {
  const [name, setName] = useState('');
  const [category, setCategory] = useState('PC Builds');
  const [sku, setSku] = useState('');
  const [price, setPrice] = useState('');
  const [compareAtPrice, setCompareAtPrice] = useState('');
  const [stock, setStock] = useState('10');
  const [description, setDescription] = useState('');
  const [specs, setSpecs] = useState('');
  const [accentTone, setAccentTone] = useState<AccentTone>('amber');
  const [featured, setFeatured] = useState(false);
  const [images, setImages] = useState<string[]>([]);
  const [newImageUrl, setNewImageUrl] = useState('');
  const [imageError, setImageError] = useState('');
  const [imageNotice, setImageNotice] = useState('');
  const [processingImages, setProcessingImages] = useState(false);
  const [failedPreviewIndices, setFailedPreviewIndices] = useState<Record<number, boolean>>({});
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Private owner-only fields
  const [supplierLink, setSupplierLink] = useState('');
  const [supplierName, setSupplierName] = useState('');
  const [supplierCost, setSupplierCost] = useState('');
  const [privateNote, setPrivateNote] = useState('');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    setImageError('');
    setImageNotice('');
    setFailedPreviewIndices({});
    setNewImageUrl('');
    if (product) {
      setName(product.name);
      setCategory(product.category);
      setSku(product.sku);
      setPrice(String(product.price));
      setCompareAtPrice(product.compareAtPrice ? String(product.compareAtPrice) : '');
      setStock(String(product.stock));
      setDescription(product.description);
      setSpecs(product.specs || '');
      setAccentTone(product.accentTone);
      setFeatured(product.featured);
      setImages(product.images || []);
      setSupplierLink(privateDetails?.supplierLink || '');
      setSupplierName(privateDetails?.supplierName || '');
      setSupplierCost(
        privateDetails?.supplierCost ? String(privateDetails.supplierCost) : '',
      );
      setPrivateNote(privateDetails?.privateNote || '');
    } else {
      setName('');
      setCategory('PC Builds');
      setSku(`HB-${Math.floor(100 + Math.random() * 899)}`);
      setPrice('');
      setCompareAtPrice('');
      setStock('10');
      setDescription('');
      setSpecs('');
      setAccentTone('amber');
      setFeatured(false);
      setImages([]);
      setSupplierLink('');
      setSupplierName('');
      setSupplierCost('');
      setPrivateNote('');
    }
  }, [open, product, privateDetails]);

  if (!open) return null;

  const handleAddImage = () => {
    setImageNotice('');
    const normalized = normalizeImageUrl(newImageUrl);
    if (!normalized) {
      setImageError('Paste an image URL above, or click "Upload Photos" to pick from your device.');
      return;
    }
    if (images.length >= LIMITS.MAX_IMAGES) {
      setImageError(`Maximum ${LIMITS.MAX_IMAGES} images allowed per product.`);
      return;
    }
    if (!isSafeImageSrc(normalized)) {
      setImageError('Please enter a valid image URL starting with https:// or http://');
      return;
    }
    if (!normalized.startsWith('data:') && normalized.length > LIMITS.URL_MAX) {
      setImageError('Image URL is too long (max 1024 characters).');
      return;
    }
    setImageError('');
    setImages((prev) => [...prev, normalized]);
    setNewImageUrl('');
    setImageNotice(`Added image #${images.length + 1}.`);
  };

  const processSelectedFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setImageError('');
    setImageNotice('');

    const remaining = LIMITS.MAX_IMAGES - images.length;
    if (remaining <= 0) {
      setImageError(`Maximum ${LIMITS.MAX_IMAGES} images allowed per product.`);
      return;
    }

    const picked = Array.from(fileList).slice(0, remaining);
    setProcessingImages(true);
    try {
      const added: string[] = [];
      for (const file of picked) {
        const compressed = await compressImageFile(file);
        added.push(compressed);
      }
      if (added.length > 0) {
        setImages((prev) => [...prev, ...added].slice(0, LIMITS.MAX_IMAGES));
        setImageNotice(
          `Uploaded ${added.length} photo${added.length === 1 ? '' : 's'}.`,
        );
      }
      if (fileList.length > remaining) {
        setImageError(`Only the first ${remaining} photo(s) were added (max ${LIMITS.MAX_IMAGES}).`);
      }
    } catch (err) {
      setImageError(err instanceof Error ? err.message : 'Failed to process image.');
    } finally {
      setProcessingImages(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleFileInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    void processSelectedFiles(e.target.files);
  };

  const handleDropFiles = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingFiles(false);
    void processSelectedFiles(e.dataTransfer.files);
  };

  const handlePromoteImage = (index: number) => {
    if (index === 0) return;
    setFailedPreviewIndices({});
    setImages((prev) => {
      const next = [...prev];
      const [picked] = next.splice(index, 1);
      next.unshift(picked);
      return next;
    });
  };

  const handleRemoveImage = (index: number) => {
    setFailedPreviewIndices({});
    setImages((prev) => prev.filter((_, idx) => idx !== index));
  };

  const numericPrice = Number(price) || 0;
  const numericCost = Number(supplierCost) || 0;
  const margin = numericPrice > 0 && numericCost > 0 ? numericPrice - numericCost : null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    if (name.trim().length < 2) {
      setError('Product name must be at least 2 characters.');
      return;
    }
    if (numericPrice < 0 || !Number.isFinite(numericPrice)) {
      setError('Please enter a valid selling price.');
      return;
    }
    const parsedStock = Math.floor(Number(stock));
    if (!Number.isFinite(parsedStock) || parsedStock < 0) {
      setError('Stock must be 0 or greater.');
      return;
    }
    if (supplierLink.trim() && !isSafeUrl(supplierLink.trim())) {
      setError('Supplier link must start with https:// or http://');
      return;
    }

    // Auto-include a pending typed URL if the owner forgot to click "Add URL"
    let finalImages = images;
    const pendingUrl = normalizeImageUrl(newImageUrl);
    if (pendingUrl) {
      if (!isSafeImageSrc(pendingUrl)) {
        setImageError('Please fix or clear the image URL before saving.');
        setError('Please fix or clear the image URL before saving.');
        return;
      }
      if (finalImages.length < LIMITS.MAX_IMAGES && !finalImages.includes(pendingUrl)) {
        finalImages = [...finalImages, pendingUrl];
        setImages(finalImages);
        setNewImageUrl('');
      }
    }

    setSaving(true);
    try {
      await saveProductWithPrivate({
        id: product?.id,
        name,
        category,
        sku,
        description,
        specs,
        price: numericPrice,
        compareAtPrice: compareAtPrice ? Number(compareAtPrice) : undefined,
        stock: parsedStock,
        images: finalImages,
        accentTone,
        featured,
        supplierLink,
        supplierName,
        supplierCost: numericCost,
        privateNote,
      });
      onSaved(product ? `Updated "${name.trim()}"` : `Added "${name.trim()}" to store`);
      onClose();
    } catch (err) {
      setError(parseReadableError(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={product ? 'Edit product' : 'Add product'}
    >
      <div
        className="w-full max-w-3xl max-h-[90vh] overflow-y-auto bg-[#0D1424] border border-[#1F2D4A] rounded-2xl shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between px-6 py-4 bg-[#0D1424] border-b border-[#1F2D4A]">
          <div>
            <h2 className="text-lg font-semibold text-white">
              {product ? 'Edit Product' : 'Add New Product'}
            </h2>
            <p className="text-xs text-slate-400">
              Manage public listing details, multiple images, and owner-only supplier links.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close product editor"
            className="w-9 h-9 rounded-lg text-slate-400 hover:text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-6">
          {error && (
            <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
              {error}
            </div>
          )}

          {/* Public Details */}
          <div className="space-y-4">
            <h3 className="text-sm font-medium text-white">Public Product Details</h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs text-slate-400 mb-1">
                  Product Name *
                </label>
                <input
                  type="text"
                  required
                  maxLength={LIMITS.NAME_MAX}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Aluminum USB-C Studio Dock"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#070B14] border border-[#1F2D4A] text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-amber-400"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">Category *</label>
                <input
                  type="text"
                  required
                  maxLength={LIMITS.CATEGORY_MAX}
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  placeholder="PC Builds, Desk & Audio, Tools & Gear"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#070B14] border border-[#1F2D4A] text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-amber-400"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">SKU *</label>
                <input
                  type="text"
                  required
                  maxLength={LIMITS.SKU_MAX}
                  value={sku}
                  onChange={(e) => setSku(e.target.value)}
                  placeholder="HB-DK-101"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#070B14] border border-[#1F2D4A] text-sm font-mono text-white placeholder:text-slate-600 focus:outline-none focus:border-amber-400"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  Selling Price (LKR) *
                </label>
                <input
                  type="number"
                  required
                  min={0}
                  step="1"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  placeholder="14500"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#070B14] border border-[#1F2D4A] text-sm font-mono tabular-nums text-white placeholder:text-slate-600 focus:outline-none focus:border-amber-400"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  Compare-at Price (LKR, optional)
                </label>
                <input
                  type="number"
                  min={0}
                  step="1"
                  value={compareAtPrice}
                  onChange={(e) => setCompareAtPrice(e.target.value)}
                  placeholder="17900"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#070B14] border border-[#1F2D4A] text-sm font-mono tabular-nums text-white placeholder:text-slate-600 focus:outline-none focus:border-amber-400"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  Stock Quantity *
                </label>
                <input
                  type="number"
                  required
                  min={0}
                  step="1"
                  value={stock}
                  onChange={(e) => setStock(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#070B14] border border-[#1F2D4A] text-sm font-mono tabular-nums text-white focus:outline-none focus:border-amber-400"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  Card Tone (Fallback)
                </label>
                <div className="flex items-center gap-2 h-[42px]">
                  {ACCENT_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setAccentTone(opt.value)}
                      title={opt.label}
                      className={`w-7 h-7 rounded-lg flex items-center justify-center border transition-colors cursor-pointer ${
                        accentTone === opt.value
                          ? 'border-white bg-[#131D33]'
                          : 'border-[#1F2D4A] hover:border-slate-500'
                      }`}
                    >
                      <span className={`w-3.5 h-3.5 rounded-sm ${opt.swatch}`} />
                    </button>
                  ))}
                  <label className="ml-auto inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer whitespace-nowrap">
                    <input
                      type="checkbox"
                      checked={featured}
                      onChange={(e) => setFeatured(e.target.checked)}
                      className="rounded border-[#1F2D4A] accent-amber-500"
                    />
                    Featured
                  </label>
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Description</label>
              <textarea
                rows={3}
                maxLength={LIMITS.DESCRIPTION_MAX}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Key benefits, build quality, and what's included in the box..."
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#070B14] border border-[#1F2D4A] text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-amber-400 resize-none"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">
                Specifications Summary (optional)
              </label>
              <input
                type="text"
                maxLength={LIMITS.SPECS_MAX}
                value={specs}
                onChange={(e) => setSpecs(e.target.value)}
                placeholder="USB-C 10Gbps · Dual 4K HDMI · 100W PD · Aluminum"
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#070B14] border border-[#1F2D4A] text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-amber-400"
              />
            </div>
          </div>

          {/* Multiple Product Images */}
          <div className="space-y-3 pt-5 border-t border-[#1F2D4A]">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-medium text-white">
                Product Images ({images.length}/{LIMITS.MAX_IMAGES})
              </h3>
              <span className="text-xs text-slate-500">First image is used as cover</span>
            </div>

            {/* Hidden Multi-File Input */}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/*"
              multiple
              onChange={handleFileInputChange}
              className="hidden"
            />

            {/* Upload from Device Dropzone */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingFiles(true);
              }}
              onDragLeave={() => setIsDraggingFiles(false)}
              onDrop={handleDropFiles}
              className={`rounded-xl border border-dashed p-4 flex flex-col sm:flex-row items-center justify-between gap-3 transition-colors ${
                isDraggingFiles
                  ? 'border-amber-400 bg-amber-500/10'
                  : 'border-[#2B3E63] bg-[#090F1C]'
              }`}
            >
              <div className="flex items-center gap-3 text-left">
                <div className="w-10 h-10 rounded-lg bg-[#131D33] border border-[#1F2D4A] flex items-center justify-center shrink-0">
                  {processingImages ? (
                    <Loader2 className="w-4 h-4 text-amber-400 animate-spin" />
                  ) : (
                    <Upload className="w-4 h-4 text-amber-400" />
                  )}
                </div>
                <div>
                  <p className="text-xs font-medium text-white">
                    {processingImages
                      ? 'Compressing & adding photos...'
                      : 'Upload photos from your phone or PC'}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Select multiple PNG, JPG, or WebP images at once, or drag &amp; drop here.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={processingImages || images.length >= LIMITS.MAX_IMAGES}
                onClick={() => fileInputRef.current?.click()}
                className="px-4 py-2 rounded-lg bg-amber-500 text-slate-950 font-semibold text-xs hover:bg-amber-400 transition-colors inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <ImagePlus className="w-4 h-4" />
                Upload Photos
              </button>
            </div>

            {/* Or Add via Image URL */}
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                inputMode="url"
                value={newImageUrl}
                onChange={(e) => {
                  setNewImageUrl(e.target.value);
                  if (imageError) setImageError('');
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddImage();
                  }
                }}
                placeholder="Or paste an image URL (https://...)"
                className="flex-1 px-3.5 py-2 rounded-lg bg-[#070B14] border border-[#1F2D4A] text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-amber-400"
              />
              <button
                type="button"
                onClick={handleAddImage}
                className="px-4 py-2 rounded-lg bg-[#131D33] border border-[#1F2D4A] text-xs font-medium text-white hover:border-amber-400 transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <ImagePlus className="w-4 h-4 text-sky-400" />
                Add URL
              </button>
            </div>

            {imageError && (
              <div className="flex items-start gap-2 p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{imageError}</span>
              </div>
            )}

            {imageNotice && !imageError && (
              <p className="text-xs text-emerald-400">{imageNotice}</p>
            )}

            {images.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                {images.map((url, idx) => (
                  <div
                    key={`${url.slice(0, 32)}-${idx}`}
                    className={`rounded-xl overflow-hidden border bg-[#070B14] flex flex-col ${
                      failedPreviewIndices[idx] ? 'border-amber-500/50' : 'border-[#1F2D4A]'
                    }`}
                  >
                    <ProductVisual
                      src={url}
                      alt={`Product preview ${idx + 1}`}
                      category={category}
                      accentTone={accentTone}
                      compact
                      onLoadError={() =>
                        setFailedPreviewIndices((prev) => ({ ...prev, [idx]: true }))
                      }
                      className="aspect-[4/3] w-full"
                    />
                    <div className="flex items-center justify-between px-2 py-1.5 text-[11px] border-t border-[#1F2D4A]">
                      <span
                        className={
                          failedPreviewIndices[idx]
                            ? 'text-amber-300 font-medium'
                            : idx === 0
                              ? 'text-amber-400 font-medium'
                              : 'text-slate-500'
                        }
                      >
                        {failedPreviewIndices[idx]
                          ? 'Preview blocked'
                          : idx === 0
                            ? 'Cover'
                            : `#${idx + 1}`}
                      </span>
                      <div className="flex items-center gap-1">
                        {idx > 0 && (
                          <button
                            type="button"
                            onClick={() => handlePromoteImage(idx)}
                            title="Set as primary cover"
                            className="p-1 text-slate-400 hover:text-sky-400 cursor-pointer"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleRemoveImage(idx)}
                          title="Remove image"
                          className="p-1 text-slate-400 hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Owner-Only Private Supplier Link */}
          <div className="space-y-4 p-4 rounded-xl bg-[#090F1C] border border-amber-500/30">
            <div className="flex items-start gap-2.5">
              <Lock className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-medium text-amber-300">
                  Private Supplier Sourcing Link (Owner Only)
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Stored in a locked admin-only collection. Customers never see this URL,
                  cost, or note — it appears only inside your admin order notifications.
                </p>
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1">
                Link Where You Found This Item
              </label>
              <div className="relative">
                <Link2 className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="url"
                  maxLength={LIMITS.URL_MAX}
                  value={supplierLink}
                  onChange={(e) => setSupplierLink(e.target.value)}
                  placeholder="https://supplier-marketplace.com/item-page"
                  className="w-full pl-9 pr-3.5 py-2.5 rounded-lg bg-[#070B14] border border-[#1F2D4A] text-sm text-sky-300 placeholder:text-slate-600 focus:outline-none focus:border-amber-400"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  Supplier Name (optional)
                </label>
                <input
                  type="text"
                  maxLength={LIMITS.SUPPLIER_NAME_MAX}
                  value={supplierName}
                  onChange={(e) => setSupplierName(e.target.value)}
                  placeholder="AliExpress / Local Wholesaler"
                  className="w-full px-3.5 py-2 rounded-lg bg-[#070B14] border border-[#1F2D4A] text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-amber-400"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  Wholesale Cost (LKR, optional)
                </label>
                <input
                  type="number"
                  min={0}
                  step="1"
                  value={supplierCost}
                  onChange={(e) => setSupplierCost(e.target.value)}
                  placeholder="9500"
                  className="w-full px-3.5 py-2 rounded-lg bg-[#070B14] border border-[#1F2D4A] text-sm font-mono tabular-nums text-white placeholder:text-slate-600 focus:outline-none focus:border-amber-400"
                />
              </div>
            </div>

            {margin !== null && (
              <p className="text-xs font-mono tabular-nums text-slate-300">
                Estimated Profit per Unit:{' '}
                <span className={margin >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                  {formatLKR(margin)}
                </span>
              </p>
            )}

            <div>
              <label className="block text-xs text-slate-400 mb-1">
                Private Note (optional)
              </label>
              <input
                type="text"
                maxLength={LIMITS.PRIVATE_NOTE_MAX}
                value={privateNote}
                onChange={(e) => setPrivateNote(e.target.value)}
                placeholder="Reminder about adapter, shipping lead time, or variant"
                className="w-full px-3.5 py-2 rounded-lg bg-[#070B14] border border-[#1F2D4A] text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-amber-400"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-[#1F2D4A]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-lg border border-[#1F2D4A] text-sm text-slate-300 hover:text-white cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-lg bg-amber-500 text-slate-950 font-semibold text-sm hover:bg-amber-400 transition-colors inline-flex items-center gap-2 disabled:opacity-60 cursor-pointer"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              {product ? 'Save Changes' : 'Create Product'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
