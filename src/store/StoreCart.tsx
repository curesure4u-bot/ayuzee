import { useEffect, useId, useRef, useState, type MouseEvent, type RefObject } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, ChevronDown, CircleAlert, Minus, Package, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { Link, type To } from 'react-router-dom';
import { maxQuantity, storeMoney, type CartLine, type StoreProduct } from './types';
import './cart.css';

export interface CartViewProps {
  lines: CartLine[];
  loading: boolean;
  busy: boolean;
  onQuantity: (id: string, quantity: number) => void;
  problem?: string;
  onRetry?: () => void;
  added?: { variantId: string; name: string };
  currency?: string;
  loadError?: boolean;
}

type CartEstimate = { amount: number | null; currency: string };
type CartReturnState = { storeCartScrollY: number };

function validCurrency(value: string) {
  return /^[A-Z]{3}$/.test(value);
}

function lineAmount(line: CartLine) {
  if (!line.product || !validCurrency(line.product.currency) || !Number.isSafeInteger(line.product.priceMinor) || line.product.priceMinor < 0
    || !Number.isSafeInteger(line.quantity) || line.quantity < 1) return null;
  const amount = line.product.priceMinor * line.quantity;
  return Number.isSafeInteger(amount) ? amount : null;
}

function estimateCart({ lines, currency }: CartViewProps): CartEstimate {
  const unit = currency ?? lines.find(line => line.product)?.product?.currency ?? 'INR';
  let total = 0;
  for (const line of lines) {
    const amount = lineAmount(line);
    if (amount === null || unit !== line.product?.currency) return { amount: null, currency: unit };
    total += amount;
  }
  return { amount: validCurrency(unit) && Number.isSafeInteger(total) ? total : null, currency: unit };
}

function checkoutBlock(cart: CartViewProps, estimate: CartEstimate) {
  if (cart.loadError) return 'Reload your cart before continuing.';
  if (cart.loading) return 'Wait for your cart to load.';
  if (cart.busy) return 'Wait for the current cart update.';
  if (cart.lines.some(line => !orderable(line.product))) return 'Remove unavailable or restricted items to continue.';
  if (estimate.amount === null) return 'Current pricing is unavailable.';
  return undefined;
}

function orderable(product: StoreProduct | null) {
  return !!product?.available && !product.restricted && (!product.purchaseEligibility || product.purchaseEligibility === 'general_sale');
}

function productTo(product: StoreProduct) {
  return { pathname: `/store/products/${encodeURIComponent(product.slug)}`, search: new URLSearchParams({ sku: product.variantId }).toString() };
}

function closingLink(onClose?: () => void) {
  return (event: MouseEvent<HTMLAnchorElement>) => {
    if (!event.defaultPrevented && !event.button && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) onClose?.();
  };
}

function CartThumbnail({ product, onNavigate }: { product: StoreProduct | null; onNavigate?: () => void }) {
  const source = product?.image && /^\/(?:images|assets)\/[a-z0-9_-]+(?:\/[a-z0-9_-]+)*\.(?:avif|jpe?g|png|webp)$/iu.test(product.image)
    ? product.image : undefined;
  const media = <>
    <Package size={27} strokeWidth={1.45} aria-hidden="true" />
    {source && <img key={source} src={source} width={88} height={88} alt="" decoding="async" loading="lazy"
      onError={event => { event.currentTarget.hidden = true; }} />}
  </>;
  return product ? <Link className="cart-thumbnail" to={productTo(product)} tabIndex={-1} aria-label={`View ${product.name}`} onClick={closingLink(onNavigate)}>{media}</Link>
    : <span className="cart-thumbnail" aria-hidden="true">{media}</span>;
}

function CartQuantityStepper({ line, name, disabled, change }: {
  line: CartLine; name: string; disabled: boolean; change: (value: number) => void;
}) {
  const { quantity, product } = line;
  return <div className="cart-line-actions">
    <div className="cart-stepper" role="group" aria-label={`Quantity for ${name}`}>
      <button type="button" aria-label={`Decrease quantity for ${name}`} disabled={disabled || quantity <= 1} onClick={() => change(quantity - 1)}>
        <Minus size={17} aria-hidden="true" />
      </button>
      <span>{quantity}</span>
      <button type="button" aria-label={`Increase quantity for ${name}`} disabled={disabled || quantity >= maxQuantity || !orderable(product)}
        onClick={() => change(quantity + 1)}><Plus size={17} aria-hidden="true" /></button>
    </div>
    <button type="button" className="cart-remove" aria-label={`Remove ${name} from cart`} disabled={disabled} onClick={() => change(0)}>
      <Trash2 size={15} aria-hidden="true" />Remove
    </button>
  </div>;
}

