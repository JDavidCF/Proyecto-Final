import { useCallback, useEffect, useState } from 'react';
import { CircleHelp, Send } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { ModulePageHeader } from '../components/ModulePageHeader';
import { extractApiError, supportService } from '../services/api';
import type { SupportRequest } from '../types/stocknova';

const helpTopics = [
  ['¿Cómo realizo un pedido?', 'Explora el catálogo, agrega productos al carrito, revisa las cantidades y registra una dirección de entrega antes de enviar el pedido.'],
  ['¿Dónde consulto el estado de mi pedido?', 'Abre Mis pedidos para consultar el estado que el equipo ha registrado y revisar los productos y la dirección asociados.'],
  ['¿Cómo solicito una cotización?', 'Desde Cotizaciones selecciona productos y cantidades; el equipo podrá responder con una propuesta y su vigencia.'],
];

export default function CustomerHelpPage() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const [requests, setRequests] = useState<SupportRequest[]>([]);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [responseDrafts, setResponseDrafts] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);

  const loadRequests = useCallback(async () => {
    if (!user) return;
    setLoading(true); setError('');
    try { setRequests(await supportService.list(user.role)); }
    catch (loadError) { setError(extractApiError(loadError, t('No se pudieron cargar las solicitudes de ayuda.'))); }
    finally { setLoading(false); }
  }, [user, t]);
  useEffect(() => { void loadRequests(); }, [loadRequests]);

  const createRequest = async (event: React.FormEvent) => {
    event.preventDefault(); setError(''); setNotice('');
    try {
      const request = await supportService.create({ subject: subject.trim(), message: message.trim() });
      setRequests((current) => [request, ...current]); setSubject(''); setMessage('');
      setNotice(t('Tu solicitud quedó registrada.'));
    } catch (submitError) { setError(extractApiError(submitError, t('No se pudo enviar la solicitud.'))); }
  };

  const replyToRequest = async (request: SupportRequest, close = false) => {
    setError('');
    try {
      const updated = await supportService.respond(request.id, {
        response: responseDrafts[request.id]?.trim() ?? '',
        close,
      });
      setRequests((current) => current.map((item) => item.id === updated.id ? updated : item));
      setResponseDrafts((current) => ({ ...current, [request.id]: '' }));
    } catch (replyError) { setError(extractApiError(replyError, t('No se pudo responder la solicitud.'))); }
  };

  const inputClass = 'w-full rounded-xl border border-[var(--app-border)] bg-[var(--app-canvas)] px-3 py-2.5 text-sm text-[var(--app-text)]';

  return (
    <div className="space-y-6">
      <ModulePageHeader icon={<CircleHelp />} section={t('Atención y soporte')} title={t('Centro de ayuda')} description={t('Consulta las guías o envía una solicitud al equipo de StockNova.')} />
      <div className="grid gap-4 lg:grid-cols-3">
        {helpTopics.map(([question, answer]) => <article key={question} className="rounded-2xl border border-[var(--app-border)] bg-[var(--app-surface)] p-5"><h2 className="font-semibold">{t(question)}</h2><p className="mt-2 text-sm leading-6 text-[var(--app-muted)]">{t(answer)}</p></article>)}
      </div>
      {error && <p role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-200">{error}</p>}
      {notice && <p role="status" className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-200">{notice}</p>}
      {user?.role === 'CLIENTE' && <form onSubmit={createRequest} className="space-y-3 rounded-2xl border border-[var(--app-border)] bg-[var(--app-surface)] p-5">
        <h2 className="font-semibold">{t('Enviar solicitud de ayuda')}</h2>
        <input required minLength={4} maxLength={160} value={subject} onChange={(event) => setSubject(event.target.value)} placeholder={t('Asunto')} className={inputClass} />
        <textarea required minLength={10} maxLength={4000} rows={4} value={message} onChange={(event) => setMessage(event.target.value)} placeholder={t('Describe cómo podemos ayudarte')} className={inputClass} />
        <button className="inline-flex items-center gap-2 rounded-xl bg-[#176BFF] px-4 py-2.5 text-sm font-semibold text-white"><Send className="h-4 w-4" />{t('Enviar solicitud')}</button>
      </form>}
      <section className="space-y-3">
        <h2 className="font-semibold">{user?.role === 'CLIENTE' ? t('Tus solicitudes') : t('Solicitudes recibidas')}</h2>
        {loading ? <div className="h-40 animate-pulse rounded-2xl bg-[var(--app-surface)]" /> : requests.length === 0 ? <p className="rounded-xl border border-[var(--app-border)] p-5 text-sm text-[var(--app-muted)]">{t('No hay solicitudes en este momento.')}</p> : requests.map((request) => <article key={request.id} className="rounded-2xl border border-[var(--app-border)] bg-[var(--app-surface)] p-5"><div className="flex flex-wrap justify-between gap-2"><h3 className="font-semibold">{request.subject}</h3><span className="text-xs text-[var(--app-muted)]">{t(request.status        )}</span></div><p className="mt-2 whitespace-pre-wrap text-sm text-[var(--app-muted)]">{request.message}</p>{request.response && <p className="mt-3 rounded-xl bg-[var(--app-surface-raised)] p-3 text-sm">{request.response}</p>}{user?.role !== 'CLIENTE' && request.status !== 'CERRADA' && <div className="mt-3 flex flex-col gap-2 sm:flex-row"><textarea maxLength={4000} value={responseDrafts[request.id] ?? ''} onChange={(event) => setResponseDrafts((current) => ({ ...current, [request.id]: event.target.value }))} placeholder={t('Escribe una respuesta')} className={`${inputClass} min-h-12`} /><button disabled={!responseDrafts[request.id]?.trim()} onClick={() => void replyToRequest(request)} className="rounded-xl bg-[#176BFF] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50">{t('Responder')}</button><button onClick={() => void replyToRequest(request, true)} className="rounded-xl border border-[var(--app-border)] px-4 py-2 text-xs font-semibold text-[var(--app-text)]">{t('Cerrar solicitud')}</button></div>}</article>)}
      </section>
    </div>
  );
}
