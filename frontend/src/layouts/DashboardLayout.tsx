import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  Boxes,
  ClipboardList,
  CheckCheck,
  Heart,
  GitCompareArrows,
  CircleHelp,
  UserRound,
  FileText,
  Github,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  ShoppingBag,
  Users,
  X,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useAuth } from '../context/AuthContext';
import { extractApiError, notificationsService } from '../services/api';
import { canAccessModule, getRoleDisplayLabel, type AppModule } from '../utils/permissions';
import type { NotificationItem } from '../types/stocknova';
import { StockNovaLogo } from '../components/StockNovaLogo';
import { StockNovaAssistant } from '../components/assistant/StockNovaAssistant';
import type { AssistantSection } from '../services/api';
import { useLanguage } from '../context/LanguageContext';
import { LanguageSelector } from '../components/LanguageSelector';
import { ThemeToggle } from '../components/ThemeToggle';

interface NavItem {
  module: AppModule;
  label: string;
  to: string;
  icon: React.ReactNode;
}

const ALL_NAV_ITEMS: NavItem[] = [
  { module: 'dashboard',    label: 'Resumen',      to: '/app',               icon: <LayoutDashboard className="w-4 h-4" /> },
  { module: 'productos',    label: 'Productos',    to: '/app/productos',      icon: <Boxes           className="w-4 h-4" /> },
  { module: 'ventas',       label: 'Ventas',       to: '/app/ventas',         icon: <ShoppingBag     className="w-4 h-4" /> },
  { module: 'movimientos',  label: 'Movimientos',  to: '/app/movimientos',    icon: <History         className="w-4 h-4" /> },
  { module: 'pedidos',      label: 'Pedidos',      to: '/app/pedidos',        icon: <ClipboardList   className="w-4 h-4" /> },
  { module: 'historial',    label: 'Historial de compras', to: '/app/historial-compras', icon: <History className="w-4 h-4" /> },
  { module: 'estadisticas', label: 'Estadísticas', to: '/app/estadisticas',   icon: <BarChart3       className="w-4 h-4" /> },
  { module: 'usuarios',     label: 'Usuarios',     to: '/app/usuarios',       icon: <Users           className="w-4 h-4" /> },
  { module: 'favoritos',    label: 'Favoritos',    to: '/app/favoritos',      icon: <Heart className="w-4 h-4" /> },
  { module: 'comparar',     label: 'Comparar',     to: '/app/comparar',       icon: <GitCompareArrows className="w-4 h-4" /> },
  { module: 'cuenta',       label: 'Mi cuenta',    to: '/app/cuenta',         icon: <UserRound className="w-4 h-4" /> },
  { module: 'cotizaciones', label: 'Cotizaciones', to: '/app/cotizaciones',   icon: <FileText className="w-4 h-4" /> },
  { module: 'ayuda',        label: 'Ayuda',        to: '/app/ayuda',           icon: <CircleHelp className="w-4 h-4" /> },
];

const ASSISTANT_SECTION_BY_MODULE: Record<AppModule, AssistantSection> = {
  dashboard:    'dashboard',
  productos:    'products',
  ventas:       'sales',
  movimientos:  'movements',
  pedidos:      'orders',
  historial:    'orders',
  estadisticas: 'statistics',
  usuarios:     'users',
  favoritos:    'products',
  comparar:     'products',
  cuenta:       'general',
  cotizaciones: 'orders',
  ayuda:        'general',
};

/* ─── nav item stagger variants ─── */
const navContainerVariants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.055, delayChildren: 0.1 } },
};
const navItemVariants = {
  hidden: { opacity: 0, x: -14 },
  show:   { opacity: 1, x: 0, transition: { duration: 0.3, ease: 'easeOut' as const } },
};

function HeaderBoxMascot() {
  return (
    <span className="sn-header-box-mascot" aria-hidden="true">
      <span className="sn-header-box-mascot__eyes"><i /><i /></span>
      <span className="sn-header-box-mascot__smile" />
    </span>
  );
}

/* ─── logo pulse keyframes injected once ─── */
const LOGO_PULSE_CSS = `
@keyframes sn-logo-glow {
  0%,100% { filter: drop-shadow(0 0 0px #00D9FF); }
  50%      { filter: drop-shadow(0 0 10px #00D9FF) drop-shadow(0 0 22px #176BFF55); }
}
.sn-logo-pulse { animation: sn-logo-glow 2.6s ease-in-out 0.4s 2; }
`;

