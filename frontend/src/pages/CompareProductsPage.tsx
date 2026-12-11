import { useCallback, useEffect, useState } from 'react';
import { ArrowLeftRight, ShoppingCart, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ModulePageHeader } from '../components/ModulePageHeader';
import { ProductArtwork } from '../components/ProductArtwork';
import { useLanguage } from '../context/LanguageContext';
import { extractApiError, productsService } from '../services/api';
import { formatCOP, getDiscountedPrice } from '../utils/inventoryMath';
import { readComparedProductIds, writeComparedProductIds } from '../utils/customerStorage';
import type { Product } from '../types/stocknova';
import { useAuth } from '../context/AuthContext';
import { readCustomerCart, writeCustomerCart } from '../utils/customerStorage';

export default function CompareProductsPage() {
  const { t } = useLanguage();
  const { user } = useAuth();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>(() => user ? readComparedProductIds(user.id) : []);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const allProducts = await productsService.list();
      const visible = selectedIds.flatMap((id) => {
        const product = allProducts.find((item) => item.id === id);
        return product ? [product] : [];
      });
      setProducts(visible);
      if (visible.length !== selectedIds.length) {
        const validIds = visible.map((item) => item.id);
        setSelectedIds(validIds);
        if (user) writeComparedProductIds(user.id, validIds);
      }
    } catch (loadError) {
      setError(extractApiError(loadError, t('No se pudieron cargar los productos para comparar.')));
    } finally {
      setLoading(false);
    }
  }, [selectedIds, t, user]);

  useEffect(() => { void loadProducts(); }, [loadProducts]);

  const removeProduct = (id: string) => {
    const next = selectedIds.filter((item) => item !== id);
    setSelectedIds(next);
    setProducts((current) => current.filter((item) => item.id !== id));
    if (user) writeComparedProductIds(user.id, next);
  };

  const addToCart = (product: Product) => {
    if (!user || !product.available || product.availabilityLevel === 'AGOTADO') return;
    const current = readCustomerCart(user.id);
    const existing = current.find((line) => line.productId === product.id);
    if (existing && existing.quantity >= 10000) {
      setError(t('La cantidad debe ser igual o menor a 10000.'));
      return;
    }
    writeCustomerCart(user.id, existing
      ? current.map((line) => line.productId === product.id ? { ...line, quantity: line.quantity + 1 } : line)
      : [...current, { productId: product.id, quantity: 1 }]);
    setNotice(t('Se agregó el producto al carrito. Abre el catálogo para continuar.'));
  };

  const rows: Array<[string, (product: Product) => React.ReactNode]> = [
    [t('Precio'), (product) => formatCOP(getDiscountedPrice(product))],
    [t('Marca'), (product) => product.supplier],
    [t('Categoría'), (product) => product.category],
    [t('Disponibilidad'), (product) => product.availabilityLevel === 'AGOTADO' ? t('Agotado') : product.availabilityLevel === 'POCAS_UNIDADES' ? t('Pocas unidades') : t('Disponible')],
    [t('Presentación'), (product) => product.presentation || t('No especificado')],
    [t('Garantía'), (product) => product.warranty || t('No especificado')],
    [t('Características'), (product) => Object.entries(product.specifications).map(([name, value]) => `${name}: ${value}`).join(' · ') || t('No especificado')],
  ];

  return (
    <div className="space-y-6">
      <ModulePageHeader icon={<ArrowLeftRight />} section={t('Tu espacio')} title={t('Comparar productos')} description={`${t('Revisa precios y características disponibles para elegir con más confianza.')} · ${products.length}/4 ${t('productos')}`} actions={<Link to="/app/catalogo" className="rounded-xl border border-[var(--app-border)] px-4 py-2.5 text-sm font-semibold">{t('Volver al catálogo')}</Link>} />
      {error && <div role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-200">{error}<button onClick={() => void loadProducts()} className="ml-3 underline">{t('Reintentar')}</button></div>}
      {notice && <p role="status" className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-200">{notice}</p>}
      {loading ? <div className="h-72 animate-pulse rounded-2xl bg-[var(--app-surface)]" /> : products.length === 0 && error ? null : products.length === 0 ? (
        <section className="rounded-2xl border border-[var(--app-border)] bg-[var(--app-surface)] p-10 text-center">
          <ArrowLeftRight className="mx-auto h-9 w-9 text-[var(--module-accent)]" />
          <h2 className="mt-4 text-base font-semibold text-[var(--app-text)]">{t('Aún no hay productos para comparar')}</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-[var(--app-muted)]">{t('Selecciona entre dos y cuatro productos desde el catálogo para revisar sus diferencias.')}</p>
          <Link to="/app/catalogo" className="mt-4 inline-flex rounded-xl bg-[#176BFF] px-4 py-2.5 text-sm font-semibold text-white">{t('Explorar catálogo')}</Link>
        </section>
      ) : (
        <>
        {products.length === 1 && <div role="status" className="rounded-xl border border-blue-500/20 bg-blue-500/5 p-3 text-sm text-[var(--app-muted)]">{t('Agrega otro producto para ver una comparación lado a lado.')}</div>}
        <div className="overflow-x-auto rounded-2xl border border-[var(--app-border)] bg-[var(--app-surface)]">
          <table className="min-w-[58rem] w-full table-fixed border-collapse text-left text-sm">
            <thead>
              <tr>
                <th className="sticky left-0 z-10 w-40 bg-[var(--app-surface)] p-4 text-xs uppercase tracking-wide text-[var(--app-muted)]">{t('Característica')}</th>
                {products.map((product) => (
                  <th key={product.id} className="w-56 border-l border-[var(--app-border)] p-4 align-top">
                    <div className="flex justify-end"><button aria-label={`${t('Quitar de comparación')}: ${product.name}`} onClick={() => removeProduct(product.id)} className="rounded-lg p-1 text-[var(--app-muted)] hover:text-rose-400"><X className="h-4 w-4" /></button></div>
                    <Link to={`/app/catalogo?producto=${encodeURIComponent(product.id)}`} className="block aspect-[4/3] overflow-hidden rounded-xl bg-[var(--app-canvas)]"><ProductArtwork sku={product.sku} name={product.name} category={product.category} imageUrl={product.imageUrl} /></Link>
                    <p className="mt-3 line-clamp-2 min-h-10 font-semibold">{product.name}</p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Link to={`/app/catalogo?producto=${encodeURIComponent(product.id)}`} className="rounded-lg border border-[var(--app-border)] px-2.5 py-2 text-xs font-semibold">{t('Ver detalles')}</Link>
                      <button type="button" disabled={!product.available || product.availabilityLevel === 'AGOTADO'} onClick={() => addToCart(product)} className="inline-flex items-center gap-1 rounded-lg bg-[#176BFF] px-2.5 py-2 text-xs font-semibold text-white disabled:opacity-50"><ShoppingCart className="h-3.5 w-3.5" />{t('Agregar al carrito')}</button>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map(([label, value]) => (
                <tr key={label} className="border-t border-[var(--app-border)]">
                  <th className="sticky left-0 z-10 bg-[var(--app-surface)] p-4 text-xs font-semibold text-[var(--app-muted)]">{label}</th>
                  {products.map((product) => <td key={product.id} className="border-l border-[var(--app-border)] p-4 text-sm">{value(product)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </>
      )}
    </div>
  );
}
