import { useEffect, useState } from 'react';
import {
  Cpu,
  Laptop,
  Package,
  Printer,
  Scale,
  ScanLine,
  Wifi,
} from 'lucide-react';

type ProductArtworkProps = {
  sku: string;
  name: string;
  category?: string;
  imageUrl?: string | null;
  className?: string;
  compact?: boolean;
  loading?: 'eager' | 'lazy';
};

function getCategoryIcon(name: string, category: string) {
  const label = `${name} ${category}`.toLowerCase();
  if (/esc[aá]ner|lector|barcode/.test(label)) return ScanLine;
  if (/impresor|printer/.test(label)) return Printer;
  if (/port[aá]til|laptop|comput/.test(label)) return Laptop;
  if (/sensor|iot|red/.test(label)) return Wifi;
  if (/b[aá]scula|peso/.test(label)) return Scale;
  if (/procesador|chip|electr[oó]nic/.test(label)) return Cpu;
  return Package;
}

function getImageCandidates(sku: string, imageUrl?: string | null) {
  const normalizedSku = sku.trim().toUpperCase();
  const alternateSku = normalizedSku.startsWith('SKU-')
    ? normalizedSku.slice(4)
    : `SKU-${normalizedSku}`;
  const skuFiles = normalizedSku ? [normalizedSku, alternateSku] : [];

  return [...new Set([
    imageUrl,
    ...skuFiles.map((fileSku) => `/images/productos/${encodeURIComponent(fileSku)}.webp`),
  ].filter((url): url is string => Boolean(url)))];
}

export function ProductArtwork({
  sku,
  name,
  category = '',
  imageUrl = null,
  className = '',
  compact = false,
  loading = 'lazy',
}: ProductArtworkProps) {
  const [imageIndex, setImageIndex] = useState(0);
  const imageCandidates = getImageCandidates(sku, imageUrl);
  const image = imageCandidates[imageIndex];

  useEffect(() => {
    setImageIndex(0);
  }, [sku, imageUrl]);

  if (image) {
    return (
      <img
        src={image}
        alt={name}
        loading={loading}
        onError={() => setImageIndex((current) => current + 1)}
        className={`h-full w-full object-contain ${compact ? 'p-1' : 'p-5'} ${className}`}
      />
    );
  }

  const Icon = getCategoryIcon(name, category);
  return (
    <div
      className={`flex h-full w-full items-center justify-center bg-[radial-gradient(circle_at_50%_35%,rgba(249,115,22,0.2),transparent_58%),linear-gradient(145deg,#17233d,#0b1222)] ${className}`}
    >
      <div className="flex flex-col items-center gap-2 text-orange-200">
        <span className={`flex items-center justify-center border border-orange-300/20 bg-orange-400/10 text-orange-300 shadow-[0_0_50px_rgba(249,115,22,0.12)] ${compact ? 'h-8 w-8 rounded-xl' : 'h-24 w-24 rounded-[2rem]'}`}>
          <Icon className={compact ? 'h-4 w-4' : 'h-12 w-12'} strokeWidth={1.3} />
        </span>
        {!compact && <span className="text-xs">{'Imagen no disponible'}</span>}
      </div>
    </div>
  );
}
