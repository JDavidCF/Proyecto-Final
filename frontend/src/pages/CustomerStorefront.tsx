import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { createPortal } from 'react-dom';
import {
  ArrowDownWideNarrow,
  Boxes,
  Calculator,
  Check,
  ChevronDown,
  GitCompareArrows,
  Heart,
  SlidersHorizontal,
  MapPin,
  Package,
  Search,
  ShoppingCart,
  Trash2,
  X,
} from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import { customerService, extractApiError, ordersService, productsService } from '../services/api';
import { ProductArtwork } from '../components/ProductArtwork';
import { CustomerStorefrontExperience } from '../components/CustomerStorefrontExperience';
import { QuantityStepper } from '../components/QuantityStepper';
import {
  calculateSaleItemsTotal,
  formatCOP,
  getDiscountedPrice,
} from '../utils/inventoryMath';
import type { Product } from '../types/stocknova';
import { ModulePageHeader } from '../components/ModulePageHeader';
import { readComparedProductIds, readCustomerCart, writeComparedProductIds, writeCustomerCart } from '../utils/customerStorage';

type StorefrontProps = {
  products: Product[];
  loading: boolean;
  error: string;
  onRefresh: () => Promise<void>;
};

type CartLine = { productId: string; quantity: number };
type StockFilter = 'TODOS' | 'DISPONIBLES' | 'POCAS_UNIDADES' | 'AGOTADOS';
type SortOrder = 'RELEVANCIA' | 'PRECIO_MENOR' | 'PRECIO_MAYOR' | 'NOMBRE';

function ProductPrice({ product, large = false }: { product: Product; large?: boolean }) {
  const discountedPrice = getDiscountedPrice(product);
  const hasDiscount = product.discountPercentage > 0;

  return (
    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
      <span className={`font-mono-tabular font-bold text-[var(--app-text)] ${large ? 'text-2xl' : 'text-lg'}`}>
        {formatCOP(discountedPrice)}
      </span>
      {hasDiscount && (
        <span className="font-mono-tabular text-xs text-[#94A3B8] line-through">
          {formatCOP(product.price)}
        </span>
      )}
    </div>
  );
}