export default function DashboardLayout() {
  const { user, logout }         = useAuth();
  const { locale, t }             = useLanguage();
  const navigate                 = useNavigate();
  const location                 = useLocation();
  const [sidebarOpen,     setSidebarOpen]     = useState(false);
  const [notifOpen,       setNotifOpen]       = useState(false);
  const [notifications,   setNotifications]   = useState<NotificationItem[]>([]);
  const [notificationError, setNotificationError] = useState('');
  const [notificationsLoading, setNotificationsLoading] = useState(true);
  const [showUnreadOnly, setShowUnreadOnly] = useState(false);
  const logoRef = useRef<HTMLDivElement>(null);

  /* inject logo-pulse CSS once */
  useEffect(() => {
    if (document.getElementById('sn-logo-pulse-style')) return;
    const tag = document.createElement('style');
    tag.id = 'sn-logo-pulse-style';
    tag.textContent = LOGO_PULSE_CSS;
    document.head.appendChild(tag);
  }, []);

  /* add pulse class on mount */
  useEffect(() => {
    if (!logoRef.current) return;
    logoRef.current.classList.add('sn-logo-pulse');
    const id = setTimeout(() => logoRef.current?.classList.remove('sn-logo-pulse'), 7000);
    return () => clearTimeout(id);
  }, []);

  const visibleNav = ALL_NAV_ITEMS.filter((item) =>
    canAccessModule(user?.role, item.module)
  ).map((item) => {
    const localized = { ...item, label: t(item.label) };
    if (user?.role === 'CLIENTE' && item.module === 'productos') {
      return { ...localized, label: t('Catálogo'), to: '/app/catalogo' };
    }
    return localized;
  });

  const currentNav = visibleNav.find((item) => {
    const path = item.to.split(/[?#]/, 1)[0];
    return path === '/app' ? location.pathname === '/app' : location.pathname.startsWith(path);
  }) ?? visibleNav[0];
  const assistantSection = currentNav
    ? ASSISTANT_SECTION_BY_MODULE[currentNav.module]
    : 'general';

  useEffect(() => {
    let active = true;
    setNotificationError('');
    setNotificationsLoading(true);
    notificationsService
      .list()
      .then((list) => { if (active) setNotifications(list); })
      .catch((error: unknown) => {
        if (active) setNotificationError(extractApiError(error, t('No se pudieron cargar las alertas.')));
      })
      .finally(() => { if (active) setNotificationsLoading(false); });
    return () => { active = false; };
  }, [location.pathname, t]);

  const unreadCount = notifications.filter((notification) => !notification.readAt && !notification.resolvedAt).length;
  const visibleNotifications = notifications.filter((notification) => (
    !showUnreadOnly || (!notification.readAt && !notification.resolvedAt)
  ));

  const markNotificationRead = async (id: string) => {
    try {
      const updated = await notificationsService.markRead(id);
      setNotifications((current) => current.map((item) => item.id === id ? updated : item));
    } catch (error) {
      setNotificationError(extractApiError(error, t('No se pudo marcar la notificación como leída.')));
    }
  };

  const markAllNotificationsRead = async () => {
    try {
      await notificationsService.markAllRead();
      const readAt = new Date().toISOString();
      setNotifications((current) => current.map((item) => item.readAt ? item : { ...item, readAt }));
    } catch (error) {
      setNotificationError(extractApiError(error, t('No se pudieron marcar las notificaciones como leídas.')));
    }
  };

  const openNotification = (notification: NotificationItem) => {
    if (!notification.readAt) void markNotificationRead(notification.id);
    setNotifOpen(false);
    if (notification.referenceType === 'pedido') navigate(user?.role === 'CLIENTE' ? '/app/historial-compras' : '/app/pedidos');
    else if (notification.referenceType === 'producto') navigate('/app/catalogo');
    else if (notification.referenceType === 'cotizacion') navigate('/app/cotizaciones');
    else if (notification.referenceType === 'soporte') navigate('/app/ayuda');
  };

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  /* ─────────────────────── Sidebar content ─────────────────────── */
  const SidebarContent = (
    <div className="h-full flex flex-col justify-between sn-sidebar-gradient border-r border-[rgba(170,184,204,0.1)] px-4 py-5">
      {/* Logo */}
      <div>
        <div className="px-2 pb-6 border-b border-[rgba(170,184,204,0.08)]">
          <Link to="/app" aria-label={`StockNova ${t('Inicio')}`}>
            <div ref={logoRef} className="inline-flex">
              <StockNovaLogo size={34} showWordmark />
            </div>
          </Link>
        </div>

        <div className="mt-4 px-2 sm:hidden">
          <LanguageSelector />
        </div>

        {/* Nav items */}
        <motion.nav
          aria-label={t('Módulos del sistema')}
          className="mt-5 space-y-1"
          variants={navContainerVariants}
          initial="hidden"
          animate="show"
        >
          {visibleNav.map((item) => (
            <motion.div key={item.to} variants={navItemVariants}>
              <NavLink
                to={item.to}
                end={item.to === '/app'}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  `group relative flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 ${
                    isActive
                      ? 'bg-[#176BFF]/20 text-[#EAF4FF] border-l-2 border-[#176BFF] shadow-[inset_2px_0_0_#176BFF] pl-[10px]'
                      : 'text-[#AAB8CC] hover:text-[#EAF4FF] hover:bg-[#101B35]/70 border-l-2 border-transparent pl-[10px]'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    {/* Colored indicator dot on hover / active */}
                    <span
                      className={`absolute left-[2px] top-1/2 -translate-y-1/2 h-1.5 w-1.5 rounded-full transition-all duration-200 ${
                        isActive
                          ? 'bg-[#176BFF] shadow-[0_0_6px_#176BFF]'
                          : 'bg-transparent group-hover:bg-[#176BFF]/60'
                      }`}
                    />
                    <span className="shrink-0">{item.icon}</span>
                    <span className="truncate sn-neon-category">{item.label}</span>
                  </>
                )}
              </NavLink>
            </motion.div>
          ))}
        </motion.nav>
      </div>

      {/* Bottom: profile + logout */}
      <div className="pt-4 border-t border-[rgba(170,184,204,0.1)] space-y-3">
        {/* Glass morphism user card */}
        <div
          className="sn-dashboard-user-card px-3 py-3 rounded-xl backdrop-blur-md"
        >
          <div className="text-sm font-semibold text-[#EAF4FF] truncate">{user?.name}</div>
          <div className="text-xs text-[#00D9FF] mt-0.5">
            {user ? t(getRoleDisplayLabel(user.role)) : ''}
          </div>
          <div className="text-[11px] text-[#AAB8CC] truncate mt-0.5">{user?.email}</div>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border border-[rgba(170,184,204,0.18)] text-xs font-semibold text-[#AAB8CC] hover:text-[#EAF4FF] hover:bg-[#101B35] transition-colors"
        >
          <LogOut className="w-4 h-4" />
          {t('Cerrar sesión')}
        </button>
      </div>
    </div>
  );

  const renderNavItems = () => visibleNav.map((item) => (
    <NavLink
      key={item.to}
      to={item.to}
      end={item.to === '/app'}
      data-nav-module={item.module}
      onClick={() => setSidebarOpen(false)}
      className={({ isActive }) =>
        `sn-nav-link inline-flex items-center gap-2 whitespace-nowrap px-3 py-2 text-sm font-medium transition-colors ${
          isActive ? 'is-active' : ''
        }`
      }
    >
      {item.icon}
      <span>{item.label}</span>
    </NavLink>
  ));

  /* ─────────────────────── Render ─────────────────────── */
  return (
    <div
      className="sn-dashboard-shell relative isolate min-h-screen bg-[#080D1B] text-[#EAF4FF] flex"
      data-module={currentNav?.module ?? 'dashboard'}
    >
      {/* Mobile navigation drawer */}
      <AnimatePresence>
        {sidebarOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSidebarOpen(false)}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm"
            />
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', stiffness: 360, damping: 34 }}
              className="relative z-10 w-64 max-w-[80vw] h-full"
            >
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                aria-label={t('Cerrar menú lateral')}
                className="absolute top-4 right-3 p-1.5 rounded-lg text-[#AAB8CC] hover:text-[#EAF4FF]"
              >
                <X className="w-5 h-5" />
              </button>
              {SidebarContent}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content Shell */}
      <div className="relative z-10 flex min-h-screen flex-1 min-w-0 flex-col">
        <header className="sn-app-header sticky top-0 z-30">
          <div className="mx-auto w-full max-w-[1600px] px-4 sm:px-6 lg:px-8">
            <div className="sn-app-header-main flex min-h-[72px] items-center justify-between gap-3">
              <Link to="/app" aria-label={`StockNova ${t('Inicio')}`} className="shrink-0">
                <div ref={logoRef} className="inline-flex items-center gap-2">
                  <StockNovaLogo size={34} showWordmark />
                  <HeaderBoxMascot />
                </div>
              </Link>

              <div className="relative flex items-center gap-2 sm:gap-3">
                <div className="hidden sm:block">
                  <LanguageSelector />
                </div>
                <ThemeToggle />

                <button
                  type="button"
                  onClick={() => setNotifOpen((prev) => !prev)}
                  aria-label={`${t('Notificaciones')} (${unreadCount} ${t('no leídas')})`}
                  aria-expanded={notifOpen}
                  className="sn-icon-button relative inline-flex h-10 w-10 items-center justify-center rounded-lg border transition-colors"
                >
                  <Bell className="h-4 w-4" />
                  {unreadCount > 0 && (
                    <span className="absolute -right-1 -top-1 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-semibold text-white">
                      {unreadCount > 99 ? '99+' : unreadCount}
                    </span>
                  )}
                </button>

                <div className="hidden lg:flex items-center gap-3 border-l border-[var(--app-border)] pl-4">
                  <div className="text-right">
                    <div className="max-w-40 truncate text-sm font-semibold text-[var(--app-text)]">
                      {user?.name}
                    </div>
                    <div className="text-xs text-[var(--app-muted)]">
                      {user ? t(getRoleDisplayLabel(user.role)) : ''}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleLogout}
                    aria-label={t('Cerrar sesión')}
                    title={t('Cerrar sesión')}
                    className="sn-icon-button inline-flex h-10 w-10 items-center justify-center rounded-lg border transition-colors"
                  >
                    <LogOut className="h-4 w-4" />
                  </button>
                </div>

                <div className="flex items-center gap-2 lg:hidden">
                  <button
                    type="button"
                    onClick={() => setSidebarOpen((open) => !open)}
                    aria-label={sidebarOpen ? t('Cerrar menú lateral') : t('Abrir menú lateral')}
                    aria-expanded={sidebarOpen}
                    className="sn-icon-button inline-flex h-10 w-10 items-center justify-center rounded-lg border transition-colors"
                  >
                    {sidebarOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
                  </button>
                </div>

                <AnimatePresence>
                  {notifOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: 6, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 6, scale: 0.98 }}
                      transition={{ duration: 0.15 }}
                      className="sn-notification-popover absolute right-0 top-12 z-50 w-[min(24rem,calc(100vw-2rem))] rounded-2xl border p-4 shadow-2xl sm:right-0"
                    >
                      <div className="flex items-start justify-between gap-3 border-b border-[var(--app-border)] pb-3">
                        <div>
                          <span className="text-sm font-semibold text-[var(--app-text)]">{t('Notificaciones')}</span>
                          <p className="mt-1 text-xs text-[var(--app-muted)]">{unreadCount} {t('no leídas')}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setNotifOpen(false)}
                          aria-label={t('Cerrar notificaciones')}
                          className="text-xs text-[var(--app-muted)] hover:text-[var(--app-text)]"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                      <div className="flex items-center justify-between gap-2 border-b border-[var(--app-border)] py-2">
                        <div className="inline-flex rounded-lg bg-[var(--app-surface-raised)] p-1">
                          <button type="button" onClick={() => setShowUnreadOnly(false)} aria-pressed={!showUnreadOnly} className={`rounded-md px-2.5 py-1 text-xs ${!showUnreadOnly ? 'bg-[var(--app-surface)] font-semibold text-[var(--app-text)]' : 'text-[var(--app-muted)]'}`}>{t('Todas')}</button>
                          <button type="button" onClick={() => setShowUnreadOnly(true)} aria-pressed={showUnreadOnly} className={`rounded-md px-2.5 py-1 text-xs ${showUnreadOnly ? 'bg-[var(--app-surface)] font-semibold text-[var(--app-text)]' : 'text-[var(--app-muted)]'}`}>{t('No leídas')}</button>
                        </div>
                        {unreadCount > 0 && <button type="button" onClick={() => void markAllNotificationsRead()} className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--module-accent)]"><CheckCheck className="h-3.5 w-3.5" />{t('Marcar todas leídas')}</button>}
                      </div>
                      <div className="mt-3 max-h-[min(65vh,28rem)] space-y-2.5 overflow-auto">
                        {notificationError ? (
                          <div className="py-4 text-center">
                            <p role="alert" className="text-xs text-rose-600">{notificationError}</p>
                            <button type="button" onClick={() => { setNotificationError(''); setNotificationsLoading(true); void notificationsService.list().then(setNotifications).catch((error: unknown) => setNotificationError(extractApiError(error, t('No se pudieron cargar las notificaciones.')))).finally(() => setNotificationsLoading(false)); }} className="mt-2 text-xs font-semibold underline">{t('Reintentar')}</button>
                          </div>
                        ) : notificationsLoading ? (
                          <div className="space-y-2" aria-label={t('Cargando notificaciones')}>
                            {[1, 2, 3].map((item) => <div key={item} className="h-16 animate-pulse rounded-xl bg-[var(--app-surface-raised)]" />)}
                          </div>
                        ) : visibleNotifications.length === 0 ? (
                          <div className="py-7 text-center">
                            <Bell className="mx-auto h-6 w-6 text-[var(--app-muted)]" />
                            <p className="mt-2 text-xs text-[var(--app-muted)]">{showUnreadOnly ? t('No tienes notificaciones sin leer.') : t('Aún no tienes notificaciones.')}</p>
                          </div>
                        ) : (
                          visibleNotifications.map((n) => (
                            <article key={n.id} className={`rounded-xl border border-[var(--app-border)] p-3 transition ${n.readAt ? 'bg-[var(--app-surface)]' : 'bg-[var(--app-surface-raised)]'}`}>
                              <button type="button" onClick={() => openNotification(n)} className="w-full text-left">
                                <span className="flex items-start gap-2">
                                  <span aria-hidden="true" className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.readAt ? 'bg-transparent' : n.severity === 'critical' ? 'bg-rose-500' : n.severity === 'warning' ? 'bg-amber-500' : n.severity === 'success' ? 'bg-emerald-500' : 'bg-blue-500'}`} />
                                  <span className="min-w-0 flex-1">
                                    <span className={`block text-xs font-semibold ${n.severity === 'critical' ? 'text-rose-600' : n.severity === 'warning' ? 'text-amber-700' : n.severity === 'success' ? 'text-emerald-600' : 'text-[var(--module-accent)]'}`}>{n.title}</span>
                                    <span className="mt-1 block text-xs leading-relaxed text-[var(--app-muted)]">{n.message}</span>
                                    <span className="mt-1.5 block text-[10px] text-[var(--app-muted)]">{new Date(n.createdAt).toLocaleString(locale)}</span>
                                    {n.referenceType && <span className="mt-1 inline-block text-[11px] font-semibold text-[var(--module-accent)]">{t('Ver detalle')} →</span>}
                                  </span>
                                </span>
                              </button>
                              {!n.readAt && <button type="button" onClick={() => void markNotificationRead(n.id)} className="ml-4 mt-2 text-[10px] font-semibold text-[var(--app-muted)] underline">{t('Marcar como leída')}</button>}
                            </article>
                          ))
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>

            <nav aria-label={t('Módulos del sistema')} className="sn-main-nav hidden w-full lg:flex items-center justify-center gap-1">
              {renderNavItems()}
            </nav>

          </div>
        </header>

        <main className="sn-page-container mx-auto w-full max-w-[1600px] flex-1 px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
          <Outlet />
        </main>

        <footer className="sn-global-footer border-t px-4 py-5 sm:px-6 lg:px-8">
          {user?.role === 'CLIENTE' ? (
            <div className="mx-auto grid max-w-[1600px] gap-8 py-4 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
              <div>
                <Link to="/app/catalogo" aria-label="StockNova" className="inline-flex">
                  <StockNovaLogo size={30} showWordmark />
                </Link>
                <p className="mt-3 max-w-xs text-xs leading-6 text-[var(--app-muted)]">
                  {t('Tu espacio para explorar el catálogo, consultar pedidos y recibir soporte.')}
                </p>
              </div>
              <nav aria-label={t('Explorar la tienda')} className="space-y-2.5">
                <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--app-text)]">{t('Explorar')}</h2>
                <Link to="/app" className="block text-xs text-[var(--app-muted)] transition-colors hover:text-[var(--app-text)]">{t('Inicio')}</Link>
                <Link to="/app/catalogo" className="block text-xs text-[var(--app-muted)] transition-colors hover:text-[var(--app-text)]">{t('Catálogo')}</Link>
                <Link to="/app/catalogo#categorias-productos" className="block text-xs text-[var(--app-muted)] transition-colors hover:text-[var(--app-text)]">{t('Categorías')}</Link>
                <Link to="/app/catalogo#productos-destacados" className="block text-xs text-[var(--app-muted)] transition-colors hover:text-[var(--app-text)]">{t('Productos destacados')}</Link>
              </nav>
              <nav aria-label={t('Ayuda y cuenta')} className="space-y-2.5">
                <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--app-text)]">{t('Ayuda y cuenta')}</h2>
                <Link to="/app/ayuda" className="block text-xs text-[var(--app-muted)] transition-colors hover:text-[var(--app-text)]">{t('Centro de ayuda')}</Link>
                <Link to="/app/historial-compras" className="block text-xs text-[var(--app-muted)] transition-colors hover:text-[var(--app-text)]">{t('Historial de compras')}</Link>
                <Link to="/app/cotizaciones" className="block text-xs text-[var(--app-muted)] transition-colors hover:text-[var(--app-text)]">{t('Cotizaciones')}</Link>
                <Link to="/app/favoritos" className="block text-xs text-[var(--app-muted)] transition-colors hover:text-[var(--app-text)]">{t('Favoritos')}</Link>
                <Link to="/app/comparar" className="block text-xs text-[var(--app-muted)] transition-colors hover:text-[var(--app-text)]">{t('Comparar')}</Link>
                <Link to="/app/cuenta" className="block text-xs text-[var(--app-muted)] transition-colors hover:text-[var(--app-text)]">{t('Mi cuenta')}</Link>
              </nav>
              <nav aria-label={t('Información')} className="space-y-2.5">
                <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--app-text)]">{t('Información')}</h2>
                <a href="https://github.com/JDavidCF/Proyecto-Final" target="_blank" rel="noreferrer" className="text-xs text-[var(--app-muted)] transition-colors hover:text-[var(--app-text)]">{t('Código del proyecto')}</a>
              </nav>
              <p className="border-t border-[var(--app-border)] pt-4 text-[11px] text-[var(--app-muted)] sm:col-span-2 lg:col-span-4">
                © {new Date().getFullYear()} StockNova
              </p>
            </div>
          ) : (
            <div className="mx-auto flex max-w-[1600px] flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <Link to="/app" className="inline-flex items-center gap-2 text-xs text-[var(--app-muted)] hover:text-[var(--app-text)]">
                <StockNovaLogo size={24} showWordmark />
              </Link>
              <nav aria-label={t('Accesos rápidos')} className="flex flex-wrap items-center gap-x-4 gap-y-2">
                {visibleNav.map((item) => (
                  <Link
                    key={item.to}
                    to={item.to}
                    className="text-xs text-[var(--app-muted)] transition-colors hover:text-[var(--app-text)]"
                  >
                    {item.label}
                  </Link>
                ))}
                <a
                  href="https://github.com/JDavidCF/Proyecto-Final"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs text-[var(--app-muted)] transition-colors hover:text-[var(--app-text)]"
                >
                  <Github className="h-3.5 w-3.5" aria-hidden="true" />
                  GitHub
                </a>
              </nav>
            </div>
          )}
        </footer>
      </div>

      <StockNovaAssistant section={assistantSection} />
    </div>
  );
}