function CartItems({ cart, onNavigate }: { cart: CartViewProps; onNavigate?: () => void }) {
  const list = useRef<HTMLUListElement>(null);
  const [requested, setRequested] = useState<{ id: string; quantity: number; hadFocus: boolean }>();
  useEffect(() => {
    if (cart.busy || !requested) return;
    if (requested.hadFocus && requested.quantity === 0 && document.activeElement === document.body
      && !cart.lines.some(line => line.variantId === requested.id)) {
      list.current?.querySelector<HTMLElement>('button:not(:disabled)')?.focus({ preventScroll: true });
    }
    setRequested(undefined);
  }, [cart.busy, cart.lines, requested]);
  return <ul className="cart-items" role="list" aria-label="Cart items" aria-busy={cart.busy} ref={list}>
    {cart.lines.map(line => {
      const { product, variantId } = line;
      const name = product?.name ?? (cart.loading ? 'Loading product details…' : 'Unavailable item');
      const amount = lineAmount(line);
      const pending = cart.busy && requested?.id === variantId;
      const selected = !cart.problem && !cart.loadError && !cart.loading && cart.added?.variantId === variantId;
      const status = product?.purchaseEligibility === 'prescription_required' ? 'Prescription verification required'
        : product?.restricted || product?.purchaseEligibility === 'manual_verification' ? 'Purchase verification required'
          : !orderable(product) && (!cart.loading || !!product) ? 'Unavailable for checkout' : undefined;
      return <li className="cart-product-row" key={variantId} data-added={selected || undefined} data-updating={pending || undefined}
        data-removing={pending && requested.quantity === 0 || undefined}>
        <CartThumbnail product={product} onNavigate={onNavigate} />
        <div className="cart-line-main">
          <h3>{product ? <Link to={productTo(product)} onClick={closingLink(onNavigate)}>{name}</Link> : name}</h3>
          {product && [product.brand || product.manufacturer, product.packSize].some(Boolean) &&
            <p>{[product.brand || product.manufacturer, product.packSize].filter(Boolean).join(' · ')}</p>}
          {amount !== null && product && <p>{storeMoney(product.priceMinor, product.currency)} each</p>}
          {status && <p className="cart-line-restriction">{status}</p>}
          {line.quantity >= maxQuantity && orderable(product) && <p className="cart-line-restriction">Quantity limit reached</p>}
          <CartQuantityStepper line={line} name={name} disabled={cart.busy || cart.loading || !!cart.loadError} change={quantity => {
            setRequested({ id: variantId, quantity, hadFocus: !!list.current?.contains(document.activeElement) });
            cart.onQuantity(variantId, quantity);
          }} />
        </div>
        <div className="cart-line-total"><span>Line total</span><strong>{amount === null || !product ? '—' : storeMoney(amount, product.currency)}</strong></div>
      </li>;
    })}
  </ul>;
}

function CartNotice({ cart }: { cart: CartViewProps }) {
  if (cart.loadError || cart.problem) return <div className="cart-notice cart-notice-error" role="alert">
    <CircleAlert size={19} aria-hidden="true" /><div><p>{cart.problem ?? 'Couldn’t load your cart.'}</p>
      {cart.onRetry && <button className="cart-text-button" type="button" disabled={cart.loading || cart.busy} onClick={cart.onRetry}>Try again</button>}
    </div>
  </div>;
  if (cart.loading || !cart.added) return null;
  const added = cart.lines.find(line => line.variantId === cart.added?.variantId);
  if (!added) return null;
  return <div className="cart-notice cart-notice-success" role="status">
    <CheckCircle2 size={19} aria-hidden="true" /><p><strong>{cart.added.name}</strong> added to your cart. <span>Quantity {added.quantity}.</span></p>
  </div>;
}

function CartLoading() {
  return <div className="cart-loading" role="status"><p>Loading your cart…</p>
    {[0, 1].map(row => <div className="cart-loading-row" key={row} aria-hidden="true">
      <span className="skeleton" /><span className="skeleton" />
    </div>)}
  </div>;
}

