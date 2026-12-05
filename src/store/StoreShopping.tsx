import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, Package } from 'lucide-react';
import { Link, useLocation, useNavigate, useParams, type To } from 'react-router-dom';
import {
  prepareTestPayment, quoteCart, readAddresses, readOrders, readPayments, readPrescriptionOptions, removeAddress, saveAddress, storeTestPayments,
} from './data';
import { isUuid, storeMoney, type CartLine, type StoreAddress, type StoreCustomer, type StoreOrder, type StoreProduct, type StoreQuote } from './types';
import { useStoreQuery } from './use-store-query';

export function StoreLoadError({ retry }: { retry: () => void }) {
  return <section className="store-panel" role="alert"><h2>Couldn’t load this page</h2>
    <p>Check your connection and try again.</p>
    <button type="button" className="button button-secondary" onClick={retry}>Try again</button>
  </section>;
}

export function StorePageTitle({ title, children }: { title: string; children?: ReactNode }) {
  return <header className="store-page-heading"><h1>{title}</h1>{children}</header>;
}

export function CustomerAccount({ customer, workspaceLinks }: { customer: StoreCustomer; workspaceLinks: ReactNode }) {
  return <>
    <StorePageTitle title={`Welcome, ${customer.name}`}><p>Manage your personal Ayuzee purchases.</p></StorePageTitle>
    <div className="store-account-grid">
      {[['orders', 'My orders'], ['cart', 'My cart'], ['wishlist', 'Wishlist'], ['account/addresses', 'Delivery addresses'], ['account/payments', 'Purchase payments']]
        .map(([path, label]) => <Link className="store-panel store-account-link" key={path} to={`/store/${path}`}>
          {label} <ArrowRight size={18} aria-hidden="true" />
        </Link>)}
      {workspaceLinks}
    </div>
  </>;
}

export function AddressManager({ customer }: { customer: StoreCustomer }) {
  const state = useStoreQuery(customer.id, readAddresses);
  const [addresses, setAddresses] = useState<StoreAddress[]>();
  const [editing, setEditing] = useState<StoreAddress | null>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function run(operation: () => Promise<StoreAddress[]>) {
    if (busy) return;
    setBusy(true);
    setError('');
    try { setAddresses(await operation()); setEditing(undefined); }
    catch (err) { setError(err instanceof Error ? err.message : 'The address could not be saved.'); }
    finally { setBusy(false); }
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input = new FormData(event.currentTarget);
    const value = (field: string) => String(input.get(field) ?? '').trim();
    void run(() => saveAddress({
      recipientName: value('recipientName'), phone: value('phone'), line1: value('line1'), line2: value('line2'),
      city: value('city'), state: value('state'), postalCode: value('postalCode'), country: 'IN',
      isDefault: input.has('isDefault'),
    }, editing?.id));
  }
  const list = addresses ?? state.data;
  return <>
    <StorePageTitle title="Delivery addresses" />
    {state.loading && <p role="status">Loading addresses…</p>}
    {state.error && <StoreLoadError retry={state.retry} />}
    {list?.length === 0 && <p>No saved addresses.</p>}
    {(list ?? []).map(address => <section key={address.id} className="store-panel store-address">
      <div><h2>{address.recipientName}{address.isDefault && <small>Default</small>}</h2>
        <p>{[address.line1, address.line2, address.city, address.state, address.postalCode].filter(Boolean).join(', ')}</p>
        <p>{address.phone}</p></div>
      <div className="store-action-row">
        <button className="button button-secondary" onClick={() => { setEditing(address); setError(''); }} disabled={busy}>Edit</button>
        <button type="button" className="store-text-button" disabled={busy} onClick={() => {
          if (window.confirm('Remove this saved address?')) void run(() => removeAddress(address.id));
        }}>Remove</button>
      </div>
    </section>)}
    {error && <p className="form-error" role="alert">{error}</p>}
    {editing === undefined ? <button className="button button-primary" onClick={() => setEditing(null)} disabled={busy}>Add address</button> :
      <form key={editing?.id ?? 'new'} className="store-panel store-form store-form-panel" onSubmit={submit} aria-busy={busy}>
        <h2>{editing ? 'Edit delivery address' : 'New delivery address'}</h2>
        <label>Recipient name<input name="recipientName" autoComplete="name" defaultValue={editing?.recipientName} required maxLength={120} /></label>
        <label>Phone<input name="phone" type="tel" autoComplete="tel" defaultValue={editing?.phone} required maxLength={24} /></label>
        <label>Address line 1<input name="line1" autoComplete="address-line1" defaultValue={editing?.line1} required maxLength={200} /></label>
        <label>Address line 2<input name="line2" autoComplete="address-line2" defaultValue={editing?.line2} maxLength={200} /></label>
        <label>City<input name="city" autoComplete="address-level2" defaultValue={editing?.city} required maxLength={120} /></label>
        <label>State<input name="state" autoComplete="address-level1" defaultValue={editing?.state} required maxLength={120} /></label>
        <label>PIN code<input name="postalCode" autoComplete="postal-code" defaultValue={editing?.postalCode} inputMode="numeric" pattern="[0-9]{6}" required /></label>
        <label className="store-checkbox"><input name="isDefault" type="checkbox" defaultChecked={editing?.isDefault ?? !list?.length} /> Set as default</label>
        <div className="store-action-row">
          <button className="button button-primary" disabled={busy}>{busy ? 'Saving…' : 'Save address'}</button>
          <button type="button" className="button button-secondary" disabled={busy} onClick={() => setEditing(undefined)}>Cancel</button>
        </div>
      </form>}
  </>;
}

