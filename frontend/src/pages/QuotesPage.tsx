import { useCallback, useEffect, useMemo, useState } from 'react';
import { FileText, Plus, Send, Stamp } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { ModulePageHeader } from '../components/ModulePageHeader';
import { extractApiError, productsService, quotesService } from '../services/api';
import { formatCOP } from '../utils/inventoryMath';
import type { Product, Quote } from '../types/stocknova';

type DraftLine = { productId: string; quantity: string };
const quoteStatusLabels: Record<Quote['status'], string> = {
  ENVIADA: 'Enviada',
  EN_REVISION: 'En revisión',
  RESPONDIDA: 'Respondida',
  ACEPTADA: 'Aceptada',
  RECHAZADA: 'Rechazada',
  VENCIDA: 'Vencida',
};

export default function QuotesPage() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [lines, setLines] = useState<DraftLine[]>([{ productId: '', quantity: '1' }]);
  const [observations, setObservations] = useState('');
  const [activeQuoteId, setActiveQuoteId] = useState<string | null>(null);
  const [response, setResponse] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true); setError('');
    try {
      const [quoteList, productList] = await Promise.all([
        quotesService.list(user.role),
        productsService.list(),
      ]);
      setQuotes(quoteList);
      setProducts(productList);
    } catch (loadError) { setError(extractApiError(loadError, t('No se pudieron cargar las cotizaciones.'))); }
    finally { setLoading(false); }
  }, [user, t]);
  useEffect(() => { void loadData(); }, [loadData]);

  const activeQuote = quotes.find((quote) => quote.id === activeQuoteId) ?? null;
  const selectableProducts = useMemo(() => products.filter((product) => product.available), [products]);

  const submitRequest = async (event: React.FormEvent) => {
    event.preventDefault(); setError(''); setNotice('');
    const requestLines = lines.map((line) => ({ productId: line.productId, quantity: Number(line.quantity) }));
    if (requestLines.some((line) => !line.productId || !Number.isInteger(line.quantity) || line.quantity < 1)) {
      setError(t('Selecciona cada producto e ingresa una cantidad válida.'));
      return;
    }
    try {
      const created = await quotesService.create({ items: requestLines, observations: observations.trim() });
      setQuotes((current) => [created, ...current]); setLines([{ productId: '', quantity: '1' }]);
      setObservations(''); setNotice(t('Tu solicitud de cotización fue enviada.'));
    } catch (submitError) { setError(extractApiError(submitError, t('No se pudo enviar la cotización.'))); }
  };

  const beginResponse = async (quote: Quote) => {
    setError(''); setNotice('');
    try {
      const reviewed = quote.status === 'ENVIADA' ? await quotesService.review(quote.id) : quote;
      setQuotes((current) => current.map((item) => item.id === reviewed.id ? reviewed : item));
      setActiveQuoteId(reviewed.id);
      setPrices(Object.fromEntries(reviewed.items.map((line) => [line.id, String(line.proposedUnitPrice ?? '')])));
      const date = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
      date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
      setExpiresAt(date.toISOString().slice(0, 16));
    } catch (reviewError) { setError(extractApiError(reviewError, t('No se pudo abrir la cotización.'))); }
  };

  const submitResponse = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!activeQuote) return;
    setError('');
    const parsedPrices = activeQuote.items.map((line) => ({ id: line.id, unitPrice: Number(prices[line.id]) }));
    if (!response.trim() || parsedPrices.some((line) => !Number.isFinite(line.unitPrice) || line.unitPrice <= 0) || !expiresAt) {
      setError(t('Completa una respuesta, precios válidos y la fecha de vigencia.'));
      return;
    }
    try {
      const answered = await quotesService.respond(activeQuote.id, {
        response: response.trim(),
        expiresAt: new Date(expiresAt).toISOString(),
        prices: parsedPrices,
      });
      setQuotes((current) => current.map((quote) => quote.id === answered.id ? answered : quote));
      setActiveQuoteId(null); setResponse(''); setNotice(t('La propuesta quedó enviada al cliente.'));
    } catch (saveError) { setError(extractApiError(saveError, t('No se pudo guardar la propuesta.'))); }
  };

  const decide = async (quote: Quote, status: 'aceptada' | 'rechazada') => {
    setError('');
    try {
      const updated = await quotesService.decide(quote.id, status);
      setQuotes((current) => current.map((item) => item.id === updated.id ? updated : item));
    } catch (decisionError) { setError(extractApiError(decisionError, t('No se pudo actualizar la cotización.'))); }
  };

  const inputClass = 'rounded-xl border border-[var(--app-border)] bg-[var(--app-canvas)] px-3 py-2.5 text-sm text-[var(--app-text)]';

  return (
    <div className="space-y-6">
      <ModulePageHeader icon={<FileText />} section={t('Área comercial')} title={t('Cotizaciones')} description={user?.role === 'CLIENTE' ? t('Solicita precios para tus productos y cantidades. Aceptar una propuesta no crea un pedido automáticamente.') : t('Revisa solicitudes y prepara propuestas comerciales con precios y vigencia explícitos.')} />
      {error && <p role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-200">{error}</p>}
      {notice && <p role="status" className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-200">{notice}</p>}

      {user?.role === 'CLIENTE' && (
        <form onSubmit={submitRequest} className="space-y-4 rounded-2xl border border-[var(--app-border)] bg-[var(--app-surface)] p-5 sm:p-6">
          <h2 className="font-semibold">{t('Solicitar cotización')}</h2>
          {lines.map((line, index) => (
            <div key={index} className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_8rem_auto]">
              <select required value={line.productId} onChange={(event) => setLines((current) => current.map((item, i) => i === index ? { ...item, productId: event.target.value } : item))} className={inputClass}>
                <option value="">{t('Selecciona un producto')}</option>
                {selectableProducts.map((product) => <option key={product.id} value={product.id}>{product.name} · {product.sku}</option>)}
              </select>
              <input aria-label={t('Cantidad solicitada')} type="number" min="1" max="10000" required value={line.quantity} onChange={(event) => setLines((current) => current.map((item, i) => i === index ? { ...item, quantity: event.target.value } : item))} className={inputClass} />
              <button type="button" disabled={lines.length === 1} onClick={() => setLines((current) => current.filter((_, i) => i !== index))} className="rounded-xl border border-[var(--app-border)] px-3 text-sm disabled:opacity-40">{t('Quitar')}</button>
            </div>
          ))}
          <button type="button" disabled={lines.length >= 50} onClick={() => setLines((current) => [...current, { productId: '', quantity: '1' }])} className="inline-flex items-center gap-1 text-xs font-semibold text-blue-500"><Plus className="h-4 w-4" />{t('Agregar otro producto')}</button>
          <textarea maxLength={2000} rows={3} value={observations} onChange={(event) => setObservations(event.target.value)} placeholder={t('Observaciones opcionales para la solicitud')} className={`${inputClass} block w-full resize-y`} />
          <button className="inline-flex items-center gap-2 rounded-xl bg-[#176BFF] px-4 py-2.5 text-sm font-semibold text-white"><Send className="h-4 w-4" />{t('Enviar solicitud')}</button>
        </form>
      )}

      {loading ? <div className="h-52 animate-pulse rounded-2xl bg-[var(--app-surface)]" /> : quotes.length === 0 ? (
        <div className="rounded-2xl border border-[var(--app-border)] bg-[var(--app-surface)] p-10 text-center text-sm text-[var(--app-muted)]">{t('Aún no hay solicitudes de cotización.')}</div>
      ) : (
        <div className="space-y-3">
          {quotes.map((quote) => (
            <article key={quote.id} className="rounded-2xl border border-[var(--app-border)] bg-[var(--app-surface)] p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div><p className="font-mono-tabular text-sm font-bold text-[var(--module-accent)]">COT-{quote.id.padStart(5, '0')}</p><p className="mt-1 text-xs text-[var(--app-muted)]">{new Date(quote.createdAt).toLocaleString()}</p></div>
                <span className="rounded-full bg-[var(--app-surface-raised)] px-3 py-1 text-xs font-semibold">{t(quoteStatusLabels[quote.status])}</span>
              </div>
              {quote.observations && <p className="mt-3 text-sm text-[var(--app-muted)]">{quote.observations}</p>}
              <ul className="mt-3 space-y-1 text-sm">{quote.items.map((line) => <li key={line.id} className="flex flex-wrap justify-between gap-2"><span>{line.productName} × {line.quantity}</span>{line.proposedUnitPrice !== null && <span className="font-mono-tabular">{formatCOP(line.proposedUnitPrice)} {t('por unidad')}</span>}</li>)}</ul>
              {quote.response && <div className="mt-3 rounded-xl bg-[var(--app-surface-raised)] p-3 text-sm"><p>{quote.response}</p><p className="mt-2 text-xs text-[var(--app-muted)]">{quote.expiresAt ? `${t('Vigente hasta')}: ${new Date(quote.expiresAt).toLocaleString()}` : ''}</p>{quote.proposedTotal !== null && <strong className="mt-2 block font-mono-tabular">{t('Total propuesto')}: {formatCOP(quote.proposedTotal)}</strong>}</div>}
              <div className="mt-4 flex flex-wrap gap-2">
                {user?.role !== 'CLIENTE' && ['ENVIADA', 'EN_REVISION'].includes(quote.status) && <button onClick={() => void beginResponse(quote)} className="rounded-xl bg-[#176BFF] px-3 py-2 text-xs font-semibold text-white"><Stamp className="mr-1 inline h-4 w-4" />{t('Preparar propuesta')}</button>}
                {user?.role === 'CLIENTE' && quote.status === 'RESPONDIDA' && <><button onClick={() => void decide(quote, 'aceptada')} className="rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white">{t('Aceptar propuesta')}</button><button onClick={() => void decide(quote, 'rechazada')} className="rounded-xl border border-[var(--app-border)] px-3 py-2 text-xs font-semibold">{t('Rechazar propuesta')}</button></>}
              </div>
            </article>
          ))}
        </div>
      )}

      {activeQuote && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/70 p-4">
          <form onSubmit={submitResponse} className="max-h-[90vh] w-full max-w-2xl space-y-4 overflow-y-auto rounded-2xl border border-[var(--app-border)] bg-[var(--app-surface)] p-5">
            <h2 className="text-lg font-semibold">{t('Propuesta para')} COT-{activeQuote.id.padStart(5, '0')}</h2>
            {activeQuote.items.map((line) => <label key={line.id} className="grid gap-2 text-sm sm:grid-cols-[1fr_12rem] sm:items-center"><span>{line.productName} × {line.quantity}</span><input aria-label={`${t('Precio unitario')} ${line.productName}`} required type="number" min="0.01" step="0.01" value={prices[line.id] ?? ''} onChange={(event) => setPrices((current) => ({ ...current, [line.id]: event.target.value }))} className={inputClass} /></label>)}
            <textarea required minLength={1} maxLength={2000} value={response} onChange={(event) => setResponse(event.target.value)} placeholder={t('Respuesta y condiciones verificadas')} className={`${inputClass} block w-full`} />
            <label className="block text-xs">{t('Vigencia de la propuesta')}<input required type="datetime-local" value={expiresAt} onChange={(event) => setExpiresAt(event.target.value)} className={`${inputClass} mt-1 block`} /></label>
            <div className="flex justify-end gap-2"><button type="button" onClick={() => setActiveQuoteId(null)} className="rounded-xl border border-[var(--app-border)] px-4 py-2 text-sm">{t('Cancelar')}</button><button className="rounded-xl bg-[#176BFF] px-4 py-2 text-sm font-semibold text-white">{t('Enviar propuesta')}</button></div>
          </form>
        </div>
      )}
    </div>
  );
}
