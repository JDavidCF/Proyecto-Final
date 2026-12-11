import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Link } from 'react-router-dom';
import { Calculator, ClipboardList, Eye, MapPin, Plus, Search, ShoppingBag, Trash2, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { extractApiError, ordersService, productsService } from '../services/api';
import { calculateSaleItemsTotal, formatCOP, getDiscountedPrice } from '../utils/inventoryMath';
import { canPerformAction, getAllowedOrderTransitions } from '../utils/permissions';
import type { Order, OrderStatus, Product } from '../types/stocknova';
import { ProductArtwork } from '../components/ProductArtwork';
import { AnimatedSelect } from '../components/planes/AnimatedSelect';
import { useLanguage } from '../context/LanguageContext';
import { ModulePageHeader } from '../components/ModulePageHeader';

const STATUS_META: Record<OrderStatus, { label: string; colorClass: string }> = {
  PENDIENTE: { label: 'Pendiente', colorClass: 'text-amber-400' },
  CONFIRMADO: { label: 'Confirmado', colorClass: 'text-[#00D9FF]' },
  RECHAZADO: { label: 'Rechazado', colorClass: 'text-rose-400' },
  CANCELADO: { label: 'Cancelado', colorClass: 'text-rose-400' },
};

export default function PedidosPage() {
  const { user } = useAuth();
  const { locale, t } = useLanguage();
  const canCreate = canPerformAction(user?.role, 'orders:create');

  const [orders, setOrders] = useState<Order[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [orderSearch, setOrderSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'TODOS' | OrderStatus>('TODOS');

  const [detailOrder, setDetailOrder] = useState<Order | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [draftLines, setDraftLines] = useState<Array<{ productId: string; quantity: string }>>([]);
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      if (!user) return;
      const [o, p] = await Promise.all([ordersService.list(user.role), productsService.list()]);
      setOrders(o);
      setProducts(p);
    } catch (err) {
      setError(extractApiError(err, t('No se pudieron cargar los pedidos.')));
    } finally {
      setLoading(false);
    }
  }, [user, t]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const isCustomer = user?.role === 'CLIENTE';
  const canSelectProduct = (product: Product) => product.available
    && product.availabilityLevel !== 'AGOTADO'
    && (isCustomer || product.stock > 0);

  const filtered = useMemo(() => {
    const query = orderSearch.trim().toLocaleLowerCase();
    return orders.filter((order) => {
      const matchesStatus = statusFilter === 'TODOS' || order.status === statusFilter;
      const matchesSearch = !query
        || `${order.code} ${order.items.map((item) => item.productName).join(' ')}`
          .toLocaleLowerCase()
          .includes(query);
      return matchesStatus && matchesSearch;
    });
  }, [orders, orderSearch, statusFilter]);

  const activeOrdersCount = orders.filter((order) => order.status === 'PENDIENTE' || order.status === 'CONFIRMADO').length;
  const completedOrdersCount = orders.filter((order) => order.status === 'RECHAZADO' || order.status === 'CANCELADO').length;

  const openCreateModal = () => {
    const firstAvail = products.find(canSelectProduct);
    setDraftLines(firstAvail ? [{ productId: firstAvail.id, quantity: '1' }] : []);
    setDeliveryAddress('');
    setFormError('');
    setSuccessMessage('');
    setModalOpen(true);
  };

  const openRepeatOrder = (order: Order) => {
    const unavailableItem = order.items.find((item) => {
      const product = products.find((entry) => entry.id === item.productId);
      return !product || !canSelectProduct(product);
    });
    if (unavailableItem) {
      setError(t('Uno o más productos del pedido anterior ya no están disponibles.'));
      return;
    }
    setDraftLines(order.items.map((item) => ({ productId: item.productId, quantity: String(item.quantity) })));
    setDeliveryAddress(order.deliveryAddress ?? '');
    setFormError('');
    setSuccessMessage('');
    setModalOpen(true);
  };

  const handleStatusChange = async (orderId: string, nextStatus: OrderStatus) => {
    setUpdatingId(orderId);
    setError('');
    try {
      if (!user) return;
      const updated = await ordersService.updateStatus(orderId, nextStatus, user.role);
      setOrders((prev) => prev.map((o) => (o.id === orderId ? updated : o)));
      if (detailOrder?.id === orderId) setDetailOrder(updated);
    } catch (err) {
      setError(extractApiError(err, t('No se pudo actualizar el estado del pedido.')));
    } finally {
      setUpdatingId(null);
    }
  };

  const calculationLines = useMemo(
    () => draftLines.map((line) => {
      const product = products.find((item) => item.id === line.productId);
      const unitPrice = product ? getDiscountedPrice(product) : 0;
      return {
        productId: line.productId,
        productName: product?.name ?? 'Producto no disponible',
        quantity: Number(line.quantity) || 0,
        unitPrice,
        subtotal: (Number(line.quantity) || 0) * unitPrice,
      };
    }),
    [draftLines, products]
  );
  const draftTotal = calculateSaleItemsTotal(calculationLines);

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (draftLines.length === 0) {
      setFormError(t('Agrega al menos un producto al pedido.'));
      return;
    }
    if (deliveryAddress.trim().length < 8) {
      setFormError(t('Ingresa una dirección de entrega completa (mínimo 8 caracteres).'));
      return;
    }
    if (draftLines.some((line) => {
      const product = products.find((item) => item.id === line.productId);
      const quantity = Number(line.quantity);
      return !product
        || !canSelectProduct(product)
        || !/^\d+$/.test(line.quantity)
        || !Number.isInteger(quantity)
        || quantity < 1
        || quantity > 10000
        || (!isCustomer && quantity > product.stock);
    })) {
      setFormError(isCustomer
        ? t('Verifica que los productos estén disponibles y las cantidades sean válidas.')
        : t('Verifica que los productos estén disponibles y las cantidades no superen el stock actual.'));
      return;
    }

    setSubmitting(true);
    try {
      const currentProducts = await productsService.list();
      const unavailableLine = draftLines.find((line) => {
        const latest = currentProducts.find((product) => product.id === line.productId);
        return !latest || !canSelectProduct(latest);
      });
      if (unavailableLine) {
        setProducts(currentProducts);
        setFormError(t('La disponibilidad de un producto cambió. Revisa el pedido y vuelve a intentar.'));
        return;
      }

      const changedPriceLine = draftLines.find((line) => {
        const current = products.find((product) => product.id === line.productId);
        const latest = currentProducts.find((product) => product.id === line.productId);
        return current && latest && getDiscountedPrice(current) !== getDiscountedPrice(latest);
      });
      if (changedPriceLine) {
        setProducts(currentProducts);
        setFormError(t('El precio de un producto cambió. Revisa el total actualizado antes de continuar.'));
        return;
      }

      const created = await ordersService.create({
        items: draftLines.map((line) => ({
          productId: line.productId,
          quantity: Number(line.quantity),
        })),
        deliveryAddress: deliveryAddress.trim(),
      });
      setOrders((prev) => [created, ...prev]);
      setModalOpen(false);
      setSuccessMessage(`${t('Pedido creado correctamente')}: ${created.code}.`);
    } catch (err) {
      setFormError(extractApiError(err, t('No se pudo crear el pedido.')));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <ModulePageHeader
        icon={<ClipboardList />}
        section={t('Logística y despacho')}
        title={t('Gestión de pedidos')}
        description={user?.role === 'CLIENTE'
          ? t('Crea solicitudes nuevas y realiza seguimiento al estado de despacho')
          : t('Control de cola operativa, confirmación y despacho de solicitudes')}
        actions={canCreate && (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#176BFF] hover:bg-[#2A7BFF] text-xs font-semibold text-[#EAF4FF] transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" /> {t('Crear pedido')}
          </button>
        )}
      />

      {isCustomer && (
        <section aria-label={t('Resumen de pedidos')} className="grid gap-3 sm:grid-cols-3">
          {[
            { label: t('Total de pedidos'), value: orders.length, icon: <ClipboardList className="h-5 w-5" /> },
            { label: t('Pedidos activos'), value: activeOrdersCount, icon: <ShoppingBag className="h-5 w-5" /> },
            { label: t('Pedidos cerrados'), value: completedOrdersCount, icon: <Eye className="h-5 w-5" /> },
          ].map((item) => (
            <article key={item.label} className="flex items-center gap-3 rounded-2xl border border-[var(--app-border)] bg-[var(--app-surface)] p-4">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-[var(--module-soft)] text-[var(--module-accent)]">{item.icon}</span>
              <span>
                <span className="block text-xs text-[var(--app-muted)]">{item.label}</span>
                <span className="mt-1 block font-mono-tabular text-xl font-bold text-[var(--app-text)]">{item.value}</span>
              </span>
            </article>
          ))}
        </section>
      )}

      {isCustomer && (
        <label className="relative block max-w-xl">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--app-muted)]" />
          <input
            type="search"
            value={orderSearch}
            onChange={(event) => setOrderSearch(event.target.value)}
            placeholder={t('Buscar')}
            aria-label={t('Buscar')}
            className="h-11 w-full rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] pl-10 pr-4 text-sm text-[var(--app-text)] outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          />
        </label>
      )}

      {/* Status Filter Tabs */}
      <div className="flex items-center gap-1 p-1 rounded-xl bg-[#101B35] border border-[rgba(170,184,204,0.14)] overflow-x-auto">
        {(['TODOS', 'PENDIENTE', 'CONFIRMADO', 'RECHAZADO', 'CANCELADO'] as const).map(
          (st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                statusFilter === st
                  ? 'bg-[#176BFF] text-[#EAF4FF]'
                  : 'text-[#AAB8CC] hover:text-[#EAF4FF]'
              }`}
            >
              {st === 'TODOS' ? t('Todos') : t(STATUS_META[st].label)}
            </button>
          )
        )}
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200">
          {error}
          <button type="button" onClick={() => void loadData()} className="ml-3 font-semibold underline underline-offset-4">{t('Reintentar')}</button>
        </div>
      )}
      {successMessage && <p role="status" className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-200">{successMessage}</p>}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-44 rounded-2xl bg-[#101B35] animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 && error ? null : filtered.length === 0 ? (
        <div className="rounded-2xl border border-[rgba(170,184,204,0.14)] bg-[#101B35]/60 p-12 text-center">
          <ClipboardList className="mx-auto h-9 w-9 text-[var(--module-accent)]" />
          <p className="mt-3 text-base font-medium text-[#EAF4FF]">{t(orderSearch ? 'No encontramos pedidos que coincidan.' : 'No hay pedidos en esta categoría.')}</p>
          {isCustomer && orders.length === 0 && <Link to="/app/catalogo" className="mt-4 inline-flex rounded-xl bg-[#176BFF] px-4 py-2.5 text-sm font-semibold text-white">{t('Explorar catálogo')}</Link>}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((order) => {
            const transitions = user ? getAllowedOrderTransitions(user.role, order.status) : [];
            const meta = STATUS_META[order.status];
            return (
              <div
                key={order.id}
                className="rounded-2xl border border-[rgba(170,184,204,0.14)] bg-[#101B35]/85 p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-tabular text-xs font-semibold text-[#00D9FF]">
                      {order.code}
                    </span>
                    <span className={`text-xs font-semibold ${meta.colorClass}`}>
                      {t(meta.label)}
                    </span>
                  </div>

                  <h3 className="mt-2 font-display text-base font-bold text-[#EAF4FF]">
                    {user?.role === 'CLIENTE'
                      ? `${t('Tu pedido')} · ${order.code}`
                      : `${t('Pedido de cliente')} #${order.clientId}`}
                  </h3>

                  <div className="mt-3 pt-3 border-t border-[rgba(170,184,204,0.1)] flex items-center justify-between text-xs">
                    <span className="text-[#AAB8CC]">
                      {order.items.length} {t('referencia(s)')} ·{' '}
                      {new Date(order.createdAt).toLocaleDateString(locale)}
                    </span>
                    <span className="font-mono-tabular text-sm font-bold text-[#EAF4FF]">
                      {formatCOP(order.total)}
                    </span>
                  </div>
                  {order.deliveryAddress && (
                    <p className="mt-2 inline-flex items-start gap-1.5 text-xs text-[#AAB8CC]">
                      <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span className="line-clamp-2">{order.deliveryAddress}</span>
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[rgba(170,184,204,0.1)]">
                  <button
                    type="button"
                    onClick={() => setDetailOrder(order)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#AAB8CC] hover:text-[#EAF4FF]"
                  >
                    <Eye className="w-3.5 h-3.5" /> {t('Ver detalles')}
                  </button>

                  <div className="flex flex-wrap items-center gap-2">
                    {isCustomer && (
                      <button
                        type="button"
                        onClick={() => openRepeatOrder(order)}
                        className="rounded-lg border border-[var(--app-border)] px-3 py-1.5 text-xs font-semibold text-[var(--app-text)] hover:border-blue-400"
                      >
                        {t('Repetir pedido')}
                      </button>
                    )}
                    {transitions.map((next) => (
                      <button
                        key={next}
                        type="button"
                        disabled={updatingId === order.id}
                        onClick={() => handleStatusChange(order.id, next)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                          next === 'CANCELADO' || next === 'RECHAZADO'
                            ? 'border border-rose-500/40 text-rose-300 hover:bg-rose-500/15'
                            : 'bg-[#176BFF] hover:bg-[#2A7BFF] text-[#EAF4FF]'
                        }`}
                      >
                        {next === 'CANCELADO'
                          ? t('Cancelar')
                          : next === 'RECHAZADO'
                          ? t('Rechazar')
                          : `Marcar ${STATUS_META[next].label}`}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Detail Modal */}
      <AnimatePresence>
        {detailOrder && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label={`Detalles del pedido ${detailOrder.code}`}
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="w-full max-w-lg rounded-2xl border border-[rgba(170,184,204,0.2)] bg-[#101B35] p-6 shadow-2xl"
            >
              <div className="flex items-start justify-between">
                <div>
                  <span className="text-xs font-mono-tabular text-[#00D9FF]">{detailOrder.code}</span>
                  <h2 className="mt-1 font-display text-lg font-bold text-[#EAF4FF]">
                    {user?.role === 'CLIENTE'
                      ? `${t('Tu pedido')} · ${detailOrder.code}`
                      : `${t('Pedido de cliente')} #${detailOrder.clientId}`}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setDetailOrder(null)}
                  aria-label={t('Cerrar detalles')}
                  className="p-1.5 rounded-lg text-[#AAB8CC] hover:text-[#EAF4FF]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="mt-4 rounded-xl border border-[rgba(170,184,204,0.12)] bg-[#080D1B] divide-y divide-[rgba(170,184,204,0.08)]">
                {detailOrder.items.map((item, idx) => (
                  <div key={idx} className="p-3.5 flex items-center justify-between gap-3 text-xs">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-white/10 bg-[#101B35]">
                        {(() => {
                          const product = products.find((entry) => entry.id === item.productId);
                          return (
                            <ProductArtwork
                              sku={product?.sku ?? ''}
                              name={item.productName}
                              category={product?.category}
                              imageUrl={product?.imageUrl}
                              compact
                            />
                          );
                        })()}
                      </div>
                      <div className="min-w-0">
                        <div className="truncate font-medium text-[#EAF4FF]">{item.productName}</div>
                        <div className="font-mono-tabular text-[#AAB8CC]">
                          {item.quantity} × {formatCOP(item.unitPrice)}
                        </div>
                      </div>
                    </div>
                    <span className="shrink-0 font-mono-tabular font-semibold text-[#EAF4FF]">
                      {formatCOP(item.quantity * item.unitPrice)}
                    </span>
                  </div>
                ))}
              </div>
              <div className="mt-3 flex items-start gap-2 rounded-xl border border-[rgba(170,184,204,0.12)] bg-[#080D1B] p-3 text-xs">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#00D9FF]" />
                <div>
                  <div className="font-semibold text-[#EAF4FF]">{t('Dirección de entrega')}</div>
                  <p className="mt-0.5 text-[#AAB8CC]">{detailOrder.deliveryAddress || t('Dirección no registrada en este pedido.')}</p>
                </div>
              </div>

              {detailOrder.events.length > 0 && (
                <section className="mt-4 border-t border-[rgba(170,184,204,0.12)] pt-4">
                  <h3 className="text-sm font-semibold text-[#EAF4FF]">{t('Seguimiento del pedido')}</h3>
                  <ol className="mt-3 space-y-3">
                    {[...detailOrder.events].sort((first, second) => first.createdAt.localeCompare(second.createdAt)).map((event) => {
                      const statusMeta = STATUS_META[event.status as OrderStatus];
                      return (
                        <li key={event.id} className="flex gap-3 text-xs">
                          <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#00D9FF]" />
                          <span>
                            <span className="block font-semibold text-[#EAF4FF]">{statusMeta ? t(statusMeta.label) : event.status}</span>
                            <span className="mt-0.5 block text-[#AAB8CC]">{new Date(event.createdAt).toLocaleString(locale)}</span>
                            {event.note && <span className="mt-1 block text-[#AAB8CC]">{event.note}</span>}
                          </span>
                        </li>
                      );
                    })}
                  </ol>
                </section>
              )}

              <div className="mt-4 pt-3 border-t border-[rgba(170,184,204,0.12)] flex items-center justify-between">
                <span className={`text-xs font-semibold ${STATUS_META[detailOrder.status].colorClass}`}>
                  {t('Estado')}: {t(STATUS_META[detailOrder.status].label)}
                </span>
                <span className="font-display text-lg font-bold font-mono-tabular text-[#00D9FF]">
                  {formatCOP(detailOrder.total)}
                </span>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Create Order Modal */}
      <AnimatePresence>
        {modalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label={t('Crear nuevo pedido')}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 14 }}
              className="w-full max-w-3xl max-h-[92vh] overflow-y-auto rounded-2xl border border-[rgba(170,184,204,0.2)] bg-[#101B35] p-5 shadow-2xl sm:p-7"
            >
              <div className="flex items-center justify-between pb-4 border-b border-[rgba(170,184,204,0.12)]">
                <h2 className="font-display text-lg font-bold text-[#EAF4FF]">
                  {t('Crear nuevo pedido')}
                </h2>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  aria-label={t('Cerrar modal')}
                  className="p-1.5 rounded-lg text-[#AAB8CC] hover:text-[#EAF4FF]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {formError && (
                <div role="alert" className="mt-4 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
                  {formError}
                </div>
              )}

              <form onSubmit={handleCreateOrder} className="mt-4 space-y-4">
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#EAF4FF]">{t('Productos solicitados')}</span>
                    <button
                      type="button"
                      disabled={!products.some((product) => canSelectProduct(product) && !draftLines.some((line) => line.productId === product.id))}
                      onClick={() => {
                        const first = products.find((product) => canSelectProduct(product) && !draftLines.some((line) => line.productId === product.id));
                        if (first) setDraftLines((prev) => [...prev, { productId: first.id, quantity: '1' }]);
                      }}
                      className="text-xs font-semibold text-[#00D9FF] hover:underline disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      + {t('Agregar producto')}
                    </button>
                  </div>

                  {draftLines.map((line, idx) => (
                    <div
                      key={line.productId}
                      className="grid grid-cols-[3.5rem_minmax(0,1fr)_auto_auto] items-center gap-2 rounded-xl border border-[rgba(170,184,204,0.12)] bg-[#080D1B]/70 p-3 sm:gap-3"
                    >
                      <div className="h-14 w-14 overflow-hidden rounded-lg border border-white/10 bg-[#101B35]">
                        {(() => {
                          const product = products.find((entry) => entry.id === line.productId);
                          return product ? (
                            <ProductArtwork
                              sku={product.sku}
                              name={product.name}
                              category={product.category}
                              imageUrl={product.imageUrl}
                              compact
                            />
                          ) : null;
                        })()}
                      </div>
                      <div className="min-w-0">
                        <AnimatedSelect
                          ariaLabel={`${t('Producto pedido')} ${idx + 1}`}
                          value={line.productId}
                          onChange={(val) =>
                            setDraftLines((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, productId: val } : item))
                            )
                          }
                          options={products
                            .filter((product) => canSelectProduct(product) && (
                              product.id === line.productId
                              || !draftLines.some((other, otherIndex) => otherIndex !== idx && other.productId === product.id)
                            ))
                            .map((product) => ({
                              value: product.id,
                              label: isCustomer ? product.name : `${product.name} (${product.stock} u.)`,
                              hint: formatCOP(getDiscountedPrice(product)),
                            }))}
                        />
                      </div>
                      <input
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        maxLength={6}
                        value={line.quantity}
                        onChange={(event) => {
                          const quantity = event.target.value;
                          if (/^\d*$/.test(quantity)) {
                            setDraftLines((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, quantity } : item))
                            );
                          }
                        }}
                        aria-label={`${t('Cantidad del producto')} ${idx + 1}`}
                        className="h-10 w-16 rounded-lg border border-[rgba(170,184,204,0.2)] bg-[#080D1B] text-center text-sm font-mono-tabular text-[#EAF4FF] outline-none focus:border-[#176BFF] focus:ring-2 focus:ring-[#176BFF]/20"
                      />
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() =>
                            setDraftLines((prev) => prev.filter((_, i) => i !== idx))
                          }
                          aria-label={`Quitar producto ${idx + 1}`}
                          className="h-10 w-10 rounded-lg border border-[rgba(170,184,204,0.16)] flex items-center justify-center text-[#AAB8CC] hover:text-rose-400"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <label className="block">
                  <span className="mb-1.5 inline-flex items-center gap-2 text-xs font-semibold text-[#AAB8CC]">
                    <MapPin className="h-4 w-4 text-[#00D9FF]" /> {t('Dirección de entrega')} *
                  </span>
                  <textarea
                    required
                    minLength={8}
                    maxLength={500}
                    value={deliveryAddress}
                    onChange={(event) => setDeliveryAddress(event.target.value)}
                    placeholder={t('Calle, número, barrio, ciudad y detalles de referencia')}
                    rows={2}
                    className="w-full resize-y rounded-xl border border-[rgba(170,184,204,0.2)] bg-[#080D1B] px-3.5 py-3 text-sm text-[#EAF4FF] placeholder:text-[#94A3B8] outline-none transition focus:border-[#176BFF] focus:ring-2 focus:ring-[#176BFF]/20"
                  />
                </label>

                <section
                  aria-label={t('Calculadora del pedido')}
                  aria-live="polite"
                  className="rounded-2xl border border-[#176BFF]/25 bg-gradient-to-br from-[#176BFF]/10 via-[#101B35] to-[#080D1B] p-4 sm:p-5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="inline-flex items-center gap-2 text-sm font-semibold text-[#EAF4FF]">
                        <Calculator className="h-4 w-4 text-[#00D9FF]" /> {t('Calculadora del pedido')}
                      </h3>
                      <p className="mt-1 text-[11px] text-[#AAB8CC]">
                        {t('Estimación según los precios actuales del catálogo')}
                      </p>
                    </div>
                    <span className="text-[11px] font-mono-tabular text-[#00D9FF]">COP</span>
                  </div>
                  <div className="mt-3 space-y-2">
                    {calculationLines.map((line, idx) => {
                      const share = draftTotal > 0 ? Math.max(4, (line.subtotal / draftTotal) * 100) : 0;
                      return (
                        <div key={`${line.productId}-${idx}`} className="space-y-1.5">
                          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 text-xs">
                            <span className="truncate font-medium text-[#EAF4FF]">{line.productName}</span>
                            <span className="text-right font-mono-tabular text-[#AAB8CC]">{formatCOP(line.subtotal)}</span>
                            <span className="text-[11px] text-[#AAB8CC]">{line.quantity} × {formatCOP(line.unitPrice)}</span>
                          </div>
                          <div className="h-1 overflow-hidden rounded-full bg-white/10">
                            <div className="h-full rounded-full bg-gradient-to-r from-[#176BFF] to-[#00D9FF]" style={{ width: `${share}%` }} />
                          </div>
                        </div>
                      );
                    })}
                    {calculationLines.length === 0 && (
                      <p className="text-xs text-[#AAB8CC]">
                        {t('Agrega productos para calcular el pedido.')}
                      </p>
                    )}
                  </div>
                  <div className="mt-4 flex items-center justify-between rounded-xl border border-white/10 bg-[#080D1B]/65 p-3">
                    <span className="text-xs font-semibold text-[#EAF4FF]">{t('Total estimado')}</span>
                    <span className="font-mono-tabular text-lg font-bold text-[#00D9FF]">
                      {formatCOP(draftTotal)}
                    </span>
                  </div>
                </section>

                <div className="pt-3 border-t border-[rgba(170,184,204,0.14)] flex items-center justify-between">
                  <div>
                    <p className="max-w-48 text-[11px] text-[#AAB8CC]">
                      {t('El total final lo confirma el servidor al guardar.')}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setModalOpen(false)}
                      className="px-4 py-2 rounded-xl border border-[rgba(170,184,204,0.2)] text-xs font-semibold text-[#AAB8CC]"
                    >
                      {t('Cancelar')}
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="px-5 py-2.5 rounded-xl bg-[#176BFF] hover:bg-[#2A7BFF] disabled:opacity-60 text-xs font-semibold text-[#EAF4FF]"
                    >
                      {submitting ? t('Enviando...') : t('Enviar pedido')}
                    </button>
                  </div>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