export function Checkout({ customer, lines, cartTo }: { customer: StoreCustomer; lines: CartLine[]; cartTo: To }) {
  const addresses = useStoreQuery(customer.id, readAddresses);
  const [addressId, setAddressId] = useState('');
  const [reviewed, setReviewed] = useState<{ quote: StoreQuote; key: string; cartVersion: string }>();
  const cartVersion = JSON.stringify(lines.map(line => [line.variantId, line.quantity, line.product?.priceMinor, line.product?.available]));
  const quote = reviewed?.cartVersion === cartVersion ? reviewed.quote : undefined;
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [startingPayment, setStartingPayment] = useState(false);
  const chosen = addressId || addresses.data?.find(address => address.isDefault)?.id || addresses.data?.[0]?.id;
  async function review(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!chosen || busy || startingPayment) return;
    setBusy(true);
    setError('');
    try {
      const next = await quoteCart(chosen);
      const key = reviewed && next.quoteToken === reviewed.quote.quoteToken ? reviewed.key : crypto.randomUUID();
      setReviewed({ quote: next, key, cartVersion });
    }
    catch (err) {
      setReviewed(undefined);
      setError(err instanceof Error ? err.message : 'Checkout could not be reviewed.');
    }
    finally { setBusy(false); }
  }
  const canReview = lines.length > 0 && lines.every(line => line.product?.available && !line.product.restricted);
  return <>
    <Link to={cartTo} className="store-back-to-cart"><ArrowLeft size={17} aria-hidden="true" /> Back to cart</Link>
    <StorePageTitle title="Checkout"><p>Review your cart and delivery address before payment.</p></StorePageTitle>
    <ol className="store-steps"><li>Cart</li><li>Delivery</li><li>Review</li><li>Payment</li></ol>
    <div className="store-checkout-grid">
      <form className="store-panel store-form" onSubmit={review} aria-busy={busy || startingPayment}>
        <h2>Delivery address</h2>
        {addresses.loading && <p role="status">Loading saved addresses…</p>}
        {addresses.error && <StoreLoadError retry={addresses.retry} />}
        {!!addresses.data?.length && <label>Ship to<select value={chosen} onChange={event => { setAddressId(event.target.value); setReviewed(undefined); }} disabled={busy || startingPayment}>
          {addresses.data.map(address => <option key={address.id} value={address.id}>
            {address.recipientName} · {address.line1}, {address.city} {address.postalCode}
          </option>)}
        </select></label>}
        <Link to="/store/account/addresses">{addresses.data?.length ? 'Manage addresses' : 'Add a delivery address'}</Link>
        {!canReview && <p>Review the products in your cart before continuing. <Link to={cartTo}>Open cart</Link></p>}
        <button className="button button-primary" disabled={!chosen || !canReview || busy || startingPayment}>
          {busy ? 'Checking…' : 'Check delivery and review totals'}
        </button>
        {error && <p className="form-error" role="alert">{error}</p>}
        {quote && !quote.available && <p role="status">{quote.reason ?? 'Checkout is currently unavailable for this address.'}</p>}
      </form>
      <section className="store-panel">
        <h2>Order review</h2>
        <ul className="store-order-lines">{lines.map(line => <li key={line.variantId}>
          <span>{line.product?.name ?? 'Unavailable product'} · {line.product?.packSize} × {line.quantity}</span>
          {line.product && <strong>{storeMoney(line.product.priceMinor * line.quantity, line.product.currency)}</strong>}
        </li>)}</ul>
        {quote?.available && quote.totalMinor !== undefined && <dl className="store-receipt">
          <dt>Merchandise</dt><dd>{storeMoney(quote.subtotalMinor ?? 0, quote.currency)}</dd>
          <dt>Delivery</dt><dd>{storeMoney(quote.deliveryMinor ?? 0, quote.currency)}</dd>
          <dt>Total</dt><dd>{storeMoney(quote.totalMinor, quote.currency)}</dd>
        </dl>}
        {/* While preparing payment, the server's hold can make the current cart look unavailable. */}
        {storeTestPayments && (canReview || startingPayment) && chosen && quote?.available && quote.quoteToken && reviewed
          ? <TestPaymentButton disabled={busy} onBusyChange={setStartingPayment} request={{
            action: 'start', addressId: chosen, idempotencyKey: reviewed.key, quoteToken: quote.quoteToken,
          }} />
          : <p>Online payments will become available after payment and fulfilment setup.</p>}
      </section>
    </div>
  </>;
}

