import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Boxes,
  ClipboardList,
  FileText,
  Globe,
  Heart,
  History,
  LayoutDashboard,
  ShoppingBag,
  TrendingUp,
  Users,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useAuth } from '../context/AuthContext';
import {
  extractApiError,
  movementsService,
  ordersService,
  productsService,
  salesService,
} from '../services/api';
import { computeInventoryValuation, formatCOP, getDiscountedPrice, LOW_STOCK_THRESHOLD } from '../utils/inventoryMath';
import { canAccessModule, type AppModule } from '../utils/permissions';
import type { InventoryMovement, Order, Product, Sale } from '../types/stocknova';
import { AnimatedNumber } from '../components/planes/AnimatedNumber';
import { useLanguage } from '../context/LanguageContext';
import { ModulePageHeader } from '../components/ModulePageHeader';

/* ─────────────────────── KPI card accent configs ───────────────────── */

const kpiAccents = [
  {
    border: 'border-t-cyan-400/70',
    hoverShadow: 'hover:shadow-cyan-500/20',
    hoverBorder: 'hover:border-cyan-400/50',
    iconBg: 'bg-cyan-400/10',
    iconColor: 'text-[#00D9FF]',
  },
  {
    border: 'border-t-emerald-400/70',
    hoverShadow: 'hover:shadow-emerald-500/20',
    hoverBorder: 'hover:border-emerald-400/50',
    iconBg: 'bg-emerald-400/10',
    iconColor: 'text-emerald-400',
  },
  {
    border: 'border-t-amber-400/70',
    hoverShadow: 'hover:shadow-amber-500/20',
    hoverBorder: 'hover:border-amber-400/50',
    iconBg: 'bg-amber-400/10',
    iconColor: 'text-amber-400',
  },
  {
    border: 'border-t-blue-400/70',
    hoverShadow: 'hover:shadow-blue-500/20',
    hoverBorder: 'hover:border-blue-400/50',
    iconBg: 'bg-blue-400/10',
    iconColor: 'text-[#176BFF]',
  },
];

/* ───────────────────────── Main component ───────────────────────────── */