function CartBreakdown({ cart, estimate, scrollable = false }: { cart: CartViewProps; estimate: CartEstimate; scrollable?: boolean }) {
  const total = estimate.amount === null ? '—' : storeMoney(estimate.amount, estimate.currency);
  return <div className="cart-breakdown">
    <dl className="cart-breakdown-lines" aria-label="Items in order summary" tabIndex={scrollable ? 0 : undefined}>
      {cart.lines.map(line => {
        const amount = lineAmount(line);
        return <div key={line.variantId}><dt>{line.product?.name ?? 'Unavailable item'} <span>× {line.quantity}</span></dt>
          <dd>{amount === null || !line.product ? '—' : storeMoney(amount, line.product.currency)}</dd></div>;
      })}
    </dl>
    <dl className="cart-breakdown-totals">
      <div><dt>Merchandise subtotal</dt><dd>{total}</dd></div>
      <div><dt>Delivery</dt><dd>Calculated at checkout</dd></div>
    </dl>
  </div>;
}

function CartCheckout({ cart, estimate, to, onNavigate }: { cart: CartViewProps; estimate: CartEstimate; to: To; onNavigate?: () => void }) {
  const reason = checkoutBlock(cart, estimate);
  const reasonId = useId();
  return <>
    {reason ? <button type="button" className="button button-primary cart-checkout-action" disabled aria-describedby={reasonId}>
      Proceed to Checkout <ArrowRight size={19} aria-hidden="true" />
    </button> : <Link className="button button-primary cart-checkout-action" to={to} onClick={closingLink(onNavigate)}>
      Proceed to Checkout <ArrowRight size={19} aria-hidden="true" />
    </Link>}
    {reason ? <p id={reasonId} className="cart-checkout-note">{reason}</p>
      : <p className="cart-checkout-note">Delivery and availability are checked at checkout.</p>}
  </>;
}

function CartCount({ lines }: { lines: CartLine[] }) {
  const count = lines.reduce((sum, line) => sum + line.quantity, 0);
  return <span className="cart-count" aria-live="polite">{count} {count === 1 ? 'item' : 'items'}</span>;
}

function hasDisplayableLines(cart: CartViewProps) {
  return cart.lines.length > 0 && (!cart.loading || cart.lines.some(line => line.product));
}

function useEmptyCartFocus(cart: CartViewProps, action: RefObject<HTMLElement>, drawer?: RefObject<HTMLDialogElement>) {
  const wasPopulated = useRef(cart.lines.length > 0);
  const nowPopulated = cart.lines.length > 0;
  useEffect(() => {
    if (cart.loading || cart.loadError) return;
    if (wasPopulated.current && !nowPopulated && (!drawer || drawer.current?.open) && document.activeElement === document.body) {
      action.current?.focus({ preventScroll: true });
    }
    wasPopulated.current = nowPopulated;
  }, [action, cart.loading, cart.loadError, drawer, nowPopulated]);
}

