import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Clock3, RefreshCw, ShoppingBag } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { extractApiError, ordersService, productsService } from '../services/api';
import type { Order, Product } from '../types/stocknova';
import { formatCOP } from '../utils/inventoryMath';
import { writeCustomerCart } from '../utils/customerStorage';
import { ProductArtwork } from './ProductArtwork';

const STATUS_STYLES: Record<Order['status'], string> = {
  PENDIENTE: 'border-amber-400/30 bg-amber-400/10 text-amber-700 dark:text-amber-200',
  CONFIRMADO: 'border-emerald-400/30 bg-emerald-400/10 text-emerald-700 dark:text-emerald-200',
  RECHAZADO: 'border-rose-400/30 bg-rose-400/10 text-rose-700 dark:text-rose-200',
  CANCELADO: 'border-slate-400/30 bg-slate-400/10 text-slate-600 dark:text-slate-300',
};

export function CustomerOrderHistory() {
  const { user } = useAuth();
  const { locale, t } = useLanguage();
  const navigate = useNavigate();
  const [orders, setOrders] = useState<Order[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [catalogError, setCatalogError] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [expandedOrderIds, setExpandedOrderIds] = useState<Set<string>>(new Set());
  const [repeatingOrderId, setRepeatingOrderId] = useState<string | null>(null);
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);
  const requestVersion = useRef(0);

  const loadOrders = useCallback(async () => {
    const currentRequest = ++requestVersion.current;
    if (!user) {
      setOrders([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const currentOrders = await ordersService.list('CLIENTE');
      if (currentRequest === requestVersion.current) setOrders(currentOrders);
    } catch (loadError) {
      if (currentRequest === requestVersion.current) {
        setError(extractApiError(loadError, t('No se pudieron cargar los pedidos.')));
      }
    } finally {
      if (currentRequest === requestVersion.current) setLoading(false);
    }
  }, [user, t]);

  useEffect(() => {
    void loadOrders();
    return () => {
      requestVersion.current += 1;
    };
  }, [loadOrders]);

  useEffect(() => {
    let active = true;
    productsService.list()
      .then((catalogProducts) => {
        if (active) setProducts(catalogProducts);
      })
      .catch((catalogLoadError: unknown) => {
        if (active) {
          setCatalogError(extractApiError(catalogLoadError, t('No se pudo cargar el catálogo de productos.')));
        }
      });
    return () => {
      active = false;
    };
  }, [t]);

  const repeatOrder = async (order: Order) => {
    setActionError('');
    setRepeatingOrderId(order.id);
    try {
      const currentProducts = await productsService.list();
      const unavailableItem = order.items.find((item) => {
        const product = currentProducts.find((entry) => entry.id === item.productId);
        return !product || !product.available || product.availabilityLevel === 'AGOTADO';
      });
      if (unavailableItem) {
        setActionError(t('Uno o más productos del pedido anterior ya no están disponibles.'));
        return;
      }
      if (!user) return;
      writeCustomerCart(user.id, order.items.map(({ productId, quantity }) => ({ productId, quantity })));
      navigate('/app/catalogo?carrito=abrir');
    } catch (repeatError) {
      setActionError(extractApiError(repeatError, t('No se pudo repetir el pedido.')));
    } finally {
      setRepeatingOrderId(null);
    }
  };

  const cancelOrder = async (order: Order) => {
    setActionError('');
    setUpdatingOrderId(order.id);
    try {
      const updated = await ordersService.updateStatus(order.id, 'CANCELADO', 'CLIENTE');
      setOrders((current) => current.map((item) => item.id === order.id ? updated : item));
    } catch (cancelError) {
      setActionError(extractApiError(cancelError, t('No se pudo actualizar el estado del pedido.')));
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const toggleOrder = (orderId: string) => {
    setExpandedOrderIds((current) => {
      const next = new Set(current);
      if (next.has(orderId)) next.delete(orderId);
      else next.add(orderId);
      return next;
    });
  };

  return (
    <section
      aria-labelledby="customer-order-history-title"
      className="rounded-2xl border border-[var(--app-border)] bg-[var(--app-surface)] p-4 sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-[var(--module-accent)]">
            <Clock3 className="h-4 w-4" aria-hidden="true" />
            {t('Seguimiento del pedido')}
          </p>
          <h2 id="customer-order-history-title" className="mt-1 text-xl font-bold text-[var(--app-text)]">
            {t('Historial de compras')}
          </h2>
          <p className="mt-1 text-sm text-[var(--app-muted)]">
            {t('Resumen de pedidos')}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!loading && orders.length > 0 && (
            <span className="rounded-full border border-[var(--app-border)] px-3 py-1 text-xs font-semibold text-[var(--app-muted)]">
              {orders.length} {t('Pedidos')}
            </span>
          )}
          <Link to="/app/catalogo" className="inline-flex items-center gap-2 rounded-xl bg-[#176BFF] px-3 py-2 text-xs font-semibold text-white transition hover:bg-blue-500">
            <ShoppingBag className="h-4 w-4" aria-hidden="true" />
            {t('Explorar catálogo')}
          </Link>
        </div>
      </div>

      {catalogError && (
        <p role="alert" className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-700 dark:text-amber-200">
          {catalogError}
        </p>
      )}

      {actionError && (
        <p role="alert" className="mt-4 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-700 dark:text-rose-200">
          {actionError}
        </p>
      )}

      {error ? (
        <div role="alert" className="mt-4 rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-700 dark:text-rose-200">
          <p>{error}</p>
          <button type="button" onClick={() => void loadOrders()} className="mt-2 inline-flex items-center gap-1.5 font-semibold underline">
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />{t('Reintentar')}
          </button>
        </div>
      ) : loading ? (
        <div className="mt-5 space-y-3" aria-label={t('Cargando...')}>
          {[1, 2].map((item) => <div key={item} className="h-20 animate-pulse rounded-xl bg-[var(--app-surface-raised)]" />)}
        </div>
      ) : orders.length === 0 ? (
        <div className="mt-5 rounded-xl border border-dashed border-[var(--app-border)] bg-[var(--app-canvas)] px-5 py-8 text-center">
          <ShoppingBag className="mx-auto h-8 w-8 text-[var(--module-accent)]" aria-hidden="true" />
          <p className="mt-3 text-sm font-semibold text-[var(--app-text)]">{t('No hay pedidos en esta categoría.')}</p>
        </div>
      ) : (
        <div className="mt-5 space-y-3">
          {orders.map((order) => {
            const expanded = expandedOrderIds.has(order.id);
            const firstItem = order.items[0];
            const firstProduct = firstItem
              ? products.find((product) => product.id === firstItem.productId)
              : undefined;
            return (
              <article key={order.id} className="overflow-hidden rounded-xl border border-[var(--app-border)] bg-[var(--app-canvas)]">
                <button
                  type="button"
                  aria-expanded={expanded}
                  onClick={() => toggleOrder(order.id)}
                  className="flex w-full flex-wrap items-center gap-3 p-4 text-left transition hover:bg-[var(--app-surface-raised)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--module-accent)]"
                >
                  {firstItem && (
                    <span className="h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)]">
                      <ProductArtwork
                        sku={firstProduct?.sku ?? ''}
                        name={firstItem.productName}
                        category={firstProduct?.category}
                        imageUrl={firstProduct?.imageUrl}
                        compact
                      />
                    </span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block font-mono-tabular text-sm font-bold text-[var(--app-text)]">{order.code}</span>
                    <span className="mt-1 block text-xs text-[var(--app-muted)]">
                      {new Date(order.createdAt).toLocaleString(locale)} · {order.items.length} {t('productos')}
                    </span>
                  </span>
                  <span className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${STATUS_STYLES[order.status]}`}>
                    {t(order.status === 'PENDIENTE' ? 'Pendiente' : order.status === 'CONFIRMADO' ? 'Confirmado' : order.status === 'RECHAZADO' ? 'Rechazado' : 'Cancelado')}
                  </span>
                  <span className="font-mono-tabular text-sm font-bold text-[var(--app-text)]">{formatCOP(order.total)}</span>
                  {expanded ? <ChevronUp className="h-4 w-4 text-[var(--app-muted)]" aria-hidden="true" /> : <ChevronDown className="h-4 w-4 text-[var(--app-muted)]" aria-hidden="true" />}
                </button>

                {expanded && (
                  <div className="border-t border-[var(--app-border)] p-4">
                    <ul className="divide-y divide-[var(--app-border)]">
                      {order.items.map((item, index) => {
                        const product = products.find((entry) => entry.id === item.productId);
                        return (
                          <li key={`${order.id}-${item.productId}-${index}`} className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-0 last:pb-0">
                            <span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)]">
                              <ProductArtwork
                                sku={product?.sku ?? ''}
                                name={item.productName}
                                category={product?.category}
                                imageUrl={product?.imageUrl}
                                compact
                              />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-semibold text-[var(--app-text)]">{item.productName}</span>
                              <span className="mt-0.5 block text-xs text-[var(--app-muted)]">
                                {item.quantity} × {formatCOP(item.unitPrice)}
                              </span>
                            </span>
                            <span className="font-mono-tabular text-sm font-semibold text-[var(--app-text)]">
                              {formatCOP(item.quantity * item.unitPrice)}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                    {order.deliveryAddress && (
                      <p className="mt-4 border-t border-[var(--app-border)] pt-3 text-xs text-[var(--app-muted)]">
                        <span className="font-semibold text-[var(--app-text)]">{t('Dirección de entrega')}: </span>
                        {order.deliveryAddress}
                      </p>
                    )}
                    <div className="mt-4 flex flex-wrap justify-end gap-2 border-t border-[var(--app-border)] pt-3">
                      {order.status === 'PENDIENTE' && (
                        <button
                          type="button"
                          disabled={updatingOrderId !== null}
                          onClick={() => void cancelOrder(order)}
                          className="rounded-lg border border-rose-500/30 px-3 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-500/10 disabled:opacity-60 dark:text-rose-200"
                        >
                          {updatingOrderId === order.id ? t('Guardando...') : t('Cancelar')}
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={repeatingOrderId !== null}
                        onClick={() => void repeatOrder(order)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--app-border)] px-3 py-2 text-xs font-semibold text-[var(--app-text)] transition hover:border-[var(--module-accent)] disabled:opacity-60"
                      >
                        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                        {repeatingOrderId === order.id ? t('Cargando...') : t('Repetir pedido')}
                      </button>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