export function CustomerStorefront({ products, loading, error, onRefresh }: StorefrontProps) {
  const { user } = useAuth();
  const { t } = useLanguage();
  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('TODAS');
  const [stockFilter, setStockFilter] = useState<StockFilter>('TODOS');
  const [sortOrder, setSortOrder] = useState<SortOrder>('RELEVANCIA');
  const [discountOnly, setDiscountOnly] = useState(false);
  const [brand, setBrand] = useState('TODAS');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [detailProduct, setDetailProduct] = useState<Product | null>(null);
  const [detailQuantity, setDetailQuantity] = useState(1);
  const [detailImage, setDetailImage] = useState<string | null>(null);
  const [cart, setCart] = useState<CartLine[]>(() => user ? readCustomerCart(user.id) : []);
  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [cartError, setCartError] = useState('');
  const [success, setSuccess] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(new Set());
  const [favoriteError, setFavoriteError] = useState('');
  const [addressError, setAddressError] = useState('');
  const [savedAddresses, setSavedAddresses] = useState<Array<{ id: string; label: string; address: string; city: string; instructions: string | null; default: boolean }>>([]);
  const [selectedAddressId, setSelectedAddressId] = useState('');
  const [comparedIds, setComparedIds] = useState<string[]>(() => user ? readComparedProductIds(user.id) : []);
  const [compareError, setCompareError] = useState('');
  const submittingRef = useRef(false);
  const detailDialogRef = useRef<HTMLDivElement>(null);

  const categories = useMemo(
    () => ['TODAS', ...Array.from(new Set(products.map((product) => product.category))).sort()],
    [products]
  );
  const brands = useMemo(
    () => ['TODAS', ...Array.from(new Set(products.map((product) => product.supplier))).sort()],
    [products]
  );
  const discountedProductsCount = products.filter((product) => product.discountPercentage > 0 && product.available).length;

  useEffect(() => {
    let active = true;
    customerService.favorites().then((items) => {
      if (active) setFavoriteIds(new Set(items.map((item) => item.id)));
    }).catch((favoriteLoadError: unknown) => {
      if (active) setFavoriteError(extractApiError(favoriteLoadError, t('No se pudieron cargar los favoritos.')));
    });
    customerService.addresses().then((items) => {
      if (!active) return;
      const saved = items.map((item) => ({ id: item.id, label: item.alias, address: item.address, city: item.city, instructions: item.instructions, default: item.default }));
      setSavedAddresses(saved);
      const defaultAddress = saved.find((item) => item.default);
      if (defaultAddress) {
        setSelectedAddressId(defaultAddress.id);
        setDeliveryAddress(`${defaultAddress.address}, ${defaultAddress.city}${defaultAddress.instructions ? `\n${t('Indicaciones')}: ${defaultAddress.instructions}` : ''}`);
      }
    }).catch((addressLoadError: unknown) => {
      if (active) setAddressError(extractApiError(addressLoadError, t('No se pudieron cargar las direcciones guardadas.')));
    });
    return () => { active = false; };
  }, [t]);

  useEffect(() => {
    if (user) setCart(readCustomerCart(user.id));
  }, [user?.id]);

  useEffect(() => {
    if (user) writeCustomerCart(user.id, cart);
  }, [cart, user]);

  useEffect(() => {
    if (user) writeComparedProductIds(user.id, comparedIds);
  }, [comparedIds, user?.id]);

  const filteredProducts = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    const filtered = products.filter((product) => {
      const matchesSearch = !query
        || [
          product.name,
          product.sku,
          product.category,
          product.supplier,
          product.description ?? '',
          product.presentation ?? '',
          product.warranty ?? '',
          ...Object.keys(product.specifications),
          ...Object.values(product.specifications),
        ].join(' ').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
          .toLocaleLowerCase().includes(query.normalize('NFD').replace(/[\u0300-\u036f]/g, ''));
      const matchesCategory = category === 'TODAS' || product.category === category;
      const matchesDiscount = !discountOnly || product.discountPercentage > 0;
      const price = getDiscountedPrice(product);
      const matchesBrand = brand === 'TODAS' || product.supplier === brand;
      const matchesMinPrice = !minPrice || price >= Number(minPrice);
      const matchesMaxPrice = !maxPrice || price <= Number(maxPrice);
      const matchesStock = stockFilter === 'TODOS'
        || (stockFilter === 'DISPONIBLES' && product.availabilityLevel === 'DISPONIBLE')
        || (stockFilter === 'POCAS_UNIDADES' && product.availabilityLevel === 'POCAS_UNIDADES')
        || (stockFilter === 'AGOTADOS' && product.availabilityLevel === 'AGOTADO');
      return matchesSearch && matchesCategory && matchesDiscount && matchesStock && matchesBrand && matchesMinPrice && matchesMaxPrice;
    });

    return filtered.sort((first, second) => {
      if (sortOrder === 'PRECIO_MENOR') {
        return getDiscountedPrice(first) - getDiscountedPrice(second);
      }
      if (sortOrder === 'PRECIO_MAYOR') {
        return getDiscountedPrice(second) - getDiscountedPrice(first);
      }
      if (sortOrder === 'NOMBRE') {
        return first.name.localeCompare(second.name, 'es');
      }
      return Number(second.availabilityLevel !== 'AGOTADO') - Number(first.availabilityLevel !== 'AGOTADO')
        || Number(second.discountPercentage > 0) - Number(first.discountPercentage > 0);
    });
  }, [products, search, category, stockFilter, discountOnly, sortOrder, brand, minPrice, maxPrice]);

  const cartLines = useMemo(
    () => cart.flatMap((line) => {
      const product = products.find((item) => item.id === line.productId);
      return product ? [{ ...line, product }] : [];
    }),
    [cart, products]
  );
  const cartCount = cart.reduce((total, line) => total + line.quantity, 0);
  const cartTotal = calculateSaleItemsTotal(
    cartLines.map((line) => ({
      quantity: line.quantity,
      unitPrice: getDiscountedPrice(line.product),
    }))
  );

  const addToCart = (product: Product, quantity = 1) => {
    setCartError('');
    setSuccess('');
    if (!product.available || product.availabilityLevel === 'AGOTADO') {
      setCartError(t('Este producto no está disponible para compra.'));
      return;
    }

    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 10000) {
      setCartError(t('Ingresa una cantidad válida.'));
      return;
    }

    const existing = cart.find((line) => line.productId === product.id);
    if (existing && existing.quantity + quantity > 10000) {
      setCartError(t('La cantidad debe ser igual o menor a 10000.'));
      return;
    }
    setCart(existing
      ? cart.map((line) => line.productId === product.id
        ? { ...line, quantity: line.quantity + quantity }
        : line)
      : [...cart, { productId: product.id, quantity }]);
  };

  const changeCartQuantity = (product: Product, quantity: number) => {
    setCartError('');
    if (!Number.isInteger(quantity)) {
      setCartError(t('Ingresa una cantidad válida.'));
      return;
    }
    if (quantity < 1) {
      setCart((current) => current.filter((line) => line.productId !== product.id));
      return;
    }
    if (quantity > 10000) {
      setCartError(t('La cantidad debe ser igual o menor a 10000.'));
      return;
    }
    setCart((current) => current.map((line) => line.productId === product.id
      ? { ...line, quantity }
      : line));
  };

  const handleCheckout = async () => {
    if (submittingRef.current) return;
    setCartError('');
    setSuccess('');
    if (cartLines.length === 0) {
      setCartError(t('Agrega al menos un producto antes de crear el pedido.'));
      return;
    }
    if (deliveryAddress.trim().length < 8) {
      setCartError(t('Ingresa una dirección de entrega completa (mínimo 8 caracteres).'));
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    try {
      const latestProducts = await productsService.list();
      const unavailableLine = cartLines.find((line) => {
        const latest = latestProducts.find((product) => product.id === line.productId);
        return !latest || !latest.available || latest.availabilityLevel === 'AGOTADO';
      });

      if (unavailableLine) {
        setCart((current) => current.filter((line) => (
          latestProducts.some((product) => product.id === line.productId)
        )));
        await onRefresh();
        setCartError(
          t('La disponibilidad de uno de los productos cambió. Revisa tu carrito y vuelve a intentar.')
        );
        return;
      }

      const changedPriceLine = cartLines.find((line) => {
        const latest = latestProducts.find((product) => product.id === line.productId);
        return latest && (
          latest.price !== line.product.price
          || latest.discountPercentage !== line.product.discountPercentage
        );
      });
      if (changedPriceLine) {
        await onRefresh();
        setCartError(
          t('El precio o descuento de un producto cambió. Revisa los nuevos valores antes de continuar.')
        );
        return;
      }

      const order = await ordersService.create({
        items: cartLines.map(({ productId, quantity }) => ({ productId, quantity })),
        deliveryAddress: deliveryAddress.trim(),
      });
      setCart([]);
      setCartOpen(false);
      setCheckoutOpen(false);
      setSuccess(`${t('Pedido creado correctamente')}: ${order.code}.`);
    } catch (submitError) {
      setCartError(extractApiError(submitError, t('No se pudo crear el pedido.')));
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const toggleFavorite = async (product: Product) => {
    setFavoriteError('');
    try {
      if (favoriteIds.has(product.id)) {
        await customerService.removeFavorite(product.id);
        setFavoriteIds((current) => {
          const next = new Set(current);
          next.delete(product.id);
          return next;
        });
      } else {
        await customerService.addFavorite(product.id);
        setFavoriteIds((current) => new Set(current).add(product.id));
      }
    } catch (favoriteActionError) {
      setFavoriteError(extractApiError(favoriteActionError, t('No se pudo actualizar el favorito.')));
    }
  };

  const toggleCompared = (product: Product) => {
    setCompareError('');
    if (comparedIds.includes(product.id)) {
      setComparedIds((current) => current.filter((id) => id !== product.id));
      return;
    }
    if (comparedIds.length >= 4) {
      setCompareError(t('Puedes comparar hasta cuatro productos a la vez.'));
      return;
    }
    setComparedIds((current) => [...current, product.id]);
  };

  const openProductDetails = (product: Product) => {
    setDetailProduct(product);
    setDetailImage(product.imageUrl);
    setDetailQuantity(1);
  };

  const openCatalog = () => {
    document.getElementById('catalogo-productos')?.scrollIntoView({ behavior: 'smooth' });
  };

  const openFeatured = () => {
    document.getElementById('productos-destacados')?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    const productId = searchParams.get('producto');
    const nextParams = new URLSearchParams(searchParams);
    let hasChanges = false;
    if (searchParams.get('carrito') === 'abrir' && user) {
      setCart(readCustomerCart(user.id));
      setCartOpen(true);
      nextParams.delete('carrito');
      hasChanges = true;
    }
    if (productId) {
      const product = products.find((item) => item.id === productId);
      if (product) {
        openProductDetails(product);
        nextParams.delete('producto');
        hasChanges = true;
      }
    }
    if (hasChanges) setSearchParams(nextParams, { replace: true });
  }, [products, searchParams, setSearchParams, user]);

  useEffect(() => {
    if (!detailProduct) return;
    detailDialogRef.current?.scrollTo({ top: 0 });
  }, [detailProduct?.id]);

  useEffect(() => {
    const isDetailOpen = detailProduct !== null;
    if (!isDetailOpen || !detailDialogRef.current) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setDetailProduct(null);
        setDetailImage(null);
      }
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', closeOnEscape);
    requestAnimationFrame(() => detailDialogRef.current?.focus());
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', closeOnEscape);
      previousFocus?.focus();
    };
  }, [detailProduct !== null]);

  return (
    <div className="space-y-6">
      <ModulePageHeader
        icon={<ShoppingCart />}
        section={t('Tienda StockNova')}
        title={t('Explora nuestro catálogo')}
        description={t('Descubre productos, compara alternativas y prepara tus pedidos con información comercial clara.')}
        actions={
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            aria-label={`${t('Abrir carrito')}, ${cartCount} ${t('productos')}`}
            className="relative inline-flex items-center gap-2 rounded-xl bg-[#176BFF] px-4 py-2.5 text-xs font-bold text-white shadow-lg shadow-blue-950/20 transition hover:bg-blue-500 active:scale-[0.98]"
          >
            <ShoppingCart className="h-4 w-4" />
            {t('Mi carrito')}
            <span className="rounded-full bg-black/20 px-2 py-0.5 font-mono-tabular">{cartCount}</span>
          </button>
        }
      />

      <CustomerStorefrontExperience
        products={products}
        categories={categories}
        discountedProductsCount={discountedProductsCount}
        onOpenProduct={openProductDetails}
        onSelectCategory={(selectedCategory) => {
          setCategory(selectedCategory);
          openCatalog();
        }}
        onOpenCatalog={openCatalog}
        onShowFeatured={openFeatured}
        onShowDiscounts={() => {
          setDiscountOnly(true);
          setCategory('TODAS');
          openCatalog();
        }}
      />

      {error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200">
          <span>{error}</span>
          <button type="button" onClick={() => void onRefresh()} className="font-semibold underline underline-offset-4">{t('Reintentar')}</button>
        </div>
      )}
      {favoriteError && <p role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-200">{favoriteError}</p>}
      {success && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-200">
          <span className="inline-flex items-center gap-2"><Check className="h-4 w-4" />{success}</span>
          <Link to="/app/historial-compras" className="font-semibold underline underline-offset-4">
            {t('Historial de compras')}
          </Link>
        </div>
      )}
      {cartError && !cartOpen && !checkoutOpen && (
        <div role="alert" className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200">
          {cartError}
        </div>
      )}
      {addressError && <p role="alert" className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-200">{addressError}</p>}
      {compareError && <p role="alert" className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-200">{compareError}</p>}

      <section
        aria-label={t('Filtros del catálogo')}
        id="catalogo-productos"
        className="scroll-mt-24 rounded-2xl border border-[var(--app-border)] bg-[var(--app-surface)] p-4 sm:p-5"
      >
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_13rem_auto]">
          <label className="relative block">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t('Buscar producto, marca, categoría o SKU')}
              aria-label={t('Buscar productos')}
              className="h-11 w-full rounded-xl border border-[var(--app-border)] bg-[var(--app-canvas)] pl-10 pr-4 text-sm text-[var(--app-text)] placeholder:text-[var(--app-muted)] focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
          </label>

          <label className="relative block">
            <span className="sr-only">{t('Ordenar productos')}</span>
            <ArrowDownWideNarrow className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
            <select
              value={sortOrder}
              onChange={(event) => setSortOrder(event.target.value as SortOrder)}
              className="h-11 w-full appearance-none rounded-xl border border-[var(--app-border)] bg-[var(--app-canvas)] pl-10 pr-9 text-sm text-[var(--app-text)] focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            >
              <option value="RELEVANCIA">{t('Disponibles primero')}</option>
              <option value="PRECIO_MENOR">{t('Precio: menor a mayor')}</option>
              <option value="PRECIO_MAYOR">{t('Precio: mayor a menor')}</option>
              <option value="NOMBRE">{t('Nombre')}</option>
            </select>
            <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
          </label>

          <button type="button" onClick={() => setFiltersOpen((open) => !open)} aria-expanded={filtersOpen} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-[var(--app-border)] px-4 text-sm font-semibold text-[var(--app-text)] hover:border-blue-500">
            <SlidersHorizontal className="h-4 w-4" />{t('Filtros')}<ChevronDown className={`h-4 w-4 transition-transform ${filtersOpen ? 'rotate-180' : ''}`} />
          </button>
        </div>

        {filtersOpen && <div className="mt-4 grid gap-3 rounded-xl border border-[var(--app-border)] bg-[var(--app-canvas)] p-3 sm:grid-cols-2 xl:grid-cols-4">
          <label className="text-xs font-medium text-[var(--app-muted)]">{t('Disponibilidad')}<select value={stockFilter} onChange={(event) => setStockFilter(event.target.value as StockFilter)} className="mt-1 h-10 w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-3 text-sm text-[var(--app-text)]"><option value="TODOS">{t('Todas')}</option><option value="DISPONIBLES">{t('Disponibles')}</option><option value="POCAS_UNIDADES">{t('Pocas unidades')}</option><option value="AGOTADOS">{t('Agotados')}</option></select></label>
          <label className="text-xs font-medium text-[var(--app-muted)]">{t('Marca')}<select value={brand} onChange={(event) => setBrand(event.target.value)} className="mt-1 h-10 w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-3 text-sm text-[var(--app-text)]">{brands.map((item) => <option key={item} value={item}>{item === 'TODAS' ? t('Todas las marcas') : item}</option>)}</select></label>
          <label className="text-xs font-medium text-[var(--app-muted)]">{t('Precio mínimo')}<input type="number" min="0" value={minPrice} onChange={(event) => setMinPrice(event.target.value)} className="mt-1 h-10 w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-3 text-sm text-[var(--app-text)]" /></label>
          <label className="text-xs font-medium text-[var(--app-muted)]">{t('Precio máximo')}<input type="number" min="0" value={maxPrice} onChange={(event) => setMaxPrice(event.target.value)} className="mt-1 h-10 w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-3 text-sm text-[var(--app-text)]" /></label>
        </div>}

        <div className="mt-4 flex flex-wrap items-center gap-2">
          {categories.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setCategory(item)}
              className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                category === item
                  ? 'border-blue-500 bg-blue-600 text-white'
                  : 'border-[var(--app-border)] text-[var(--app-text)] hover:border-blue-500'
              }`}
            >
              {item === 'TODAS' ? t('Todas las categorías') : item}
            </button>
          ))}
          <label className="ml-auto inline-flex cursor-pointer items-center gap-2 rounded-full border border-blue-400/25 bg-blue-500/10 px-3.5 py-1.5 text-xs font-semibold text-blue-600 dark:text-blue-200">
            <input
              type="checkbox"
              checked={discountOnly}
              onChange={(event) => setDiscountOnly(event.target.checked)}
              className="accent-blue-600"
            />
            {t('Con descuento')}
          </label>
        </div>
        {(category !== 'TODAS' || brand !== 'TODAS' || stockFilter !== 'TODOS' || discountOnly || minPrice || maxPrice) && <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[var(--app-border)] pt-3">
          {[category !== 'TODAS' && { label: category, clear: () => setCategory('TODAS') }, brand !== 'TODAS' && { label: brand, clear: () => setBrand('TODAS') }, stockFilter !== 'TODOS' && { label: t(stockFilter === 'DISPONIBLES' ? 'Disponibles' : stockFilter === 'POCAS_UNIDADES' ? 'Pocas unidades' : 'Agotados'), clear: () => setStockFilter('TODOS') }, discountOnly && { label: t('Con descuento'), clear: () => setDiscountOnly(false) }, minPrice && { label: `${t('Desde')} ${formatCOP(Number(minPrice))}`, clear: () => setMinPrice('') }, maxPrice && { label: `${t('Hasta')} ${formatCOP(Number(maxPrice))}`, clear: () => setMaxPrice('') }].filter((chip): chip is { label: string; clear: () => void } => Boolean(chip)).map((chip) => <button key={chip.label} type="button" onClick={chip.clear} className="rounded-full bg-blue-500/10 px-3 py-1 text-xs text-blue-600 dark:text-blue-200">{chip.label} ×</button>)}
          <button type="button" onClick={() => { setCategory('TODAS'); setBrand('TODAS'); setStockFilter('TODOS'); setDiscountOnly(false); setMinPrice(''); setMaxPrice(''); setSearch(''); }} className="ml-auto text-xs font-semibold text-[var(--app-muted)] underline">{t('Limpiar filtros')}</button>
        </div>}
      </section>

      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-[var(--app-muted)]">
          <span className="font-semibold text-[var(--app-text)]">{filteredProducts.length}</span>{' '}
          {t('productos encontrados')}
        </p>
        {comparedIds.length > 0 && <Link to="/app/comparar" className="inline-flex items-center gap-2 rounded-xl border border-blue-400/30 bg-blue-500/10 px-3 py-2 text-xs font-semibold text-blue-600 dark:text-blue-200"><GitCompareArrows className="h-4 w-4" />{t('Comparar')} ({comparedIds.length}/4)</Link>}
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
          {[1, 2, 3, 4, 5, 6].map((item) => (
            <div key={item} className="h-[30rem] animate-pulse rounded-2xl border border-white/5 bg-[#101B35]" />
          ))}
        </div>
      ) : error ? null : filteredProducts.length === 0 ? (
        <div className="rounded-2xl border border-[var(--app-border)] bg-[var(--app-surface)] p-12 text-center">
          <Package className="mx-auto h-10 w-10 text-blue-400" />
          <h2 className="mt-4 text-lg font-semibold text-[var(--app-text)]">{products.length ? t('No encontramos productos') : t('El catálogo aún está vacío')}</h2>
          <p className="mt-1 text-sm text-[var(--app-muted)]">{products.length ? t('Prueba otra búsqueda o ajusta los filtros del catálogo.') : t('No hay productos disponibles en este momento. Vuelve a consultar más tarde.')}</p>
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setCategory('TODAS');
              setStockFilter('TODOS');
              setDiscountOnly(false);
            }}
            className="mt-4 rounded-lg border border-blue-400/40 px-4 py-2 text-xs font-semibold text-blue-500 hover:bg-blue-400/10"
          >
            {t('Limpiar filtros')}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
          {filteredProducts.map((product, index) => {
            const canBuy = product.available && product.availabilityLevel !== 'AGOTADO';
            return (
              <motion.article
                key={product.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25, delay: Math.min(index * 0.035, 0.25) }}
                className="group flex min-w-0 flex-col overflow-hidden rounded-2xl border border-[var(--app-border)] bg-[var(--app-surface)] transition duration-200 hover:-translate-y-1 hover:border-blue-400/50 hover:shadow-xl hover:shadow-blue-950/10"
              >
                <div className="relative aspect-[4/3] overflow-hidden border-b border-[var(--app-border)] bg-[#0b1222]">
                  <ProductArtwork
                    sku={product.sku}
                    name={product.name}
                    category={product.category}
                    imageUrl={product.imageUrl}
                    className="transition-transform duration-300 group-hover:scale-[1.03]"
                    loading="lazy"
                  />
                  <button type="button" onClick={() => void toggleFavorite(product)} aria-label={`${favoriteIds.has(product.id) ? t('Quitar de favoritos') : t('Agregar a favoritos')}: ${product.name}`} aria-pressed={favoriteIds.has(product.id)} className={`absolute right-3 top-3 flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-[#080D1B]/80 backdrop-blur transition hover:scale-105 ${favoriteIds.has(product.id) ? 'text-rose-400' : 'text-white'}`}><Heart className={`h-5 w-5 transition-transform ${favoriteIds.has(product.id) ? 'fill-current scale-105' : ''}`} /></button>
                  {product.discountPercentage > 0 && (
                    <span className="absolute left-3 top-3 rounded-full bg-rose-600 px-2.5 py-1 text-[10px] font-bold text-white shadow-lg">
                      -{product.discountPercentage}%
                    </span>
                  )}
                  {!canBuy && (
                    <span className="absolute bottom-3 left-3 rounded-full bg-[#080D1B]/85 px-2.5 py-1 text-[10px] font-semibold text-white">
                      {t('Agotado')}
                    </span>
                  )}
                </div>

                <div className="flex flex-1 flex-col p-4 sm:p-5">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--module-accent)]">
                    {product.supplier}
                  </p>
                  <h2 className="mt-1 min-h-12 line-clamp-2 text-base font-semibold leading-6 text-[var(--app-text)]">
                    {product.name}
                  </h2>
                  <p className="mt-1 truncate text-xs text-[var(--app-muted)]">{product.category} · {product.sku}</p>

                  <div className="mt-4 flex items-end justify-between gap-2">
                    <ProductPrice product={product} />
                    <span className={`shrink-0 text-[11px] font-medium ${canBuy ? product.availabilityLevel === 'POCAS_UNIDADES' ? 'text-amber-500' : 'text-emerald-500' : 'text-[var(--app-muted)]'}`}>
                      {product.availabilityLevel === 'AGOTADO' ? t('Agotado') : product.availabilityLevel === 'POCAS_UNIDADES' ? t('Pocas unidades') : t('Disponible')}
                    </span>
                  </div>

                  <div className="mt-4 grid grid-cols-[1fr_auto] gap-2 border-t border-[var(--app-border)] pt-4">
                    <button
                      type="button"
                      disabled={!canBuy}
                      onClick={() => addToCart(product)}
                      className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#176BFF] px-3 py-2.5 text-xs font-bold text-white transition hover:bg-blue-500 active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-slate-500 disabled:text-slate-200"
                    >
                      <ShoppingCart className="h-4 w-4" /> {t('Agregar al carrito')}
                    </button>
                    <button
                      type="button"
                      onClick={() => openProductDetails(product)}
                      aria-label={`${t('Ver detalles de')} ${product.name}`}
                      className="rounded-xl border border-[var(--app-border)] px-3 text-xs font-semibold text-[var(--app-text)] transition hover:border-blue-400"
                    >
                      {t('Detalles')}
                    </button>
                  </div>
                  <button type="button" onClick={() => toggleCompared(product)} aria-pressed={comparedIds.includes(product.id)} className={`mt-2 inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition ${comparedIds.includes(product.id) ? 'text-blue-500' : 'text-[var(--app-muted)] hover:text-[var(--app-text)]'}`}><GitCompareArrows className="h-3.5 w-3.5" />{comparedIds.includes(product.id) ? t('En comparación') : t('Añadir para comparar')}</button>
                </div>
              </motion.article>
            );
          })}
        </div>
      )}

      {createPortal(
        <AnimatePresence>
          {detailProduct && (
            <motion.div
              key={detailProduct.id}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-[70] flex items-center justify-center overflow-y-auto bg-black/70 p-4 backdrop-blur-sm"
              onMouseDown={(event) => {
                if (event.target === event.currentTarget) {
                  setDetailProduct(null);
                  setDetailImage(null);
                }
              }}
            >
              <motion.div
                ref={detailDialogRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby="product-detail-title"
                tabIndex={-1}
                initial={{ opacity: 0, y: 12, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.98 }}
                className="max-h-[92dvh] w-full max-w-6xl overflow-y-auto overscroll-contain rounded-2xl border border-[var(--app-border)] bg-[var(--app-surface)] shadow-2xl focus:outline-none"
              >
                <div className="flex items-start justify-between gap-4 border-b border-[var(--app-border)] p-5 sm:p-6">
                  <div>
                    <p className="font-mono-tabular text-xs text-[var(--module-accent)]">{detailProduct.sku}</p>
                    <h2 id="product-detail-title" className="mt-1 text-2xl font-bold text-[var(--app-text)] sm:text-3xl">{detailProduct.name}</h2>
                    <p className="mt-1 text-base text-[var(--app-muted)]">{detailProduct.category} · {detailProduct.supplier}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => { setDetailProduct(null); setDetailImage(null); }}
                    aria-label={t('Cerrar detalles')}
                    className="rounded-lg p-2 text-[var(--app-muted)] transition hover:bg-[var(--app-surface-raised)] hover:text-[var(--app-text)]"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                <div className="grid gap-6 p-5 sm:p-7 md:grid-cols-[minmax(0,1.1fr)_minmax(20rem,0.9fr)]">
                  <div>
                  <div className="aspect-square max-h-[34rem] overflow-hidden rounded-2xl border border-[var(--app-border)] bg-[#0b1222]">
                    <ProductArtwork
                      sku={detailProduct.sku}
                      name={detailProduct.name}
                      category={detailProduct.category}
                      imageUrl={detailImage ?? detailProduct.imageUrl}
                      loading="eager"
                    />
                  </div>
                  {detailProduct.galleryImages.length > 0 && <div className="mt-3 flex gap-2 overflow-x-auto pb-2">
                    {[detailProduct.imageUrl, ...detailProduct.galleryImages].filter((image): image is string => Boolean(image)).map((image, index) => <button key={`${image}-${index}`} type="button" aria-label={`${t('Ver imagen')} ${index + 1}`} aria-pressed={detailImage === image} onClick={() => setDetailImage(image)} className={`h-16 w-16 shrink-0 overflow-hidden rounded-xl border bg-[#0b1222] ${detailImage === image ? 'border-blue-400' : 'border-[var(--app-border)]'}`}><img src={image} alt="" loading="lazy" className="h-full w-full object-contain p-1" /></button>)}
                  </div>}
                  </div>
                  <div className="flex flex-col">
                    <div className="flex-1">
                      <p className="text-sm uppercase tracking-[0.12em] text-[var(--app-muted)]">{t('Precio unitario')}</p>
                      <div className="mt-1"><ProductPrice product={detailProduct} large /></div>
                      {detailProduct.discountPercentage > 0 && (
                        <p className="mt-1 text-sm font-semibold text-rose-300">
                          {t('Descuento aplicado')}: {detailProduct.discountPercentage}%
                        </p>
                      )}
                      <p className={`mt-3 text-sm font-semibold ${detailProduct.availabilityLevel === 'AGOTADO' ? 'text-rose-400' : detailProduct.availabilityLevel === 'POCAS_UNIDADES' ? 'text-amber-500' : 'text-emerald-500'}`}>
                        {detailProduct.availabilityLevel === 'AGOTADO' ? t('Agotado') : detailProduct.availabilityLevel === 'POCAS_UNIDADES' ? t('Pocas unidades') : t('Disponible')}
                      </p>
                      {detailProduct.description && <p className="mt-4 whitespace-pre-line text-sm leading-6 text-[var(--app-muted)]">{detailProduct.description}</p>}
                      <dl className="mt-5 divide-y divide-[var(--app-border)] rounded-xl border border-[var(--app-border)] bg-[var(--app-canvas)] px-4 sm:px-5">
                        {[
                          [t('Código SKU'), detailProduct.sku],
                          [t('Categoría'), detailProduct.category],
                          [t('Marca'), detailProduct.supplier],
                          ...(detailProduct.presentation ? [[t('Presentación'), detailProduct.presentation]] : []),
                          ...(detailProduct.warranty ? [[t('Garantía'), detailProduct.warranty]] : []),
                        ].map(([label, value]) => (
                          <div key={label} className="flex items-center justify-between gap-3 py-4 text-sm">
                            <dt className="text-[var(--app-muted)]">{label}</dt>
                            <dd className="text-right font-medium text-[var(--app-text)]">{value}</dd>
                          </div>
                        ))}
                      </dl>
                      {Object.keys(detailProduct.specifications).length > 0 && <section className="mt-5">
                        <h3 className="text-sm font-semibold text-[var(--app-text)]">{t('Características')}</h3>
                        <dl className="mt-2 divide-y divide-[var(--app-border)] rounded-xl border border-[var(--app-border)] bg-[var(--app-canvas)] px-4">
                          {Object.entries(detailProduct.specifications).map(([label, value]) => <div key={label} className="flex justify-between gap-3 py-3 text-sm"><dt className="text-[var(--app-muted)]">{label}</dt><dd className="text-right text-[var(--app-text)]">{value}</dd></div>)}
                        </dl>
                      </section>}
                    </div>
                    {detailProduct.availabilityLevel !== 'AGOTADO' && <label className="mt-5 block text-xs font-medium text-[var(--app-muted)]">{t('Cantidad')}
                      <input type="text" inputMode="numeric" pattern="[0-9]*" value={detailQuantity} onChange={(event) => setDetailQuantity(Number(event.target.value.replace(/\D/g, '')))} className="mt-1 block w-28 rounded-xl border border-[var(--app-border)] bg-[var(--app-canvas)] px-3 py-2.5 text-sm text-[var(--app-text)]" />
                    </label>}
                    <button
                      type="button"
                      disabled={!detailProduct.available || detailProduct.availabilityLevel === 'AGOTADO' || detailQuantity < 1}
                      onClick={() => {
                        addToCart(detailProduct, detailQuantity);
                        setDetailProduct(null);
                      }}
                      className="mt-5 inline-flex items-center justify-center gap-2 rounded-xl bg-[#176BFF] px-4 py-3 text-sm font-bold text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:bg-slate-500 disabled:text-slate-200"
                    >
                      <ShoppingCart className="h-4 w-4" /> {t('Agregar al carrito')}
                    </button>
                  </div>
                </div>
                {(detailProduct.description || detailProduct.galleryImages.length > 0 || Object.keys(detailProduct.specifications).length > 0) && <section className="border-t border-[var(--app-border)] p-5 sm:p-7">
                  <h3 className="font-semibold text-[var(--app-text)]">{t('Productos relacionados')}</h3>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {products.filter((product) => product.id !== detailProduct.id && product.category === detailProduct.category && product.availabilityLevel !== 'AGOTADO').slice(0, 3).map((product) => <button key={product.id} type="button" onClick={() => openProductDetails(product)} className="flex items-center gap-3 rounded-xl border border-[var(--app-border)] bg-[var(--app-canvas)] p-2 text-left"><span className="h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-[#0b1222]"><ProductArtwork sku={product.sku} name={product.name} category={product.category} imageUrl={product.imageUrl} compact /></span><span className="min-w-0"><span className="block truncate text-xs font-semibold">{product.name}</span><span className="mt-1 block text-xs text-[var(--app-muted)]">{formatCOP(getDiscountedPrice(product))}</span></span></button>)}
                  </div>
                </section>}
                </motion.div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}

      <AnimatePresence>
        {cartOpen && (
          <div className="fixed inset-0 z-[80] flex justify-end bg-black/70 backdrop-blur-sm">
            <button
              type="button"
              aria-label={t('Cerrar carrito')}
              onClick={() => setCartOpen(false)}
              className="absolute inset-0 cursor-default"
            />
            <motion.aside
              role="dialog"
              aria-modal="true"
              aria-label={t('Mi carrito')}
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 30, stiffness: 280 }}
              className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-white/10 bg-[#101B35] shadow-2xl"
            >
              <header className="flex items-center justify-between border-b border-white/10 p-5">
                <div>
                  <h2 className="text-lg font-bold text-[#F8FAFC]">{t('Tu carrito')}</h2>
                  <p className="text-xs text-[#94A3B8]">{cartCount} {t('productos')}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setCartOpen(false)}
                  aria-label={t('Cerrar carrito')}
                  className="rounded-lg p-2 text-[#AAB8CC] hover:bg-white/5 hover:text-white"
                >
                  <X className="h-5 w-5" />
                </button>
              </header>

              {cartError && (
                <p role="alert" className="mx-5 mt-4 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
                  {cartError}
                </p>
              )}

              {cartLines.length === 0 ? (
                <div className="flex flex-1 flex-col items-center justify-center px-8 text-center">
                  <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-orange-400/10 text-orange-300">
                    <ShoppingCart className="h-8 w-8" />
                  </span>
                  <h3 className="mt-4 font-semibold text-[#F8FAFC]">{t('Tu carrito está vacío')}</h3>
                  <p className="mt-1 text-sm text-[#94A3B8]">{t('Agrega productos del catálogo para preparar tu pedido.')}</p>
                  <button
                    type="button"
                    onClick={() => setCartOpen(false)}
                    className="mt-5 rounded-xl border border-orange-300/30 px-4 py-2 text-xs font-semibold text-orange-200 hover:bg-orange-400/10"
                  >
                    {t('Seguir explorando')}
                  </button>
                </div>
              ) : (
                <>
                  <div className="flex-1 space-y-3 overflow-y-auto p-5">
                    {cartLines.map((line) => (
                      <article key={line.product.id} className="rounded-xl border border-white/5 bg-[#0b1222]/70 p-3">
                        <div className="flex gap-3">
                          <div className="h-20 w-20 shrink-0 overflow-hidden rounded-lg bg-[#101B35]">
                            <ProductArtwork
                              sku={line.product.sku}
                              name={line.product.name}
                              category={line.product.category}
                              imageUrl={line.product.imageUrl}
                              compact
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <h3 className="line-clamp-2 text-sm font-semibold text-[#F8FAFC]">{line.product.name}</h3>
                            <p className="mt-0.5 text-[11px] text-[#94A3B8]">{line.product.sku}</p>
                            <ProductPrice product={line.product} />
                          </div>
                          <button
                            type="button"
                            onClick={() => changeCartQuantity(line.product, 0)}
                            aria-label={`${t('Quitar')} ${line.product.name}`}
                            className="self-start rounded-md p-1.5 text-[#94A3B8] hover:bg-rose-500/10 hover:text-rose-300"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                        <div className="mt-3 flex items-center justify-between">
                          <QuantityStepper
                            value={line.quantity}
                            maximum={10000}
                            label={`${t('Cantidad de')} ${line.product.name}`}
                            onChange={(quantity) => changeCartQuantity(line.product, quantity)}
                          />
                          <span className="font-mono-tabular text-sm font-semibold text-[#F8FAFC]">
                            {formatCOP(getDiscountedPrice(line.product) * line.quantity)}
                          </span>
                        </div>
                      </article>
                    ))}
                  </div>

                  <footer className="border-t border-white/10 p-5">
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-[#CBD5E1]">{t('Total estimado')}</span>
                      <span className="font-mono-tabular text-xl font-bold text-white">{formatCOP(cartTotal)}</span>
                    </div>
                    <p className="mt-1 text-[11px] text-[#94A3B8]">
                      {t('El pedido guarda el precio y descuento vigentes al momento de crearlo.')}
                    </p>
                    <button
                      type="button"
                      disabled={submitting || cartLines.length === 0}
                      onClick={() => {
                        setCartError('');
                        setCartOpen(false);
                        setCheckoutOpen(true);
                      }}
                      className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-orange-500 px-4 py-3 text-sm font-bold text-white transition hover:bg-orange-400 disabled:cursor-wait disabled:opacity-60"
                    >
                      {t('Continuar con el pedido')}
                      <Check className="h-4 w-4" />
                    </button>
                  </footer>
                </>
              )}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {checkoutOpen && (
          <div className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/75 p-3 backdrop-blur-sm sm:p-6">
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="customer-checkout-title"
              initial={{ opacity: 0, y: 18, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.98 }}
              className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-white/10 bg-[#101B35] shadow-2xl"
            >
              <header className="flex items-start justify-between border-b border-white/10 px-5 py-4 sm:px-7">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-orange-300">{t('Revisión del pedido')}</p>
                  <h2 id="customer-checkout-title" className="mt-1 text-xl font-bold text-[#F8FAFC]">{t('Confirma tu pedido')}</h2>
                  <p className="mt-1 text-sm text-[#AAB8CC]">{t('Revisa los productos y dinos dónde debemos entregarlos.')}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setCheckoutOpen(false)}
                  aria-label={t('Cerrar')}
                  className="rounded-xl p-2 text-[#AAB8CC] transition hover:bg-white/5 hover:text-white"
                >
                  <X className="h-5 w-5" />
                </button>
              </header>

              <div className="grid min-h-0 flex-1 overflow-y-auto lg:grid-cols-[minmax(0,1.35fr)_minmax(16rem,0.8fr)]">
                <section className="space-y-4 p-5 sm:p-7" aria-label={t('Productos del pedido')}>
                  <h3 className="text-sm font-semibold text-[#F8FAFC]">{t('Productos solicitados')} <span className="text-[#94A3B8]">({cartCount})</span></h3>
                  <div className="space-y-3">
                    {cartLines.map((line) => {
                      const lineTotal = getDiscountedPrice(line.product) * line.quantity;
                      return (
                        <article key={line.product.id} className="flex gap-3 rounded-2xl border border-white/10 bg-[#0b1222]/75 p-3">
                          <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-[#101B35] sm:h-20 sm:w-20">
                            <ProductArtwork
                              sku={line.product.sku}
                              name={line.product.name}
                              category={line.product.category}
                              imageUrl={line.product.imageUrl}
                              compact
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <h4 className="line-clamp-2 text-sm font-semibold text-[#F8FAFC]">{line.product.name}</h4>
                            <p className="mt-0.5 text-[11px] text-[#94A3B8]">{line.product.sku} · {formatCOP(getDiscountedPrice(line.product))} {t('cada uno')}</p>
                            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                              <QuantityStepper
                                value={line.quantity}
                                maximum={10000}
                                label={`${t('Cantidad de')} ${line.product.name}`}
                                onChange={(quantity) => changeCartQuantity(line.product, quantity)}
                              />
                              <span className="font-mono-tabular text-sm font-bold text-[#F8FAFC]">{formatCOP(lineTotal)}</span>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>

                  <label className="block">
                    <span className="mb-1.5 inline-flex items-center gap-2 text-xs font-semibold text-[#CBD5E1]">
                      <MapPin className="h-4 w-4 text-orange-300" /> {t('Dirección de entrega')} *
                    </span>
                    {savedAddresses.length > 0 && <select value={selectedAddressId} onChange={(event) => {
                      const selected = savedAddresses.find((address) => address.id === event.target.value);
                      setSelectedAddressId(event.target.value);
                      if (selected) setDeliveryAddress(`${selected.address}, ${selected.city}${selected.instructions ? `\n${t('Indicaciones')}: ${selected.instructions}` : ''}`);
                    }} className="mb-2 w-full rounded-xl border border-white/10 bg-[#080D1B] px-3 py-2.5 text-sm text-[#F8FAFC]">
                      <option value="">{t('Escribir una dirección diferente')}</option>
                      {savedAddresses.map((address) => <option key={address.id} value={address.id}>{address.label} · {address.address}, {address.city}</option>)}
                    </select>}
                    <textarea
                      required
                      minLength={8}
                      maxLength={500}
                      value={deliveryAddress}
                      onChange={(event) => {
                        setDeliveryAddress(event.target.value);
                        setSelectedAddressId('');
                      }}
                      placeholder={t('Calle, número, barrio, ciudad y detalles de referencia')}
                      rows={3}
                      className="w-full resize-y rounded-xl border border-white/10 bg-[#080D1B] px-3.5 py-3 text-sm text-[#F8FAFC] placeholder:text-[#94A3B8] outline-none transition focus:border-orange-400 focus:ring-2 focus:ring-orange-400/20"
                    />
                    <span className="mt-1 block text-[11px] text-[#94A3B8]">{t('La dirección se guarda con este pedido y solo se usa para la entrega.')}</span>
                  </label>
                  {cartError && (
                    <p role="alert" className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">{cartError}</p>
                  )}
                </section>

                <aside className="border-t border-white/10 bg-[#0b1222]/65 p-5 sm:p-7 lg:border-l lg:border-t-0">
                  <div className="rounded-2xl border border-orange-300/20 bg-gradient-to-br from-orange-500/15 via-[#101B35] to-[#0b1222] p-5">
                    <div className="flex items-center gap-2 text-orange-200">
                      <Calculator className="h-4 w-4" />
                      <h3 className="text-sm font-semibold">{t('Resumen de precios')}</h3>
                    </div>
                    <div className="mt-5 space-y-4">
                      {cartLines.map((line) => {
                        const lineTotal = getDiscountedPrice(line.product) * line.quantity;
                        const percentage = cartTotal > 0 ? Math.max(4, (lineTotal / cartTotal) * 100) : 0;
                        return (
                          <div key={line.product.id}>
                            <div className="flex justify-between gap-3 text-xs">
                              <span className="truncate text-[#CBD5E1]">{line.product.name} × {line.quantity}</span>
                              <span className="shrink-0 font-mono-tabular text-[#F8FAFC]">{formatCOP(lineTotal)}</span>
                            </div>
                            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
                              <div className="h-full rounded-full bg-gradient-to-r from-orange-400 to-amber-200" style={{ width: `${percentage}%` }} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    <div className="mt-5 border-t border-white/10 pt-4">
                      <p className="text-xs text-[#AAB8CC]">{t('Total estimado del pedido')}</p>
                      <p aria-live="polite" className="mt-1 font-mono-tabular text-2xl font-bold tracking-tight text-white">{formatCOP(cartTotal)}</p>
                      <p className="mt-1 text-[11px] text-[#94A3B8]">{t('El total final se confirma al procesar el pedido.')}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setCheckoutOpen(false);
                      setCartOpen(true);
                    }}
                    className="mt-4 w-full rounded-xl border border-white/15 px-4 py-2.5 text-sm font-semibold text-[#CBD5E1] transition hover:bg-white/5"
                  >
                    {t('Volver al carrito')}
                  </button>
                  <button
                    type="button"
                    disabled={submitting || cartLines.length === 0}
                    onClick={handleCheckout}
                    className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-orange-500 px-4 py-3 text-sm font-bold text-white shadow-lg shadow-orange-950/20 transition hover:bg-orange-400 disabled:cursor-wait disabled:opacity-60"
                  >
                    {submitting ? t('Creando pedido...') : t('Enviar pedido')}
                    {!submitting && <Check className="h-4 w-4" />}
                  </button>
                </aside>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
