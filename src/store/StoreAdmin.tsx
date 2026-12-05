import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import { StoreLoadError, StorePageTitle } from './StoreShopping';
import { storeMoney, type StoreOrder } from './types';
import { useStoreQuery } from './use-store-query';

interface AdminOverview {
  capabilities: { catalogue: boolean; orders: boolean };
  products: { id: string; name: string; slug: string; publicationStatus: string; reviewStatus: string }[];
  variants: { id: string; productId: string; sku: string; packSize: string; priceMinor: number; active: boolean }[];
  warehouses: { id: string; name: string }[];
  batches: { id: string; variantId: string; warehouseId: string; batchNumber: string; expiresOn: string; status: string; onHand: number; reserved: number; committed: number }[];
  orders: StoreOrder[];
}

function AdminForm({ title, busy, submit, children }: {
  title: string; busy: boolean; submit: (data: FormData) => Promise<boolean>; children: ReactNode;
}) {
  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (await submit(new FormData(form))) form.reset();
  }
  return <details className="store-panel store-admin-disclosure">
    <summary>{title}</summary>
    <form className="store-form" onSubmit={send}><fieldset disabled={busy}>
      {children}<button className="button button-primary">{busy ? 'Saving…' : 'Save'}</button>
    </fieldset></form>
  </details>;
}

function values(data: FormData) {
  return Object.fromEntries([...data].map(([key, value]) => [key, String(value).trim()]));
}

export type StoreAdminRequest = <T>(operation: string, args: Record<string, unknown>, signal?: AbortSignal) => Promise<T>;