const orderDate = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'Asia/Kolkata' });
const orderStatus = (status: string) => status.replaceAll('_', ' ').replace(/^\w/, value => value.toUpperCase());

function TestPaymentButton({ request, disabled, onBusyChange }: {
  request: Parameters<typeof prepareTestPayment>[0]; disabled?: boolean; onBusyChange?: (value: boolean) => void;
}) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef<AbortController>();
  useEffect(() => () => pending.current?.abort(), []);
  async function continuePayment() {
    if (pending.current) return;
    const operation = new AbortController();
    pending.current = operation;
    setBusy(true);
    onBusyChange?.(true);
    setError('');
    try {
      const { orderId, url } = await prepareTestPayment(request, operation.signal);
      if (operation.signal.aborted) return;
      if (url) window.location.assign(url);
      else if (request.action === 'resume') window.location.replace(`/store/orders/${orderId}/confirmation`);
      else navigate(`/store/orders/${orderId}/confirmation`);
    } catch (err) {
      if (operation.signal.aborted) return;
      setError(err instanceof Error ? err.message : 'Test checkout could not continue.');
      pending.current = undefined;
      setBusy(false);
      onBusyChange?.(false);
    }
  }
  return <>
    <p>Razorpay test mode. Use sandbox payment details.</p>
    <button type="button" className="button button-primary" disabled={disabled || busy} onClick={continuePayment}>
      {busy ? 'Preparing test payment…' : request.action === 'resume' ? 'Resume test payment' : 'Continue to test payment'}
    </button>
    {error && <p className="form-error" role="alert">{error} <Link to="/store/orders">View orders</Link></p>}
  </>;
}

