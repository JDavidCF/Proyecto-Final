import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  Apple,
  ArrowDown,
  ArrowRight,
  Boxes,
  Coffee,
  Cpu,
  ChevronLeft,
  ChevronRight,
  Droplets,
  House,
  Package,
  Pause,
  Pill,
  Play,
  Shirt,
  Sparkles,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import type { Product } from '../types/stocknova';
import { formatCOP, getDiscountedPrice } from '../utils/inventoryMath';
import { ProductArtwork } from './ProductArtwork';
import './CustomerStorefrontExperience.css';

type Props = {
  products: Product[];
  categories: string[];
  discountedProductsCount: number;
  onOpenProduct: (product: Product) => void;
  onSelectCategory: (category: string) => void;
  onOpenCatalog: () => void;
  onShowFeatured: () => void;
  onShowDiscounts: () => void;
};

function getCategoryAppearance(category: string) {
  const normalized = category.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase();
  if (/(aseo|limpieza|higiene)/.test(normalized)) return { Icon: Sparkles, tone: 'cleaning' };
  if (/(alimento|comida|fruta|verdura|abarrote)/.test(normalized)) return { Icon: Apple, tone: 'food' };
  if (/(bebida|cafe|te\b)/.test(normalized)) return { Icon: Coffee, tone: 'drinks' };
  if (/(agua)/.test(normalized)) return { Icon: Droplets, tone: 'cleaning' };
  if (/(electron|tecnolog|comput|accesorio)/.test(normalized)) return { Icon: Cpu, tone: 'technology' };
  if (/(salud|farmacia|medic)/.test(normalized)) return { Icon: Pill, tone: 'health' };
  if (/(ropa|vestuario|textil)/.test(normalized)) return { Icon: Shirt, tone: 'clothing' };
  if (/(hogar|cocina|mueble)/.test(normalized)) return { Icon: House, tone: 'home' };
  return { Icon: Boxes, tone: 'default' };
}

function getFeaturedSpecifications(product: Product, limit: number) {
  const normalize = (name: string) => name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase();
  const entries = Object.entries(product.specifications ?? {})
    .filter(([name, value]) => name.trim() && value.trim() && !/^(marca|brand)$/.test(normalize(name)));
  const origin = entries.find(([name]) => /\b(origen|procedencia|origin|provenance)\b|hecho en|made in/.test(normalize(name)));
  const creator = entries.find(([name]) => /\b(creador|creadora|fabricante|manufacturer|maker|designer|disenador|disenadora|desarrollador|desarrolladora|autor|autora)\b|creado por|creada por|created by/.test(normalize(name)));
  const prioritized = [origin, creator].filter((entry): entry is [string, string] => Boolean(entry));
  const prioritizedNames = new Set(prioritized.map(([name]) => name));
  return [
    ...prioritized,
    ...entries.filter(([name]) => !prioritizedNames.has(name)),
  ].slice(0, limit);
}

function HeroProductCard({
  product,
  onOpenProduct,
  decorative = false,
}: {
  product: Product;
  onOpenProduct: (product: Product) => void;
  decorative?: boolean;
}) {
  const { t } = useLanguage();
  const contents = (
    <>
      <span className="sn-storefront-hero-product__image">
        <ProductArtwork
          sku={product.sku}
          name={product.name}
          category={product.category}
          imageUrl={product.imageUrl}
          loading="lazy"
        />
      </span>
      <span className="sn-storefront-hero-product__details">
        <span className="sn-storefront-hero-product__category">{product.category}</span>
        <span className="sn-storefront-hero-product__name">{product.name}</span>
        <span className="sn-storefront-hero-product__price">{formatCOP(getDiscountedPrice(product))}</span>
      </span>
      <ArrowRight className="sn-storefront-hero-product__arrow" aria-hidden="true" />
    </>
  );
  if (decorative) return <div className="sn-storefront-hero-product">{contents}</div>;
  return (
    <button type="button" className="sn-storefront-hero-product" onClick={() => onOpenProduct(product)} aria-label={`${t('Ver detalles de')} ${product.name}`}>
      {contents}
    </button>
  );
}