export default function DashboardOverviewPage() {
  const { user } = useAuth();
  const { locale, t } = useLanguage();
  const [products, setProducts] = useState<Product[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [movements, setMovements] = useState<InventoryMovement[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        if (!user) return;
        const [p, o] = await Promise.all([
          productsService.list(),
          ordersService.list(user.role),
        ]);
        if (!active) return;
        setProducts(p);
        setOrders(o);

        if (user?.role === 'ADMINISTRADOR' || user?.role === 'EMPLEADO') {
          const [s, m] = await Promise.all([
            salesService.list(),
            movementsService.list(),
          ]);
          if (!active) return;
          setSales(s);
          setMovements(m);
        }
      } catch (error) {
        if (active) setLoadError(extractApiError(error, t('No se pudo cargar el resumen.')));
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [user, t]);

  /* ── Loading skeletons ── */
  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-8 w-64 rounded-lg bg-[#101B35] sn-shimmer" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-28 rounded-2xl bg-[#101B35] sn-shimmer" />
          ))}
        </div>
        <div className="h-72 rounded-2xl bg-[#101B35] sn-shimmer" />
      </div>
    );
  }

  /* ── Error state ── */
  if (loadError) {
    return (
      <div role="alert" className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-5 text-sm text-rose-200">
        {loadError}
      </div>
    );
  }

  const valuation = computeInventoryValuation(products);
  const lowStockList = products.filter((p) => p.stock <= LOW_STOCK_THRESHOLD);
  const totalSalesRevenue = sales.reduce((acc, s) => acc + s.total, 0);

  /* ════════════════════════════════════════════════════
     CLIENT-FOCUSED OVERVIEW (CLIENTE role)
  ════════════════════════════════════════════════════ */
  if (user?.role === 'CLIENTE') {
    const activeOrders = orders.filter(
      (o) => o.status === 'PENDIENTE' || o.status === 'CONFIRMADO'
    );
    const featuredOrder = activeOrders[0];
    const recommendedProducts = [...products]
      .filter((product) => product.available && product.availabilityLevel !== 'AGOTADO')
      .sort((first, second) => Number(second.discountPercentage > 0) - Number(first.discountPercentage > 0))
      .slice(0, 4);

    const clientKpis = [
      {
        label: t('Pedidos activos'),
        value: activeOrders.length,
        icon: <ClipboardList className="w-4 h-4" />,
        accent: kpiAccents[0],
        suffix: undefined,
        prefix: undefined,
      },
      {
        label: t('Pedidos en tu historial'),
        value: orders.length,
        icon: <History className="w-4 h-4" />,
        accent: kpiAccents[3],
        suffix: undefined,
        prefix: undefined,
      },
      {
        label: t('Valor total de tus pedidos'),
        value: orders.reduce((acc, o) => acc + o.total, 0),
        icon: <TrendingUp className="w-4 h-4" />,
        accent: kpiAccents[1],
        prefix: '$',
        suffix: undefined,
      },
    ];

    return (
      <div className="space-y-6">
        <ModulePageHeader
          icon={<LayoutDashboard />}
          section={t('Resumen general')}
          title={`${t('Bienvenido')}, ${user.name}`}
          description={t('Consulta la disponibilidad en tiempo real de nuestro catálogo y el estado de tus pedidos.')}
          titleAccessory={<SummaryGlobe />}
          actions={
            <>
              <Link to="/app/catalogo" className="rounded-xl bg-[#176BFF] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-blue-500">{t('Explorar catálogo')}</Link>
              <Link to="/app/historial-compras" className="rounded-xl border border-[var(--app-border)] px-4 py-2.5 text-xs font-semibold text-[var(--app-text)]">{t('Historial de compras')}</Link>
            </>
          }
        />

        <nav aria-label={t('Accesos rápidos')} className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {[
            { label: t('Explorar productos'), to: '/app/catalogo', icon: <Boxes className="h-4 w-4" /> },
            { label: t('Historial de compras'), to: '/app/historial-compras', icon: <History className="h-4 w-4" /> },
            { label: t('Ver favoritos'), to: '/app/favoritos', icon: <Heart className="h-4 w-4" /> },
            { label: t('Solicitar cotización'), to: '/app/cotizaciones', icon: <FileText className="h-4 w-4" /> },
          ].map((item) => <Link key={item.to} to={item.to} className="flex items-center gap-3 rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-3 text-xs font-semibold text-[var(--app-text)] transition hover:border-blue-400 hover:bg-[var(--app-surface-raised)] sm:p-4"><span className="text-[var(--module-accent)]">{item.icon}</span>{item.label}<ArrowRight className="ml-auto h-3.5 w-3.5 text-[var(--app-muted)]" /></Link>)}
        </nav>

        {/* Client KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {clientKpis.map((kpi, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: i * 0.08, ease: [0.16, 1, 0.3, 1] }}
              className={`
                group rounded-2xl border-t-2 border border-[rgba(170,184,204,0.14)]
                bg-[#101B35]/85 p-5 shadow-lg shadow-blue-950/10
                transition-all duration-300
                hover:-translate-y-2 hover:shadow-xl
                ${kpi.accent.border} ${kpi.accent.hoverShadow} ${kpi.accent.hoverBorder}
              `}
            >
              <div className="flex items-center justify-between text-xs text-[#AAB8CC]">
                <span>{kpi.label}</span>
                <div className={`flex items-center justify-center w-7 h-7 rounded-full ${kpi.accent.iconBg} ${kpi.accent.iconColor}`}>
                  {kpi.icon}
                </div>
              </div>
              <div className="mt-2 flex items-baseline gap-1 text-2xl font-bold text-[#EAF4FF]">
                <AnimatedNumber value={kpi.value} prefix={kpi.prefix} suffix={kpi.suffix} />
              </div>
            </motion.div>
          ))}
        </div>

        {/* Client bottom panels — glass treatment */}
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
          <div className="sn-glass-card rounded-2xl border border-[rgba(170,184,204,0.18)] bg-[#101B35]/85 p-6 shadow-lg shadow-blue-950/10 ring-1 ring-inset ring-white/5">
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 className="font-display text-base font-semibold text-[#EAF4FF]">{t('Seguimiento de tu pedido')}</h2>
              {featuredOrder && <Link to="/app/historial-compras" className="text-xs font-semibold text-[#00D9FF] hover:underline">{t('Ver detalle')}</Link>}
            </div>
            {featuredOrder ? (
              <>
                <p className="font-mono-tabular text-sm font-bold text-[#00D9FF]">{featuredOrder.code}</p>
                <p className="mt-1 text-xs text-[#AAB8CC]">{new Date(featuredOrder.createdAt).toLocaleDateString(locale)} · {formatCOP(featuredOrder.total)}</p>
                <div className="mt-5 space-y-3">
                  {featuredOrder.events.map((event) => (
                    <div key={event.id} className="flex items-start gap-3 text-xs">
                      <span className="mt-0.5 h-2.5 w-2.5 shrink-0 rounded-full bg-emerald-400 ring-4 ring-emerald-400/10" />
                      <span><span className="font-semibold text-[#EAF4FF]">{t(event.status.charAt(0) + event.status.slice(1).toLowerCase())}</span><span className="ml-2 text-[#94A3B8]">{new Date(event.createdAt).toLocaleDateString(locale)}</span>{event.note && <span className="mt-1 block text-[#AAB8CC]">{event.note}</span>}</span>
                    </div>
                  ))}
                  {featuredOrder.events.length === 0 && <p className="text-xs text-[#AAB8CC]">{t('Estado actual')}: {t(featuredOrder.status === 'PENDIENTE' ? 'Pendiente' : 'Confirmado')}</p>}
                </div>
              </>
            ) : <p className="py-6 text-sm text-[#AAB8CC]">{t('No tienes pedidos activos en este momento.')}</p>}
          </div>

          <div className="sn-glass-card rounded-2xl border border-[rgba(170,184,204,0.18)] bg-[#101B35]/85 p-6 shadow-lg shadow-blue-950/10 ring-1 ring-inset ring-white/5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-base font-semibold text-[#EAF4FF]">
                {t('Tus pedidos recientes')}
              </h2>
              <Link
                to="/app/historial-compras"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#00D9FF] hover:underline"
              >
                {t('Historial de compras')} <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
            {orders.length === 0 ? (
              <p className="text-sm text-[#AAB8CC] py-6">{t('Aún no has realizado pedidos.')}</p>
            ) : (
              <div className="divide-y divide-[rgba(170,184,204,0.1)]">
                {orders.slice(0, 4).map((o) => (
                  <div key={o.id} className="py-3 flex items-center justify-between gap-3 text-sm">
                    <div>
                      <div className="font-mono-tabular font-semibold text-[#EAF4FF]">{o.code}</div>
                      <div className="text-xs text-[#AAB8CC]">{o.items.length} {t('referencia(s)')}</div>
                    </div>
                    <div className="text-right">
                      <div className="font-mono-tabular font-semibold text-[#EAF4FF]">
                        {formatCOP(o.total)}
                      </div>
                      <div className="text-xs text-[#00D9FF]">
                        {t(o.status === 'PENDIENTE' ? 'Pendiente' : o.status === 'CONFIRMADO' ? 'Confirmado' : o.status === 'RECHAZADO' ? 'Rechazado' : 'Cancelado')}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="sn-glass-card rounded-2xl border border-[rgba(170,184,204,0.18)] bg-[#101B35]/85 p-6 shadow-lg shadow-blue-950/10 ring-1 ring-inset ring-white/5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-base font-semibold text-[#EAF4FF]">
                {t('Catálogo destacado')}
              </h2>
              <Link
                to="/app/catalogo"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#00D9FF] hover:underline"
              >
                {t('Ver catálogo')} <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
            <div className="divide-y divide-[rgba(170,184,204,0.1)]">
              {recommendedProducts.map((p) => (
                <div key={p.id} className="py-3 flex items-center justify-between gap-3 text-sm">
                  <div className="min-w-0">
                    <div className="font-medium text-[#EAF4FF] truncate">{p.name}</div>
                    <div className="text-xs font-mono-tabular text-[#AAB8CC]">
                      {p.sku} · {p.category}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono-tabular font-semibold text-[#EAF4FF]">
                      {formatCOP(getDiscountedPrice(p))}
                    </div>
                    {p.discountPercentage > 0 && (
                      <div className="text-[11px] font-mono-tabular text-[#AAB8CC] line-through">
                        {formatCOP(p.price)}
                      </div>
                    )}
                    <div className="text-xs text-emerald-400">
                      {p.availabilityLevel === 'POCAS_UNIDADES' ? t('Pocas unidades') : t('Disponible')}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  /* ════════════════════════════════════════════════════
     OPERATIONAL OVERVIEW (ADMINISTRADOR & EMPLEADO)
  ════════════════════════════════════════════════════ */

  const kpiCards = [
    {
      label: t('Valor comercial inventario'),
      value: valuation.retailValue,
      prefix: '$',
      suffix: undefined as string | undefined,
      icon: <Boxes className="w-4 h-4" />,
      sub: `${valuation.totalUnits} ${t('unidades')} · ${products.length} SKUs`,
      subColor: 'text-[#AAB8CC]',
      accent: kpiAccents[0],
    },
    {
      label: t('Ventas acumuladas'),
      value: totalSalesRevenue,
      prefix: '$',
      suffix: undefined as string | undefined,
      icon: <TrendingUp className="w-4 h-4" />,
      sub: `${sales.length} ${t('operaciones registradas')}`,
      subColor: 'text-emerald-400',
      accent: kpiAccents[1],
    },
    {
      label: t('Alertas de stock'),
      value: lowStockList.length,
      prefix: undefined as string | undefined,
      suffix: ' SKUs',
      icon: <AlertTriangle className="w-4 h-4" />,
      sub: `${valuation.outOfStockCount} ${t('agotado(s)')} · ${valuation.lowStockCount} ${t('bajo mínimo')}`,
      subColor: 'text-amber-400',
      accent: kpiAccents[2],
    },
    {
      label: t('Pedidos por despachar'),
      value: orders.filter((o) => o.status === 'PENDIENTE').length,
      prefix: undefined as string | undefined,
      suffix: undefined as string | undefined,
      icon: <ClipboardList className="w-4 h-4" />,
      sub: `${orders.length} ${t('pedidos totales')}`,
      subColor: 'text-[#AAB8CC]',
      accent: kpiAccents[3],
    },
  ];

  const moduleCards: Array<{
    module: AppModule;
    title: string;
    description: string;
    to: string;
    icon: React.ReactNode;
    metric: string;
  }> = [
    {
      module: 'productos',
      title: t('Productos'),
      description: t('Explora existencias, referencias, precios y categorías.'),
      to: '/app/productos',
      icon: <Boxes />,
      metric: `${products.length} ${t('referencias activas')}`,
    },
    {
      module: 'ventas',
      title: t('Ventas'),
      description: t('Registra transacciones y consulta el historial comercial.'),
      to: '/app/ventas',
      icon: <ShoppingBag />,
      metric: `${sales.length} ${t('transacciones realizadas')}`,
    },
    {
      module: 'movimientos',
      title: t('Movimientos'),
      description: t('Sigue entradas, salidas y ajustes de inventario.'),
      to: '/app/movimientos',
      icon: <History />,
      metric: `${movements.length} ${t('movimientos registrados')}`,
    },
    {
      module: 'pedidos',
      title: t('Pedidos'),
      description: t('Revisa solicitudes y estados de despacho.'),
      to: '/app/pedidos',
      icon: <ClipboardList />,
      metric: `${orders.length} ${t('pedidos registrados')}`,
    },
    {
      module: 'estadisticas',
      title: t('Estadísticas'),
      description: t('Consulta indicadores de ingresos, ventas y stock.'),
      to: '/app/estadisticas',
      icon: <BarChart3 />,
      metric: `${lowStockList.length} ${t('alertas de stock')}`,
    },
    {
      module: 'usuarios',
      title: t('Usuarios'),
      description: t('Administra cuentas, estados y roles de acceso.'),
      to: '/app/usuarios',
      icon: <Users />,
      metric: t('Gestión de roles'),
    },
  ];

  return (
    <div className="space-y-8">
      <ModulePageHeader
        icon={<LayoutDashboard />}
        section={t('Centro de control empresarial')}
        title={t('Resumen general del inventario')}
        description={t('Supervisa en un solo vistazo el estado de productos, ventas, movimientos de bodega, pedidos, estadísticas y usuarios de la plataforma.')}
        titleAccessory={<SummaryGlobe />}
        actions={
          <>
            {canAccessModule(user?.role, 'ventas') && (
              <Link
                to="/app/ventas"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#176BFF] hover:bg-[#2A7BFF] text-xs font-semibold text-[#EAF4FF] transition-colors whitespace-nowrap shrink-0"
              >
                <ShoppingBag className="w-4 h-4" /> {t('Registrar venta')}
              </Link>
            )}
            {canAccessModule(user?.role, 'movimientos') && (
              <Link
                to="/app/movimientos"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[rgba(170,184,204,0.22)] bg-[#101B35] hover:border-[#176BFF] text-xs font-semibold text-[#EAF4FF] transition-colors whitespace-nowrap shrink-0"
              >
                <History className="w-4 h-4" /> {t('Nuevo movimiento')}
              </Link>
            )}
          </>
        }
      />

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpiCards.map((kpi, i) => (
          <motion.div
            key={i}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: i * 0.09, ease: [0.16, 1, 0.3, 1] }}
            className={`
              group rounded-2xl border-t-2 border border-[rgba(170,184,204,0.14)]
              bg-[#101B35]/85 p-5 shadow-lg shadow-blue-950/10
              transition-all duration-300
              hover:-translate-y-2 hover:shadow-xl
              ${kpi.accent.border} ${kpi.accent.hoverShadow} ${kpi.accent.hoverBorder}
            `}
          >
            <div className="flex items-center justify-between text-xs text-[#AAB8CC]">
              <span>{kpi.label}</span>
              <div className={`flex items-center justify-center w-7 h-7 rounded-full ${kpi.accent.iconBg} ${kpi.accent.iconColor}`}>
                {kpi.icon}
              </div>
            </div>
            <div className="mt-2 flex items-baseline gap-1 text-2xl font-bold text-[#EAF4FF]">
              <AnimatedNumber value={kpi.value} prefix={kpi.prefix} suffix={kpi.suffix} />
            </div>
            <div className={`mt-1 text-xs font-mono-tabular ${kpi.subColor}`}>
              {kpi.sub}
            </div>
          </motion.div>
        ))}
      </div>

      <section aria-labelledby="module-links-title">
        <div className="mb-4">
          <h2 id="module-links-title" className="font-display text-xl font-semibold text-[#EAF4FF]">
            {t('Módulos de StockNova')}
          </h2>
          <p className="mt-1 text-sm text-[#AAB8CC]">
            {t('Accede directamente a las herramientas disponibles para tu rol.')}
          </p>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {moduleCards
            .filter(({ module }) => canAccessModule(user?.role, module))
            .map((module, index) => (
            <motion.div
              key={module.module}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.24, delay: index * 0.04 }}
            >
              <Link
                to={module.to}
                data-module-card={module.module}
                className="sn-module-card group flex h-full flex-col rounded-2xl border p-5"
              >
                <div className="flex items-start justify-between gap-4">
                  <span className="sn-module-card-icon">{module.icon}</span>
                  <ArrowRight className="sn-module-card-arrow h-4 w-4 transition-transform group-hover:translate-x-1" />
                </div>
                <h3 className="mt-4 font-display text-lg font-semibold">{module.title}</h3>
                <p className="mt-1 flex-1 text-sm text-[#AAB8CC]">{module.description}</p>
                <span className="sn-module-card-metric mt-5 border-t pt-3 text-xs font-semibold">
                  {module.metric}
                </span>
              </Link>
            </motion.div>
            ))}
        </div>
      </section>

      {/* Low Stock Watchlist */}
      <div className="rounded-2xl border border-[rgba(170,184,204,0.14)] bg-[#101B35]/85 p-5 sm:p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="font-display text-base font-semibold text-[#EAF4FF]">
              {t('Productos que requieren reposición')}
            </h2>
            <p className="text-xs text-[#AAB8CC]">
              {t('Referencias con stock igual o inferior al umbral mínimo definido')}
            </p>
          </div>
          <Link
            to="/app/productos"
            className="text-xs font-semibold text-[#00D9FF] hover:underline"
          >
            {t('Ir a Productos')}
          </Link>
        </div>

        {lowStockList.length === 0 ? (
          <p className="text-sm text-[#AAB8CC] py-4">
            {t('Todos los productos superan su umbral mínimo de inventario.')}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr
                  className="text-xs text-[#AAB8CC]"
                  style={{
                    background: 'linear-gradient(90deg, rgba(23,107,255,0.10) 0%, rgba(0,217,255,0.06) 50%, rgba(48,32,74,0.10) 100%)',
                  }}
                >
                  <th className="py-2.5 pr-4 pl-3 font-medium rounded-tl-lg">SKU</th>
                  <th className="py-2.5 pr-4 font-medium">{t('Producto')}</th>
                  <th className="py-2.5 pr-4 font-medium">{t('Marca')}</th>
                  <th className="py-2.5 pr-4 font-medium text-right">{t('Stock actual')}</th>
                  <th className="py-2.5 pr-3 font-medium text-right rounded-tr-lg">{t('Estado')}</th>
                </tr>
              </thead>
              <motion.tbody
                className="divide-y divide-[rgba(170,184,204,0.08)]"
                initial="hidden"
                animate="visible"
                variants={{ hidden: {}, visible: { transition: { staggerChildren: 0.06 } } }}
              >
                {lowStockList.map((p) => (
                  <motion.tr
                    key={p.id}
                    variants={{
                      hidden: { opacity: 0, x: -12 },
                      visible: { opacity: 1, x: 0, transition: { duration: 0.35, ease: [0.16, 1, 0.3, 1] } },
                    }}
                    className="hover:bg-[#EAF4FF]/[0.02]"
                  >
                    <td className="py-3 pr-4 pl-3 font-mono-tabular text-xs text-[#00D9FF]">{p.sku}</td>
                    <td className="py-3 pr-4 font-medium text-[#EAF4FF]">{p.name}</td>
                    <td className="py-3 pr-4 text-xs text-[#AAB8CC]">{p.supplier}</td>
                    <td className="py-3 pr-4 text-right">
                      <span
                        className={`inline-flex items-center justify-center rounded-full px-2.5 py-0.5 text-xs font-semibold font-mono-tabular ${
                          p.stock === 0
                            ? 'bg-rose-500/15 text-rose-400 ring-1 ring-rose-500/30'
                            : 'bg-amber-400/15 text-amber-400 ring-1 ring-amber-400/30'
                        }`}
                      >
                        {p.stock} u.
                      </span>
                    </td>
                    <td className="py-3 pr-3 text-right">
                      <span
                        className={`inline-flex items-center justify-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          p.stock === 0
                            ? 'bg-rose-500/10 text-rose-400'
                            : 'bg-amber-400/10 text-amber-400'
                        }`}
                      >
                        {p.stock === 0 ? t('Agotado') : t('Stock bajo')}
                      </span>
                    </td>
                  </motion.tr>
                ))}
              </motion.tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

function SummaryGlobe() {
  return (
    <span className="sn-summary-globe">
      <Globe className="sn-summary-globe__planet" />
      <span className="sn-summary-globe__orbit">
        <span className="sn-summary-globe__satellite" />
      </span>
    </span>
  );
}
