import { useCallback, useEffect, useMemo, useState } from 'react';
import { Heart, Search, ShoppingCart, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { customerService, extractApiError } from '../services/api';
import { ProductArtwork } from '../components/ProductArtwork';
import { ModulePageHeader } from '../components/ModulePageHeader';
import { formatCOP, getDiscountedPrice } from '../utils/inventoryMath';
import { readCustomerCart, writeCustomerCart } from '../utils/customerStorage';
import type { Product } from '../types/stocknova';

export default function FavoritesPage() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [search, setSearch] = useState('');

  const loadFavorites = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setProducts(await customerService.favorites());
    } catch (loadError) {
      setError(extractApiError(loadError, t('No se pudieron cargar los favoritos.')));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => { void loadFavorites(); }, [loadFavorites]);

  const removeFavorite = async (product: Product) => {
    setError('');
    try {
      await customerService.removeFavorite(product.id);
      setProducts((current) => current.filter((item) => item.id !== product.id));
    } catch (removeError) {
      setError(extractApiError(removeError, t('No se pudo quitar el favorito.')));
    }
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

  const visibleProducts = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return products
      .filter((product) => !query || `${product.name} ${product.sku} ${product.category} ${product.supplier}`.toLocaleLowerCase().includes(query))
      .sort((first, second) => first.name.localeCompare(second.name, 'es'));
  }, [products, search]);

  return (
    <div className="space-y-6">
      <ModulePageHeader
        icon={<Heart />}
        section={t('Tu espacio')}
        title={t('Tus favoritos')}
        description={`${t('Guarda productos para encontrarlos fácilmente cuando quieras hacer un pedido.')} · ${products.length} ${t('productos guardados')}`}
        actions={<Link to="/app/catalogo" className="rounded-xl bg-[#176BFF] px-4 py-2.5 text-sm font-semibold text-white">{t('Explorar catálogo')}</Link>}
      />
      {error && <div role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-200">{error}<button onClick={() => void loadFavorites()} className="ml-3 underline">{t('Reintentar')}</button></div>}
      {notice && <p role="status" className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-200">{notice}</p>}
      {!loading && products.length > 0 && (
        <label className="relative block max-w-xl">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--app-muted)]" />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={`${t('Buscar')} ${t('Favoritos').toLocaleLowerCase()}`}
            aria-label={`${t('Buscar')} ${t('Favoritos').toLocaleLowerCase()}`}
            className="h-11 w-full rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] pl-10 pr-4 text-sm text-[var(--app-text)] outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          />
        </label>
      )}
      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{[1, 2, 3].map((id) => <div key={id} className="h-80 animate-pulse rounded-2xl bg-[#101B35]" />)}</div>
      ) : products.length === 0 && error ? null : products.length === 0 ? (
        <section className="rounded-2xl border border-[var(--app-border)] bg-[var(--app-surface)] px-6 py-16 text-center">
          <Heart className="mx-auto h-10 w-10 text-[var(--module-accent)]" />
          <h2 className="mt-4 text-lg font-semibold">{t('Aún no tienes favoritos')}</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-[var(--app-muted)]">{t('Guarda productos desde el catálogo y aparecerán en esta lista privada.')}</p>
          <Link to="/app/catalogo" className="mt-5 inline-flex rounded-xl bg-[#176BFF] px-4 py-2.5 text-sm font-semibold text-white">{t('Ver catálogo')}</Link>
        </section>
      ) : visibleProducts.length === 0 ? (
        <section className="rounded-2xl border border-[var(--app-border)] bg-[var(--app-surface)] p-10 text-center">
          <p className="text-sm text-[var(--app-muted)]">{t('No encontramos productos')}</p>
        </section>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {visibleProducts.map((product) => (
            <article key={product.id} className="sn-module-card overflow-hidden rounded-2xl border bg-[var(--app-surface)]">
              <div className="aspect-[4/3] overflow-hidden bg-[#0b1222]">
                <ProductArtwork sku={product.sku} name={product.name} category={product.category} imageUrl={product.imageUrl} />
              </div>
              <div className="p-5">
                <p className="text-xs font-semibold uppercase tracking-wide text-[var(--module-accent)]">{product.supplier} · {product.category}</p>
                <h2 className="mt-2 line-clamp-2 min-h-12 font-semibold">{product.name}</h2>
                <p className="mt-3 font-mono-tabular text-lg font-bold">{formatCOP(getDiscountedPrice(product))}</p>
                <p className={`mt-1 text-xs ${product.availabilityLevel === 'AGOTADO' ? 'text-rose-400' : product.availabilityLevel === 'POCAS_UNIDADES' ? 'text-amber-500' : 'text-emerald-500'}`}>{product.availabilityLevel === 'AGOTADO' ? t('Agotado') : product.availabilityLevel === 'POCAS_UNIDADES' ? t('Pocas unidades') : t('Disponible')}</p>
                <div className="mt-4 flex gap-2">
                  <Link to={`/app/catalogo?producto=${encodeURIComponent(product.id)}`} className="inline-flex flex-1 items-center justify-center rounded-xl border border-[var(--app-border)] px-3 py-2.5 text-xs font-semibold text-[var(--app-text)]">{t('Ver detalles')}</Link>
                  <button type="button" disabled={!product.available || product.availabilityLevel === 'AGOTADO'} onClick={() => addToCart(product)} className="flex-1 rounded-xl bg-[#176BFF] px-3 py-2.5 text-xs font-semibold text-white disabled:opacity-50"><ShoppingCart className="mr-1 inline h-4 w-4" />{t('Agregar al carrito')}</button>
                  <button aria-label={`${t('Quitar de favoritos')}: ${product.name}`} onClick={() => void removeFavorite(product)} className="rounded-xl border border-[var(--app-border)] p-2.5 text-rose-400"><Trash2 className="h-4 w-4" /></button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