function ProductMarqueeCard({
  product,
  onOpenProduct,
  decorative = false,
}: {
  product: Product;
  onOpenProduct?: (product: Product) => void;
  decorative?: boolean;
}) {
  const { t } = useLanguage();
  const contents = (
    <>
      <span className="sn-storefront-marquee-card__image">
        <ProductArtwork
          sku={product.sku}
          name={product.name}
          category={product.category}
          imageUrl={product.imageUrl}
          compact
          loading="lazy"
        />
      </span>
      <span className="sn-storefront-marquee-card__content">
        <span className="sn-storefront-marquee-card__category">{product.category}</span>
        <span className="sn-storefront-marquee-card__name">{product.name}</span>
        <span className="sn-storefront-marquee-card__price">{formatCOP(getDiscountedPrice(product))}</span>
      </span>
      <ArrowRight className="sn-storefront-marquee-card__arrow" aria-hidden="true" />
    </>
  );

  if (decorative) {
    return <div className="sn-storefront-marquee-card">{contents}</div>;
  }

  return (
    <button
      type="button"
      className="sn-storefront-marquee-card"
      onClick={() => onOpenProduct?.(product)}
      aria-label={`${t('Ver detalles de')} ${product.name}`}
    >
      {contents}
    </button>
  );
}

function useReducedMotionPreference() {
  const [reducedMotion, setReducedMotion] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );

  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const updatePreference = () => setReducedMotion(query.matches);
    updatePreference();
    query.addEventListener('change', updatePreference);
    return () => query.removeEventListener('change', updatePreference);
  }, []);

  return reducedMotion;
}

