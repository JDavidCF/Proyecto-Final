import { useCallback, useEffect, useState } from 'react';
import { MapPin, Plus, Save, Trash2, UserRound } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { LANGUAGES, useLanguage } from '../context/LanguageContext';
import { ModulePageHeader } from '../components/ModulePageHeader';
import { customerService, authService, extractApiError } from '../services/api';
import type { CustomerAddress } from '../types/stocknova';

const emptyAddress = { alias: '', address: '', city: '', instructions: '', default: false };

export default function CustomerAccountPage() {
  const { user, refreshUser } = useAuth();
  const { locale, setLocale, t } = useLanguage();
  const [profile, setProfile] = useState({ name: '', phone: '', company: '', taxId: '' });
  const [addresses, setAddresses] = useState<CustomerAddress[]>([]);
  const [addressesLoading, setAddressesLoading] = useState(true);
  const [addressError, setAddressError] = useState('');
  const [addressForm, setAddressForm] = useState(emptyAddress);
  const [editingAddressId, setEditingAddressId] = useState<string | null>(null);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const [savingAddress, setSavingAddress] = useState(false);

  useEffect(() => {
    if (user) setProfile({ name: user.name, phone: user.phone ?? '', company: user.company ?? '', taxId: user.taxId ?? '' });
  }, [user]);
  const loadAddresses = useCallback(async () => {
    setAddressesLoading(true);
    setAddressError('');
    try {
      setAddresses(await customerService.addresses());
    } catch (loadError) {
      setAddressError(extractApiError(loadError, t('No se pudieron cargar las direcciones.')));
    } finally {
      setAddressesLoading(false);
    }
  }, [t]);

  useEffect(() => { void loadAddresses(); }, [loadAddresses]);

  const saveProfile = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(''); setNotice(''); setSaving(true);
    try {
      await authService.updateProfile({ ...profile, phone: profile.phone || null, company: profile.company || null, taxId: profile.taxId || null, language: locale });
      await refreshUser();
      setNotice(t('Tus datos se guardaron correctamente.'));
    } catch (saveError) {
      setError(extractApiError(saveError, t('No se pudo guardar el perfil.')));
    } finally { setSaving(false); }
  };

  const saveAddress = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(''); setAddressError(''); setNotice(''); setSavingAddress(true);
    try {
      const saved = await customerService.saveAddress({ ...addressForm, instructions: addressForm.instructions || null, id: editingAddressId ?? undefined });
      setAddresses((current) => {
        const next = editingAddressId ? current.map((item) => item.id === saved.id ? saved : item) : [saved, ...current];
        return saved.default ? next.map((item) => ({ ...item, default: item.id === saved.id })) : next;
      });
      setAddressForm(emptyAddress); setEditingAddressId(null); setNotice(t('La dirección quedó guardada.'));
    } catch (saveError) { setAddressError(extractApiError(saveError, t('No se pudo guardar la dirección.'))); }
    finally { setSavingAddress(false); }
  };

  const deleteAddress = async (address: CustomerAddress) => {
    if (!window.confirm(t('¿Eliminar esta dirección guardada?'))) return;
    setError('');
    try {
      await customerService.deleteAddress(address.id);
      setAddresses((current) => {
        const remaining = current.filter((item) => item.id !== address.id);
        if (address.default && remaining.length > 0) {
          return remaining.map((item, index) => ({ ...item, default: index === 0 }));
        }
        return remaining;
      });
    }
    catch (deleteError) { setAddressError(extractApiError(deleteError, t('No se pudo eliminar la dirección.'))); }
  };

  const savePassword = async (event: React.FormEvent) => {
    event.preventDefault(); setError(''); setNotice(''); setSaving(true);
    try {
      await authService.changePassword(currentPassword, newPassword);
      setCurrentPassword(''); setNewPassword(''); setNotice(t('La contraseña se actualizó correctamente.'));
    } catch (passwordError) { setError(extractApiError(passwordError, t('No se pudo actualizar la contraseña.'))); }
    finally { setSaving(false); }
  };

  const fieldClass = 'mt-1 w-full rounded-xl border border-[var(--app-border)] bg-[var(--app-canvas)] px-3 py-2.5 text-sm text-[var(--app-text)] outline-none focus-visible:ring-2 focus-visible:ring-blue-500';

  return (
    <div className="space-y-6">
      <ModulePageHeader icon={<UserRound />} section={t('Tu espacio')} title={t('Mi cuenta')} description={t('Administra tus datos de contacto, direcciones y preferencias de idioma.')} />
      <section className="flex items-center gap-4 rounded-2xl border border-[var(--app-border)] bg-[var(--app-surface)] p-5">
        <div aria-hidden="true" className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-blue-500/10 text-xl font-bold text-[var(--module-accent)]">
          {user?.name.trim().charAt(0).toLocaleUpperCase() || '?'}
        </div>
        <div className="min-w-0">
          <h2 className="truncate text-base font-semibold text-[var(--app-text)]">{user?.name}</h2>
          <p className="truncate text-sm text-[var(--app-muted)]">{user?.email}</p>
        </div>
      </section>
      {error && <p role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-200">{error}</p>}
      {notice && <p role="status" className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-200">{notice}</p>}
      <div className="grid gap-5 xl:grid-cols-2">
        <form onSubmit={saveProfile} className="space-y-4 rounded-2xl border border-[var(--app-border)] bg-[var(--app-surface)] p-5 sm:p-6">
          <h2 className="text-base font-semibold">{t('Datos de perfil')}</h2>
          <label className="block text-xs font-medium">{t('Nombre completo')}<input required maxLength={100} value={profile.name} onChange={(e) => setProfile({ ...profile, name: e.target.value })} className={fieldClass} /></label>
          <label className="block text-xs font-medium">{t('Correo electrónico')}<input readOnly value={user?.email ?? ''} className={`${fieldClass} opacity-70`} /></label>
          <label className="block text-xs font-medium">{t('Teléfono')}<input maxLength={30} value={profile.phone} onChange={(e) => setProfile({ ...profile, phone: e.target.value })} className={fieldClass} /></label>
          <label className="block text-xs font-medium">{t('Empresa (opcional)')}<input maxLength={150} value={profile.company} onChange={(e) => setProfile({ ...profile, company: e.target.value })} className={fieldClass} /></label>
          <label className="block text-xs font-medium">{t('Identificación fiscal (opcional)')}<input maxLength={50} value={profile.taxId} onChange={(e) => setProfile({ ...profile, taxId: e.target.value })} className={fieldClass} /></label>
          <label className="block text-xs font-medium">{t('Idioma')}<select value={locale} onChange={(e) => setLocale(e.target.value as typeof locale)} className={fieldClass}>{LANGUAGES.map((language) => <option key={language.code} value={language.code}>{language.label}</option>)}</select></label>
          <button disabled={saving} className="inline-flex items-center gap-2 rounded-xl bg-[#176BFF] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60"><Save className="h-4 w-4" />{t('Guardar cambios')}</button>
        </form>

        <section className="space-y-4 rounded-2xl border border-[var(--app-border)] bg-[var(--app-surface)] p-5 sm:p-6">
          <h2 className="flex items-center gap-2 text-base font-semibold"><MapPin className="h-4 w-4 text-[var(--module-accent)]" />{t('Direcciones guardadas')}</h2>
          {addressError && <p role="alert" className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-700 dark:text-rose-200">{addressError}<button type="button" onClick={() => void loadAddresses()} className="ml-2 font-semibold underline">{t('Reintentar')}</button></p>}
          <div className="space-y-2">
            {addressesLoading ? (
              <div className="space-y-2" aria-label={t('Cargando datos')}>
                {[1, 2].map((item) => <div key={item} className="h-16 animate-pulse rounded-xl bg-[var(--app-surface-raised)]" />)}
              </div>
            ) : addresses.map((address) => (
              <article key={address.id} className="flex items-start justify-between gap-3 rounded-xl border border-[var(--app-border)] p-3">
                <div><p className="text-sm font-semibold">{address.alias}{address.default && <span className="ml-2 text-xs text-emerald-500">{t('Predeterminada')}</span>}</p><p className="mt-1 text-xs text-[var(--app-muted)]">{address.address}, {address.city}</p>{address.instructions && <p className="mt-1 text-xs text-[var(--app-muted)]">{address.instructions}</p>}</div>
                <div className="flex shrink-0 gap-1"><button onClick={() => { setEditingAddressId(address.id); setAddressForm({ alias: address.alias, address: address.address, city: address.city, instructions: address.instructions ?? '', default: address.default }); }} className="rounded-lg px-2 py-1 text-xs text-blue-500">{t('Editar')}</button><button aria-label={`${t('Eliminar dirección')} ${address.alias}`} onClick={() => void deleteAddress(address)} className="rounded-lg p-2 text-rose-400"><Trash2 className="h-4 w-4" /></button></div>
              </article>
            ))}
            {!addressesLoading && !addressError && addresses.length === 0 && <p className="py-2 text-sm text-[var(--app-muted)]">{t('Aún no tienes direcciones guardadas.')}</p>}
          </div>
          <form onSubmit={saveAddress} className="grid gap-3 border-t border-[var(--app-border)] pt-4 sm:grid-cols-2">
            <label className="text-xs font-medium">{t('Alias')}<input required maxLength={60} placeholder="Casa, oficina..." value={addressForm.alias} onChange={(e) => setAddressForm({ ...addressForm, alias: e.target.value })} className={fieldClass} /></label>
            <label className="text-xs font-medium">{t('Ciudad / municipio')}<input required maxLength={120} value={addressForm.city} onChange={(e) => setAddressForm({ ...addressForm, city: e.target.value })} className={fieldClass} /></label>
            <label className="text-xs font-medium sm:col-span-2">{t('Dirección')}<input required minLength={8} maxLength={500} value={addressForm.address} onChange={(e) => setAddressForm({ ...addressForm, address: e.target.value })} className={fieldClass} /></label>
            <label className="text-xs font-medium sm:col-span-2">{t('Indicaciones de entrega')}<textarea maxLength={1000} rows={2} value={addressForm.instructions} onChange={(e) => setAddressForm({ ...addressForm, instructions: e.target.value })} className={fieldClass} /></label>
            <label className="flex items-center gap-2 text-xs sm:col-span-2"><input type="checkbox" checked={addressForm.default} onChange={(e) => setAddressForm({ ...addressForm, default: e.target.checked })} />{t('Usar como dirección predeterminada')}</label>
            <button disabled={savingAddress} className="inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--app-border)] px-4 py-2.5 text-sm font-semibold disabled:opacity-60 sm:col-span-2"><Plus className="h-4 w-4" />{savingAddress ? t('Guardando...') : editingAddressId ? t('Guardar dirección') : t('Agregar dirección')}</button>
          </form>
        </section>
      </div>
      <form onSubmit={savePassword} className="max-w-2xl space-y-4 rounded-2xl border border-[var(--app-border)] bg-[var(--app-surface)] p-5 sm:p-6">
        <h2 className="text-base font-semibold">{t('Cambiar contraseña')}</h2>
        <label className="block text-xs font-medium">{t('Contraseña actual')}<input required type="password" autoComplete="current-password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} className={fieldClass} /></label>
        <label className="block text-xs font-medium">{t('Nueva contraseña (mín. 8 caracteres)')}<input required minLength={8} maxLength={128} type="password" autoComplete="new-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className={fieldClass} /></label>
        <button disabled={saving || !currentPassword || !newPassword} className="rounded-xl border border-[var(--app-border)] px-4 py-2.5 text-sm font-semibold disabled:opacity-60">{t('Actualizar contraseña')}</button>
      </form>
    </div>
  );
}