export function StoreCartDrawer({ dialogRef, onClose, checkoutTo, cartTo, ...cart }: CartViewProps & {
  dialogRef: RefObject<HTMLDialogElement>;
  onClose: () => void;
  checkoutTo: To;
  cartTo: To;
}) {
  const id = useId();
  const [expanded, setExpanded] = useState(false);
  const body = useRef<HTMLDivElement>(null);
  const emptyAction = useRef<HTMLButtonElement>(null);
  const estimate = estimateCart(cart);
  const showLines = hasDisplayableLines(cart);
  useEmptyCartFocus(cart, emptyAction, dialogRef);

  useEffect(() => {
    const dialog = dialogRef.current;
    const resetSummary = () => setExpanded(false);
    dialog?.addEventListener('close', resetSummary);
    return () => dialog?.removeEventListener('close', resetSummary);
  }, [dialogRef]);

  useEffect(() => {
    if (!cart.added || cart.loading || cart.loadError || cart.problem || !window.requestAnimationFrame) return;
    const frame = window.requestAnimationFrame(() => {
      const region = body.current;
      const row = region?.querySelector<HTMLElement>('[data-added]');
      if (!dialogRef.current?.open || !region || !row) return;
      const panel = region.getBoundingClientRect();
      const item = row.getBoundingClientRect();
      if (item.top < panel.top || (item.bottom > panel.bottom && item.height <= panel.height)) {
        region.scrollTop += item.top - panel.top - 12;
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [cart.added, cart.loading, cart.loadError, cart.problem, dialogRef]);

  return <dialog ref={dialogRef} className="store-cart-drawer cart-overlay" aria-labelledby={`${id}-title`} aria-modal="true"
    onCancel={event => { event.preventDefault(); onClose(); }} onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <div className="cart-drawer-layout">
      <header className="cart-drawer-header">
        <span className="cart-header-icon" aria-hidden="true"><ShoppingBag size={22} /></span>
        <div className="cart-header-title"><h2 id={`${id}-title`}>My cart</h2><CartCount lines={cart.lines} /></div>
        <button type="button" className="cart-close" onClick={onClose} aria-label="Close cart"><X size={24} aria-hidden="true" /></button>
      </header>
      <div className="cart-drawer-body" ref={body}>
        <CartNotice cart={cart} />
        {cart.loading && !showLines ? <CartLoading /> : showLines ? <>
          <CartItems cart={cart} onNavigate={onClose} />
          <button className="cart-continue" type="button" onClick={onClose}><ArrowLeft size={17} aria-hidden="true" />Continue Shopping</button>
        </> : !cart.loadError && <div className="cart-empty">
          <span className="cart-empty-icon"><ShoppingBag size={31} aria-hidden="true" /></span>
          <h3>Your cart is empty</h3><p>Items you add will appear here.</p>
          <button type="button" className="button button-primary" ref={emptyAction} onClick={onClose}>Continue Shopping <ArrowRight size={17} aria-hidden="true" /></button>
        </div>}
        {cart.busy && <span role="status" className="visually-hidden">Updating your cart…</span>}
      </div>
      {showLines && <footer className="cart-drawer-footer">
        <button type="button" className="cart-estimated-toggle" aria-expanded={expanded} aria-controls={`${id}-summary`} onClick={() => setExpanded(value => !value)}>
          <span>Estimated total<ChevronDown size={18} aria-hidden="true" /></span>
          <strong aria-live="polite">{estimate.amount === null ? '—' : storeMoney(estimate.amount, estimate.currency)}</strong>
        </button>
        <div className="cart-drawer-summary" id={`${id}-summary`} data-expanded={expanded || undefined} aria-hidden={!expanded}>
          <div><div className="cart-drawer-summary-scroll" role="region" aria-labelledby={`${id}-summary-label`} tabIndex={expanded ? 0 : -1}>
            <h3 id={`${id}-summary-label`}>Order summary</h3><CartBreakdown cart={cart} estimate={estimate} />
          </div></div>
        </div>
        <CartCheckout cart={cart} estimate={estimate} to={checkoutTo} onNavigate={onClose} />
        <Link className="cart-view-all" to={cartTo} onClick={closingLink(onClose)}>View Full Cart <ArrowRight size={16} aria-hidden="true" /></Link>
      </footer>}
    </div>
  </dialog>;
}

export function ShoppingCartPage({ storeTo, checkoutTo, storeState, ...cart }: CartViewProps & {
  storeTo: To;
  checkoutTo: To;
  storeState?: CartReturnState;
}) {
  const estimate = estimateCart(cart);
  const showLines = hasDisplayableLines(cart);
  const emptyAction = useRef<HTMLAnchorElement>(null);
  useEmptyCartFocus(cart, emptyAction);
  return <div className="cart-page">
    <header className="cart-page-header">
      <Link className="cart-continue" to={storeTo} state={storeState}><ArrowLeft size={18} aria-hidden="true" />Back to Store</Link>
      <div><h1>Shopping Cart</h1><CartCount lines={cart.lines} /></div>
    </header>
    <CartNotice cart={cart} />
    {cart.loading && !showLines ? <CartLoading /> : showLines ? <div className="cart-page-columns">
      <section className="cart-page-products" aria-label="Shopping cart products"><CartItems cart={cart} />
        {cart.busy && <span role="status" className="visually-hidden">Updating your cart…</span>}
      </section>
      <section className="cart-page-summary" aria-label="Order summary">
        <h2>Order summary</h2>
        <CartBreakdown cart={cart} estimate={estimate} scrollable />
        <div className="cart-page-estimate"><span>Estimated total</span><strong aria-live="polite">{estimate.amount === null ? '—' : storeMoney(estimate.amount, estimate.currency)}</strong></div>
        <CartCheckout cart={cart} estimate={estimate} to={checkoutTo} />
        <Link className="cart-view-all" to={storeTo} state={storeState}>Continue Shopping <ArrowRight size={16} aria-hidden="true" /></Link>
      </section>
    </div> : !cart.loadError && <section className="cart-empty cart-empty-page">
      <span className="cart-empty-icon"><ShoppingBag size={31} aria-hidden="true" /></span>
      <h2>Your cart is empty</h2><p>Items you add will appear here.</p>
      <Link className="button button-primary" to={storeTo} state={storeState} ref={emptyAction}>Continue Shopping <ArrowRight size={17} aria-hidden="true" /></Link>
    </section>}
  </div>;
}