export function CustomerStorefrontExperience({
  products,
  categories,
  discountedProductsCount,
  onOpenProduct,
  onSelectCategory,
  onOpenCatalog,
  onShowFeatured,
  onShowDiscounts,
}: Props) {
  const { t } = useLanguage();
  const reducedMotion = useReducedMotionPreference();
  const [heroPaused, setHeroPaused] = useState(false);
  const [heroFocused, setHeroFocused] = useState(false);
  const [marqueePaused, setMarqueePaused] = useState(false);
  const categoryTrackRef = useRef<HTMLDivElement>(null);
  const [categoryScroll, setCategoryScroll] = useState({ left: false, right: false });

  const availableProducts = useMemo(
    () => products.filter((product) => product.available && product.availabilityLevel !== 'AGOTADO'),
    [products],
  );
  const featuredProducts = useMemo(
    () => availableProducts.filter((product) => product.featured),
    [availableProducts],
  );
  const heroProducts = useMemo(
    () => [...featuredProducts, ...availableProducts.filter((product) => !product.featured)].slice(0, 8),
    [availableProducts, featuredProducts],
  );
  const categoryItems = useMemo(() => categories.filter((item) => item !== 'TODAS'), [categories]);
  const updateCategoryScroll = useCallback(() => {
    const track = categoryTrackRef.current;
    if (!track) return;
    setCategoryScroll({
      left: track.scrollLeft > 1,
      right: track.scrollLeft + track.clientWidth < track.scrollWidth - 1,
    });
  }, []);

  useEffect(() => {
    const track = categoryTrackRef.current;
    if (!track) return;
    updateCategoryScroll();
    track.addEventListener('scroll', updateCategoryScroll, { passive: true });
    window.addEventListener('resize', updateCategoryScroll);
    return () => {
      track.removeEventListener('scroll', updateCategoryScroll);
      window.removeEventListener('resize', updateCategoryScroll);
    };
  }, [categoryItems, updateCategoryScroll]);

  return (
    <>
      <section
        className="sn-storefront-hero"
        aria-labelledby="sn-storefront-hero-title"
      >
        <div className="sn-storefront-hero__copy">
          <p className="sn-storefront-eyebrow">{t('Tienda StockNova')}</p>
          <h2 id="sn-storefront-hero-title">{t('Todo lo que tu operación necesita, en un solo lugar')}</h2>
          <p className="sn-storefront-hero__description">
            {t('Explora productos reales, consulta sus características y prepara tu pedido con información clara.')}
          </p>
          <div className="sn-storefront-hero__actions">
            <button type="button" onClick={onOpenCatalog} className="sn-storefront-primary-action">
              {t('Explorar productos')} <ArrowDown className="h-4 w-4" aria-hidden="true" />
            </button>
            {featuredProducts.length > 0 && (
              <button type="button" onClick={onShowFeatured} className="sn-storefront-secondary-action">
                {t('Ver destacados')} <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
            {discountedProductsCount > 0 && (
              <button type="button" onClick={onShowDiscounts} className="sn-storefront-secondary-action">
                {t('Ver ofertas')} · {discountedProductsCount}
              </button>
            )}
          </div>
        </div>

        <div className="sn-storefront-hero__visual">
          {heroProducts.length > 0 ? (
            <div
              className={`sn-storefront-hero__products-window ${heroPaused || heroFocused ? 'is-paused' : ''} ${reducedMotion ? 'is-static' : ''}`}
              onFocusCapture={() => setHeroFocused(true)}
              onBlurCapture={(event) => {
                const nextTarget = event.relatedTarget;
                if (!(nextTarget instanceof Node) || !event.currentTarget.contains(nextTarget)) {
                  setHeroFocused(false);
                }
              }}
            >
              <div className={`sn-storefront-hero__products-track ${heroProducts.length > 1 ? 'has-motion' : ''}`}>
                <div className="sn-storefront-hero__products-group">
                  {heroProducts.map((product) => (
                    <HeroProductCard key={product.id} product={product} onOpenProduct={onOpenProduct} />
                  ))}
                </div>
                {heroProducts.length > 1 && (
                  <div className="sn-storefront-hero__products-group" aria-hidden="true">
                    {heroProducts.map((product) => (
                      <HeroProductCard key={`hero-copy-${product.id}`} product={product} onOpenProduct={onOpenProduct} decorative />
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="sn-storefront-hero__empty">
              <span><Package className="h-8 w-8" aria-hidden="true" /></span>
              <p>{t('Descubre el catálogo')}</p>
            </div>
          )}

          {heroProducts.length > 1 && !reducedMotion && (
            <div className="sn-storefront-hero__controls" aria-label={t('Controles de productos destacados')}>
              <span>{heroProducts.length} {t('productos')}</span>
              <button
                type="button"
                onClick={() => setHeroPaused((paused) => !paused)}
                aria-label={heroPaused ? t('Reanudar rotación') : t('Pausar rotación')}
                aria-pressed={heroPaused}
              >
                {heroPaused ? <Play className="h-4 w-4" aria-hidden="true" /> : <Pause className="h-4 w-4" aria-hidden="true" />}
              </button>
            </div>
          )}
        </div>
      </section>

      <section id="categorias-productos" aria-label={t('Categorías de productos')} className="sn-storefront-categories">
        <div className="sn-storefront-section-heading">
          <div>
            <p className="sn-storefront-eyebrow sn-storefront-eyebrow--surface">{t('Navega por el catálogo')}</p>
            <h2>{t('Explora por categoría')}</h2>
          </div>
          <span>{categoryItems.length} {t('categorías')}</span>
        </div>
        <div className="sn-storefront-categories__carousel">
          <button
            type="button"
            className="sn-storefront-categories__control"
            aria-label={t('Categoría anterior')}
            disabled={!categoryScroll.left}
            onClick={() => categoryTrackRef.current?.scrollBy({ left: -320, behavior: reducedMotion ? 'auto' : 'smooth' })}
          >
            <ChevronLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <div
            ref={categoryTrackRef}
            className="sn-storefront-categories__list"
            role="region"
            aria-label={t('Explora por categoría')}
            tabIndex={0}
          >
          {categoryItems.map((item) => {
            const count = products.filter((product) => product.category === item).length;
            const { Icon, tone } = getCategoryAppearance(item);
            return (
              <motion.button
                key={item}
                type="button"
                onClick={() => onSelectCategory(item)}
                className={`sn-storefront-category is-${tone}`}
                initial={reducedMotion ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: reducedMotion ? 0.01 : 0.32, delay: reducedMotion ? 0 : Math.min(categories.indexOf(item) * 0.04, 0.24) }}
              >
                <span className="sn-storefront-category__icon"><Icon className="h-5 w-5" aria-hidden="true" /></span>
                <span className="sn-storefront-category__details">
                  <strong>{item}</strong>
                  <small>{count} {t('productos')}</small>
                </span>
                <ArrowRight className="sn-storefront-category__arrow h-4 w-4" aria-hidden="true" />
              </motion.button>
            );
          })}
          {categoryItems.length === 0 && <p className="text-sm text-[var(--app-muted)]">{t('Aún no hay categorías disponibles.')}</p>}
          </div>
          <button
            type="button"
            className="sn-storefront-categories__control"
            aria-label={t('Siguiente categoría')}
            disabled={!categoryScroll.right}
            onClick={() => categoryTrackRef.current?.scrollBy({ left: 320, behavior: reducedMotion ? 'auto' : 'smooth' })}
          >
            <ChevronRight className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </section>

      <section id="productos-destacados" className="sn-storefront-featured" aria-labelledby="sn-storefront-featured-title">
        <div className="sn-storefront-section-heading">
          <div>
            <p className="sn-storefront-eyebrow sn-storefront-eyebrow--surface">{t('Selección del equipo StockNova')}</p>
            <h2 id="sn-storefront-featured-title">{t('Productos destacados')}</h2>
            <p>{t('Productos seleccionados por el equipo y disponibles para consulta.')}</p>
          </div>
          <button type="button" onClick={onOpenCatalog} className="sn-storefront-text-link">
            {t('Ver todo el catálogo')} <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {featuredProducts.length > 0 ? (
          <div className="sn-storefront-featured__grid">
            {featuredProducts.slice(0, 3).map((product, index) => {
              const isLead = index === 0 && featuredProducts.length >= 3;
              const isSupporting = index > 0 && featuredProducts.length >= 3;
              const facts = [
                { label: t('Marca'), value: product.supplier },
                ...getFeaturedSpecifications(product, isLead ? 6 : isSupporting ? 1 : 3)
                  .map(([label, value]) => ({ label, value })),
                !isSupporting && product.presentation ? { label: t('Presentación'), value: product.presentation } : undefined,
                !isSupporting && product.warranty ? { label: t('Garantía'), value: product.warranty } : undefined,
              ].filter((fact): fact is { label: string; value: string } => Boolean(fact?.value.trim()));
              return (
                <motion.article
                  key={product.id}
                  className={`sn-storefront-featured-card ${isLead ? 'is-lead' : ''} ${isSupporting ? 'is-supporting' : ''}`}
                  initial={reducedMotion ? false : { opacity: 0, y: 18 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: reducedMotion ? 0.01 : 0.38, delay: reducedMotion ? 0 : index * 0.08 }}
                >
                  <button
                    type="button"
                    className="sn-storefront-featured-card__image"
                    onClick={() => onOpenProduct(product)}
                    aria-label={`${t('Ver detalles de')} ${product.name}`}
                  >
                    <ProductArtwork
                      sku={product.sku}
                      name={product.name}
                      category={product.category}
                      imageUrl={product.imageUrl}
                      loading="lazy"
                    />
                  </button>
                  <div className="sn-storefront-featured-card__content">
                    <span className="sn-storefront-featured-card__label">{t('Destacado')}</span>
                    <p className="sn-storefront-featured-card__category">{product.category}</p>
                    <h3>{product.name}</h3>
                    {product.description?.trim() && (
                      <div className="sn-storefront-featured-card__description">
                        <span>{t('Descripción y uso')}</span>
                        <p>{product.description}</p>
                      </div>
                    )}
                    {facts.length > 0 && (
                      <section className="sn-storefront-featured-card__facts-section" aria-label={t('Información del producto')}>
                        <h4>{t('Información del producto')}</h4>
                        <dl className="sn-storefront-featured-card__facts">
                          {facts.map((fact) => (
                            <div key={`${fact.label}-${fact.value}`}>
                              <dt>{fact.label}</dt>
                              <dd>{fact.value}</dd>
                            </div>
                          ))}
                        </dl>
                      </section>
                    )}
                    <span className="sn-storefront-featured-card__price">{formatCOP(getDiscountedPrice(product))}</span>
                    <button type="button" onClick={() => onOpenProduct(product)}>
                      {t('Ver producto')} <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </motion.article>
              );
            })}
          </div>
        ) : (
          <div className="sn-storefront-featured__empty">
            <p>{t('Todavía no hay productos destacados.')}</p>
          </div>
        )}
      </section>

      {availableProducts.length > 0 && (
        <section className="sn-storefront-marquee-section" aria-labelledby="sn-storefront-marquee-title">
          <div className="sn-storefront-section-heading">
            <div>
              <p className="sn-storefront-eyebrow sn-storefront-eyebrow--surface">{t('Productos disponibles')}</p>
              <h2 id="sn-storefront-marquee-title">{t('Descubre el catálogo')}</h2>
            </div>
            {!reducedMotion && availableProducts.length > 1 && (
              <button
                type="button"
                className="sn-storefront-motion-toggle"
                onClick={() => setMarqueePaused((paused) => !paused)}
                aria-pressed={marqueePaused}
              >
                {marqueePaused ? <Play className="h-4 w-4" aria-hidden="true" /> : <Pause className="h-4 w-4" aria-hidden="true" />}
                {marqueePaused ? t('Reanudar animación') : t('Pausar animación')}
              </button>
            )}
          </div>
          <div
            className={`sn-storefront-marquee-window ${marqueePaused ? 'is-paused' : ''} ${reducedMotion ? 'is-reduced-motion' : ''}`}
          >
            <div className={`sn-storefront-marquee-track ${availableProducts.length > 1 ? 'has-motion' : ''}`}>
              <div className="sn-storefront-marquee-group">
                {availableProducts.map((product) => (
                  <ProductMarqueeCard key={product.id} product={product} onOpenProduct={onOpenProduct} />
                ))}
              </div>
              {availableProducts.length > 1 && (
                <div className="sn-storefront-marquee-group" aria-hidden="true">
                  {availableProducts.map((product) => (
                    <ProductMarqueeCard key={`clone-${product.id}`} product={product} decorative />
                  ))}
                </div>
              )}
            </div>
          </div>
          <p className="sn-storefront-marquee-hint">
            {reducedMotion
              ? t('Desliza para explorar los productos.')
              : t('Pasa el cursor o usa el teclado para pausar. En pantallas táctiles, desliza para explorar.')}
          </p>
        </section>
      )}
    </>
  );
}