export function StoreAdmin({ accountId, request }: { accountId: string; request: StoreAdminRequest }) {
  const state = useStoreQuery(accountId, signal => request<AdminOverview>('admin_overview', {}, signal));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; issue: boolean }>();
  const lock = useRef(false);
  async function action(name: string, args: Record<string, unknown>) {
    if (lock.current) return false;
    lock.current = true;
    setBusy(true);
    setMessage(undefined);
    try {
      await request(name, args);
      setMessage({ text: 'Saved.', issue: false });
      state.retry();
      return true;
    } catch (err) {
      setMessage({ text: err instanceof Error ? err.message : 'The change could not be saved.', issue: true });
      return false;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  const data = state.data;
  return <>
    <StorePageTitle title="Store administration"><p>Catalogue, stock, and orders</p></StorePageTitle>
    {message && <p className={message.issue ? 'form-error' : 'store-feedback'} role={message.issue ? 'alert' : 'status'}>{message.text}</p>}
    {state.loading && <p role="status">Loading authorised store records…</p>}
    {state.error && <StoreLoadError retry={state.retry} />}
    {data?.capabilities.catalogue && <div className="store-admin-grid">
      <section className="store-panel" id="admin-commerce-products" tabIndex={-1}><h2>Products</h2>
        {!data.products.length && <p>No catalogue records.</p>}
        <ul className="store-order-lines">{data.products.map(product => <li key={product.id}>
          <div><strong>{product.name}</strong><p>{product.publicationStatus} · Review {product.reviewStatus}</p></div>
          {(product.publicationStatus === 'published' || product.reviewStatus === 'approved') && <button className="button button-secondary" disabled={busy}
            onClick={() => void action('admin_publish', { product_id: product.id, published: product.publicationStatus !== 'published' })}>
            {product.publicationStatus === 'published' ? 'Unpublish' : 'Publish'}
          </button>}
        </li>)}</ul>
      </section>
      <div className="store-admin-forms">
        <AdminForm title="Create a draft product" busy={busy} submit={data => action('admin_product_save', {
          product_id: null,
          details: { ...values(data), featured: data.has('featured') },
        })}>
          <label>Product name<input name="name" maxLength={180} required /></label>
          <label>Product slug<input name="slug" pattern="[a-z0-9]+(-[a-z0-9]+)*" maxLength={100} required /></label>
          <label>Approved product description<textarea name="description" required maxLength={10000} /></label>
          <label>Brand<input name="brand" required maxLength={120} /></label>
          <label>Manufacturer<input name="manufacturer" required maxLength={160} /></label>
          <label>Category<input name="category" required maxLength={120} /></label>
          <label>Formulation<input name="formulation" required maxLength={120} /></label>
          <label>Eligibility for review<select name="purchaseEligibility">
            <option value="pending">Pending classification</option><option value="general_sale">General sale</option>
            <option value="prescription_required">Prescription required</option><option value="manual_verification">Manual verification</option>
            <option value="restricted">Restricted online</option><option value="unavailable">Temporarily unavailable</option>
          </select></label>
          <label>Ingredients<textarea name="ingredients" maxLength={6000} /></label>
          <label>Usage and precautions<textarea name="precautions" maxLength={6000} /></label>
          <label>Approved image path<input name="image" placeholder="/images/product.jpg" maxLength={600} /></label>
          <label className="store-checkbox"><input type="checkbox" name="featured" /> Feature after publication</label>
        </AdminForm>
        {!!data.products.some(product => product.publicationStatus === 'draft') && <AdminForm title="Add a pack size or variant" busy={busy} submit={data => {
          const input = values(data);
          return action('admin_variant_save', { product_id: input.productId, variant_id: null,
            details: { sku: input.sku, packSize: input.packSize, priceMinor: Math.round(Number(input.price) * 100),
              minShelfLifeDays: input.shelfLife || null, maxOrderQuantity: input.maximum, active: data.has('active') } });
        }}>
          <label>Draft product<select name="productId">{data.products.filter(product => product.publicationStatus === 'draft').map(product =>
            <option value={product.id} key={product.id}>{product.name}</option>)}</select></label>
          <label>SKU<input name="sku" required maxLength={100} /></label>
          <label>Pack size<input name="packSize" required maxLength={80} /></label>
          <label>Price (₹)<input name="price" type="number" step=".01" min=".01" required /></label>
          <label>Minimum remaining shelf life in days<input name="shelfLife" type="number" min="0" max="3650" /></label>
          <label>Maximum per order<input name="maximum" type="number" min="1" max="20" defaultValue="20" required /></label>
          <label className="store-checkbox"><input type="checkbox" name="active" defaultChecked /> Active variant</label>
        </AdminForm>}
        {!!data.warehouses.length && !!data.variants.length && <AdminForm title="Receive a stock batch" busy={busy} submit={data => {
          const input = values(data);
          return action('admin_batch_receive', { variant_id: input.variantId, warehouse_id: input.warehouseId,
            details: { batchNumber: input.batchNumber, manufacturedOn: input.manufacturedOn || null,
              expiresOn: input.expiresOn, quantity: Number(input.quantity), reason: input.reason } });
        }}>
          <label>SKU<select name="variantId">{data.variants.map(variant => <option key={variant.id} value={variant.id}>{variant.sku}</option>)}</select></label>
          <label>Warehouse<select name="warehouseId">{data.warehouses.map(warehouse => <option key={warehouse.id} value={warehouse.id}>{warehouse.name}</option>)}</select></label>
          <label>Batch number<input name="batchNumber" required /></label>
          <label>Manufactured on<input name="manufacturedOn" type="date" /></label>
          <label>Expires on<input name="expiresOn" type="date" required /></label>
          <label>Quantity received<input name="quantity" type="number" min="1" required /></label>
          <label>Acquisition reference<input name="reason" required maxLength={500} /></label>
        </AdminForm>}
      </div>
      <section className="store-panel" id="admin-commerce-inventory" tabIndex={-1}><h2>Inventory batches</h2>
        {!data.warehouses.length && <p>A configured warehouse is required before receiving stock.</p>}
        {!data.batches.length && data.warehouses.length > 0 && <p>No stock batches recorded.</p>}
        {data.batches.map(batch => <details className="store-admin-disclosure" key={batch.id}>
          <summary>{batch.batchNumber} · {batch.status} · Expires {batch.expiresOn}</summary>
          <p>On hand {batch.onHand} · Reserved {batch.reserved} · Committed {batch.committed}</p>
          <form className="store-form" onSubmit={event => {
            event.preventDefault();
            const input = values(new FormData(event.currentTarget));
            void action('admin_batch_adjust', { batch_id: batch.id, delta: Number(input.delta), reason: input.reason });
          }}>
            <label>Quantity change<input name="delta" type="number" required /></label>
            <label>Reason<input name="reason" required maxLength={500} /></label>
            <button className="button button-secondary" disabled={busy}>Record adjustment</button>
          </form>
          {['sellable', 'quarantined'].includes(batch.status) && <button type="button" className="button button-secondary" disabled={busy} onClick={() => void action('admin_batch_status', {
            batch_id: batch.id, status_name: batch.status === 'sellable' ? 'quarantined' : 'sellable',
          })}>{batch.status === 'sellable' ? 'Quarantine batch' : 'Mark sellable'}</button>}
        </details>)}
      </section>
    </div>}
    {data?.capabilities.orders && <section className="store-panel" id="admin-commerce-orders" tabIndex={-1}>
      <h2>Recent orders</h2>
      {!data.orders.length && <p>No orders recorded.</p>}
      <ul className="store-order-lines">{data.orders.map(order => <li key={order.id}>
        <div><strong>{order.reference}</strong><p>{order.status.replaceAll('_', ' ')} · {order.items.length} lines</p></div>
        <strong>{storeMoney(order.totalMinor, order.currency)}</strong>
      </li>)}</ul>
    </section>}
  </>;
}