export function OrderHistory({ customer, details = false, confirmation = false, workspaceLinks }: {
  customer: StoreCustomer; details?: boolean; confirmation?: boolean; workspaceLinks?: ReactNode;
}) {
  const { orderId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const id = details && orderId ? orderId : undefined;
  const invalid = details && (!id || !isUuid(id));
  const state = useStoreQuery(invalid ? undefined : `${customer.id}/${id ?? ''}`, signal => readOrders(signal, id));
  const currentOrder = state.data?.[0];
  const showPayment = confirmation && currentOrder?.status === 'confirmed';
  const paymentState = useStoreQuery(showPayment ? `${customer.id}/${id}` : undefined, readPayments);
  useEffect(() => {
    if (confirmation && location.search) void navigate(location.pathname, { replace: true });
  }, [confirmation, location.pathname, location.search, navigate]);
  if (state.error) return <StoreLoadError retry={state.retry} />;
  if (state.loading) return <p role="status">Loading orders…</p>;
  const orders = state.data ?? [];
  const title = showPayment ? 'Order confirmed' : details ? 'Order details' : 'My orders';
  const payment = paymentState.data?.find(item => item.orderId === id && item.status === 'verified');
  return <>
    <StorePageTitle title={title} />
    {(invalid || !orders.length) && <section className="store-panel store-empty"><Package size={26} aria-hidden="true" />
      <h2>{details ? 'This order is unavailable' : 'No orders yet'}</h2>
      <Link className="button button-secondary" to={details ? '/store/orders' : '/store/products'}>{details ? 'Back to orders' : 'Browse products'}</Link>
    </section>}
    {orders.length > 0 && <div className="store-order-list">{orders.map(order => <OrderSummary key={order.id} order={order} details={details} />)}</div>}
    {showPayment && <section className="store-panel">
      <h2>Payment verified</h2>
      {paymentState.loading && <p role="status">Loading payment reference…</p>}
      {payment && <dl className="store-receipt">
        <dt>Amount paid</dt><dd>{storeMoney(payment.amountMinor, payment.currency)}</dd>
        <dt>Payment reference</dt><dd>{payment.reference}</dd>
      </dl>}
      {paymentState.error && <button className="store-text-button" type="button" onClick={paymentState.retry}>Reload payment reference</button>}
      <div className="store-action-row">
        <Link to={`/store/orders/${id}`}>View order</Link>
        <Link to="/store/products">Continue shopping</Link>
        {workspaceLinks}
      </div>
    </section>}
    {details && currentOrder?.status === 'pending_payment' && <>
      <p>Order status updates after payment verification.</p>
      {storeTestPayments && currentOrder.expiresAt && Date.parse(currentOrder.expiresAt) > Date.now()
        && <TestPaymentButton request={{ action: 'resume', orderId: currentOrder.id }} />}
      <button type="button" className="button button-secondary" onClick={state.retry}>Refresh order status</button>
    </>}
  </>;
}

export function PurchasePayments({ customer }: { customer: StoreCustomer }) {
  const state = useStoreQuery(customer.id, readPayments);
  return <>
    <StorePageTitle title="Purchase payments" />
    {state.loading && <p role="status">Loading purchase payments…</p>}
    {state.error && <StoreLoadError retry={state.retry} />}
    {state.data?.length === 0 && <section className="store-panel"><h2>No purchase payments yet</h2>
      <p>Your store payment activity will appear here.</p></section>}
    <div className="store-order-list">{state.data?.map(payment => <article className="store-panel" key={payment.id}>
      <div className="store-split"><h2>{storeMoney(payment.amountMinor, payment.currency)}</h2>
        <span className="store-status">{orderStatus(payment.status)}</span></div>
      <p>{orderDate.format(new Date(payment.createdAt))} · Reference {payment.reference}</p>
      <Link to={`/store/orders/${payment.orderId}`}>View order</Link>
    </article>)}</div>
  </>;
}

function OrderSummary({ order, details }: { order: StoreOrder; details: boolean }) {
  return <article className="store-panel">
    <div className="store-split"><h2>{details ? order.reference : <Link to={`/store/orders/${order.id}`}>{order.reference}</Link>}</h2>
      <span className="store-status">{orderStatus(order.status)}</span></div>
    <p>{orderDate.format(new Date(order.createdAt))} · {storeMoney(order.totalMinor, order.currency)}</p>
    {details && <><ul className="store-order-lines">{order.items.map(item => <li key={item.id}>
      <span>{item.name} · {item.packSize} × {item.quantity}</span><strong>{storeMoney(item.priceMinor * item.quantity, order.currency)}</strong>
    </li>)}</ul>
      {order.address && <section><h3>Delivery address</h3><p>{order.address.recipientName} · {order.address.line1}, {order.address.city} {order.address.postalCode}</p></section>}
    </>}
  </article>;
}

export function PrescriptionShopping({ accountId, onAdd, pendingVariantId, cartBusy }: {
  accountId: string;
  onAdd: (product: StoreProduct) => void;
  pendingVariantId?: string;
  cartBusy: boolean;
}) {
  const state = useStoreQuery(accountId, readPrescriptionOptions);
  return <>
    <StorePageTitle title="Prescription shopping">
      <p>See catalogue items matched to medicines in your released prescriptions.</p>
    </StorePageTitle>
    {state.error && <StoreLoadError retry={state.retry} />}
    {state.loading && <p role="status">Loading your prescription matches…</p>}
    {state.data?.length === 0 && <section className="store-panel"><h2>No eligible prescription items</h2>
      <p>Your latest released prescriptions can be reviewed in your patient workspace.</p></section>}
    <div className="store-order-list">{state.data?.map(item => <article className="store-panel" key={item.id}>
      <h2>{item.medicine}</h2>
      <p>{item.reference} · {orderDate.format(new Date(item.issuedAt))}</p>
      {!item.products.length && <p>No reviewed catalogue match is available.</p>}
      <ul className="store-order-lines">{item.products.map(product => <li key={product.variantId}>
        <Link to={`/store/products/${product.slug}?sku=${product.variantId}`}>{product.name} · {product.packSize}</Link>
        {product.restricted ? <span>Purchase verification required</span> : product.available
          ? <button className="button button-primary" type="button" disabled={cartBusy}
              onClick={() => onAdd(product)} aria-label={pendingVariantId === product.variantId ? undefined : `Add ${product.name} to cart`}>
              {pendingVariantId === product.variantId ? 'Adding…' : 'Add to cart'}
            </button>
          : <span>Unavailable</span>}
      </li>)}</ul>
    </article>)}</div>
    <p>Checkout for products that require prescription verification is currently unavailable.</p>
    <Link className="button button-secondary" to="/workspace/patient/prescriptions">Open my prescriptions</Link>
  </>;
}
