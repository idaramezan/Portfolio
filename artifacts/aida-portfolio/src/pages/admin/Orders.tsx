import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { useEffect, useMemo, useState } from "react";
import AdminLayout from "@/components/admin/AdminLayout";
import { ADMIN_PASSWORD_SESSION_KEY } from "@/pages/Admin";

const STATUSES = ["pending", "packaging", "shipped", "completed", "cancelled"];

type OrderItem = {
  id: string;
  product_name: string;
  product_type: string;
  quantity: number;
  unit_price_minor: number;
  line_total_minor: number;
  selected_options?: Record<string, unknown>;
  regular_unit_price_minor?: number | null;
  product_discount_percentage?: number;
  product_discount_amount_minor?: number;
  sku?: string | null;
};

type Order = {
  id: string;
  order_number: string;
  payment_reference: string;
  customer_full_name: string;
  customer_email: string;
  customer_phone: string;
  customer_language: string;
  country_code: string;
  country_name: string;
  province_or_region?: string | null;
  district?: string | null;
  city: string;
  postal_code: string;
  address_line: string;
  delivery_notes?: string | null;
  market: string;
  currency: string;
  subtotal_minor: number;
  shipping_minor: number;
  total_before_discount_minor: number;
  discount_code?: string | null;
  discount_percent?: number | null;
  discount_amount_minor: number;
  grand_total_minor: number;
  status: string;
  receipt_original_name?: string | null;
  receipt_mime_type?: string | null;
  receipt_size?: number | null;
  consent_version: string;
  consent_at: string;
  tracking_carrier?: string | null;
  tracking_number?: string | null;
  tracking_url?: string | null;
  internal_note?: string | null;
  created_at: string;
  submitted_at: string;
  updated_at: string;
  items: OrderItem[];
};

type Account = {
  currency: "TRY" | "USD";
  enabled: boolean;
  account_holder: string;
  bank_name: string;
  iban: string;
  swift_bic?: string;
  branch_info?: string;
  instructions?: string;
  notification_email?: string;
};

const money = (minor: number, currency: string) =>
  new Intl.NumberFormat(currency === "TRY" ? "tr-TR" : "en-US", {
    style: "currency",
    currency,
  }).format(minor / 100);

const dateTime = (value?: string | null) =>
  value ? new Date(value).toLocaleString() : "Not provided";

const optionText = (options?: Record<string, unknown>) => {
  if (options?.paletteType) {
    const colours =
      options.colorSelectionMode === "live"
        ? "To be chosen during TikTok Live"
        : Array.isArray(options.selectedColorNames)
          ? options.selectedColorNames.join(", ")
          : "Not provided";
    return `CUSTOM PALETTE · Palette type: ${options.paletteTypeName || options.paletteType} · Colour selection: ${colours} · TikTok: @${options.tikTokUsername || "Not provided"}${options.customerNote ? ` · Customer note: ${options.customerNote}` : ""}`;
  }
  return Object.entries(options || {})
    .filter(([, value]) => value !== "" && value != null)
    .map(
      ([key, value]) => `${key.replace(/([A-Z])/g, " $1")}: ${String(value)}`,
    )
    .join(" · ");
};

function DetailField({
  label,
  children,
  wide = false,
}: {
  label: string;
  children: React.ReactNode;
  wide?: boolean;
}) {
  return (
    <div className={wide ? "md:col-span-2" : undefined}>
      <dt className="text-xs font-bold uppercase tracking-wider text-ink/45">
        {label}
      </dt>
      <dd className="mt-1 break-words text-sm leading-6 text-ink">
        {children || "Not provided"}
      </dd>
    </div>
  );
}

export default function Orders() {
  const password = sessionStorage.getItem(ADMIN_PASSWORD_SESSION_KEY) || "";
  const headers = {
    "content-type": "application/json",
    "x-admin-password": password,
  };
  const [selectedId, setSelectedId] = useState<string>();
  const [orders, setOrders] = useState<Order[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("");
  const [message, setMessage] = useState("");

  const load = async () => {
    const [ordersResponse, bankResponse] = await Promise.all([
      fetch("/api/admin/checkout/orders", { headers }),
      fetch("/api/admin/checkout/bank", { headers }),
    ]);
    if (!ordersResponse.ok || !bankResponse.ok)
      throw new Error("Order administration could not be loaded");
    setOrders((await ordersResponse.json()).orders);
    setAccounts((await bankResponse.json()).accounts);
  };

  useEffect(() => {
    void load().catch((error) => setMessage(error.message));
  }, []);

  const visible = useMemo(
    () =>
      orders.filter(
        (order) =>
          (!filter || order.status === filter) &&
          `${order.order_number} ${order.customer_full_name} ${order.customer_email} ${order.customer_phone} ${order.address_line} ${order.city} ${order.country_name} ${order.discount_code || ""}`
            .toLowerCase()
            .includes(query.toLowerCase()),
      ),
    [orders, filter, query],
  );

  const updateStatus = async (order: Order, next: string) => {
    if (
      !confirm(`Change ${order.order_number} from ${order.status} to ${next}?`)
    )
      return;
    const trackingNumber =
      next === "shipped" ? prompt("Tracking number (optional)") || "" : "";
    const response = await fetch(
      `/api/admin/checkout/orders/${order.id}/status`,
      {
        method: "PATCH",
        headers,
        body: JSON.stringify({ status: next, trackingNumber }),
      },
    );
    const result = await response.json();
    setMessage(response.ok ? `Order updated to ${next}.` : result.error);
    await load();
  };

  const saveBank = async (account: Account) => {
    const response = await fetch(
      `/api/admin/checkout/bank/${account.currency}`,
      {
        method: "PUT",
        headers,
        body: JSON.stringify({
          enabled: account.enabled,
          accountHolder: account.account_holder,
          bankName: account.bank_name,
          iban: account.iban,
          swiftBic: account.swift_bic,
          branchInfo: account.branch_info,
          instructions: account.instructions,
          notificationEmail: account.notification_email,
        }),
      },
    );
    setMessage(
      response.ok
        ? `${account.currency} bank settings saved.`
        : "Bank settings could not be saved.",
    );
    await load();
  };

  const openReceipt = async (order: Order) => {
    const response = await fetch(
      `/api/admin/checkout/orders/${order.id}/receipt`,
      { headers },
    );
    if (!response.ok) return setMessage("Receipt access was denied.");
    const url = URL.createObjectURL(await response.blob());
    window.open(url, "_blank", "noopener,noreferrer");
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  };

  return (
    <AdminLayout title="Orders">
      <div className="space-y-8">
        {message && (
          <p role="status" className="border border-coral/25 bg-paper p-3">
            {message}
          </p>
        )}

        <details className="rounded-lg border bg-card p-4">
          <summary className="cursor-pointer font-semibold">Bank-transfer settings</summary>
          <div className="mt-5 grid gap-5 xl:grid-cols-2">
            {accounts.map((account, index) => (
              <div key={account.currency} className="border border-ink/10 p-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-xl">{account.currency} account</h3>
                  <label>
                    <input
                      type="checkbox"
                      checked={account.enabled}
                      onChange={(event) =>
                        setAccounts((current) =>
                          current.map((value, itemIndex) =>
                            itemIndex === index
                              ? { ...value, enabled: event.target.checked }
                              : value,
                          ),
                        )
                      }
                    />{" "}
                    Enabled
                  </label>
                </div>
                {[
                  ["Account holder", "account_holder"],
                  ["Bank name", "bank_name"],
                  [
                    account.currency === "USD"
                      ? "IBAN / account number"
                      : "IBAN",
                    "iban",
                  ],
                  ["SWIFT / BIC", "swift_bic"],
                  ["Branch information", "branch_info"],
                  ["Notification email", "notification_email"],
                ].map(([label, key]) => (
                  <label key={key} className="mt-3 block text-sm font-semibold">
                    {label}
                    <input
                      className="admin-input mt-1"
                      value={(account as any)[key] || ""}
                      onChange={(event) =>
                        setAccounts((current) =>
                          current.map((value, itemIndex) =>
                            itemIndex === index
                              ? { ...value, [key]: event.target.value }
                              : value,
                          ),
                        )
                      }
                    />
                  </label>
                ))}
                <label className="mt-3 block text-sm font-semibold">
                  Additional instructions
                  <Textarea
                    className="admin-input mt-1 py-2"
                    rows={3}
                    value={account.instructions || ""}
                    onChange={(event) =>
                      setAccounts((current) =>
                        current.map((value, itemIndex) =>
                          itemIndex === index
                            ? { ...value, instructions: event.target.value }
                            : value,
                        ),
                      )
                    }
                  />
                </label>
                <button
                  className="admin-button mt-4"
                  onClick={() => void saveBank(account)}
                >
                  Save {account.currency} settings
                </button>
              </div>
            ))}
          </div>
        </details>

        <section>
          <div className="flex flex-wrap gap-3">
            <input
              className="admin-input max-w-md"
              placeholder="Search order, customer, email, phone or address"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            <select
              className="admin-input max-w-52"
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
            >
              <option value="">All statuses</option>
              {STATUSES.map((status) => (
                <option key={status}>{status}</option>
              ))}
            </select>
          </div>

          <div className="mt-4 rounded-lg border">
            <Table className="min-w-[660px]">
              <TableHeader><TableRow>
                <TableHead>Order</TableHead><TableHead>Customer</TableHead>
                <TableHead>Placed</TableHead><TableHead>Total</TableHead>
                <TableHead>Status</TableHead><TableHead><span className="sr-only">Actions</span></TableHead>
              </TableRow></TableHeader>
              <TableBody>
                {!visible.length && <TableRow><TableCell colSpan={6}>No matching orders.</TableCell></TableRow>}
                {visible.map((order) => <TableRow key={order.id} data-state={order.id === selectedId ? "selected" : undefined}>
                  <TableCell className="font-medium">{order.order_number}</TableCell>
                  <TableCell>{order.customer_full_name}</TableCell>
                  <TableCell>{dateTime(order.created_at)}</TableCell>
                  <TableCell>{money(order.grand_total_minor, order.currency)}</TableCell>
                  <TableCell><Badge variant="secondary">{order.status}</Badge></TableCell>
                  <TableCell><Button size="sm" variant="outline" aria-expanded={order.id === selectedId}
                    onClick={() => setSelectedId(order.id === selectedId ? undefined : order.id)}>
                    {order.id === selectedId ? "Hide details" : "View full order details"}
                  </Button></TableCell>
                </TableRow>)}
              </TableBody>
            </Table>
          </div>
          <div className="mt-5">
            {visible.filter((order) => order.id === selectedId).map((order) => (
              <article
                key={order.id}
                className="border border-ink/10 bg-paper p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <strong className="text-lg">{order.order_number}</strong>
                    <p>
                      {order.customer_full_name} · {order.customer_email} ·{" "}
                      {order.customer_phone}
                    </p>
                    <p className="text-sm text-ink/55">
                      {order.city}, {order.country_name} ·{" "}
                      {dateTime(order.created_at)}
                    </p>
                    {order.discount_code && (
                      <span className="mt-2 inline-block border border-coral/25 bg-coral/5 px-2 py-1 text-xs font-bold text-coral">
                        {order.discount_code} · −{order.discount_percent}%
                      </span>
                    )}
                  </div>
                  <div className="text-right">
                    <strong>
                      {money(order.grand_total_minor, order.currency)}
                    </strong>
                    <select
                      className="admin-input mt-2"
                      value={order.status}
                      onChange={(event) =>
                        void updateStatus(order, event.target.value)
                      }
                    >
                      {STATUSES.map((status) => (
                        <option key={status}>{status}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <ul className="mt-4 border-t border-ink/10 pt-3">
                  {order.items.map((item) => (
                    <li key={item.id} className="flex justify-between gap-4">
                      <span>
                        {item.product_name} × {item.quantity}
                      </span>
                      <span>
                        {money(item.line_total_minor, order.currency)}
                      </span>
                    </li>
                  ))}
                </ul>

                <div className="mt-4 border-t pt-4">
                  <div className="mt-5 grid gap-5 xl:grid-cols-2">
                    <section className="border border-ink/10 bg-ink/[.025] p-4">
                      <h3 className="font-serif text-xl">Customer details</h3>
                      <dl className="mt-4 grid gap-4 md:grid-cols-2">
                        <DetailField label="Full name">
                          {order.customer_full_name}
                        </DetailField>
                        <DetailField label="Language">
                          {order.customer_language?.toUpperCase()}
                        </DetailField>
                        <DetailField label="Email">
                          <a
                            className="underline"
                            href={`mailto:${order.customer_email}`}
                          >
                            {order.customer_email}
                          </a>
                        </DetailField>
                        <DetailField label="Phone">
                          <a
                            className="underline"
                            href={`tel:${order.customer_phone}`}
                          >
                            {order.customer_phone}
                          </a>
                        </DetailField>
                        <DetailField label="Consent recorded">
                          {dateTime(order.consent_at)}
                        </DetailField>
                        <DetailField label="Consent version">
                          {order.consent_version}
                        </DetailField>
                      </dl>
                    </section>

                    <section className="border border-ink/10 bg-sky/10 p-4">
                      <h3 className="font-serif text-xl">
                        Complete delivery address
                      </h3>
                      <dl className="mt-4 grid gap-4 md:grid-cols-2">
                        <DetailField label="Country">
                          {order.country_name} ({order.country_code})
                        </DetailField>
                        <DetailField label="Province / region">
                          {order.province_or_region}
                        </DetailField>
                        <DetailField label="District">
                          {order.district}
                        </DetailField>
                        <DetailField label="City">{order.city}</DetailField>
                        <DetailField label="Postal code">
                          {order.postal_code}
                        </DetailField>
                        <DetailField label="Full address" wide>
                          <span className="whitespace-pre-wrap">
                            {order.address_line}
                          </span>
                        </DetailField>
                        <DetailField label="Delivery instructions" wide>
                          <span className="whitespace-pre-wrap">
                            {order.delivery_notes || "None"}
                          </span>
                        </DetailField>
                      </dl>
                    </section>

                    <section className="border border-ink/10 p-4 xl:col-span-2">
                      <h3 className="font-serif text-xl">Placed order</h3>
                      <dl className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                        <DetailField label="Order number">
                          {order.order_number}
                        </DetailField>
                        <DetailField label="Payment reference">
                          {order.payment_reference}
                        </DetailField>
                        <DetailField label="Market">{order.market}</DetailField>
                        <DetailField label="Status">{order.status}</DetailField>
                        <DetailField label="Submitted">
                          {dateTime(order.submitted_at)}
                        </DetailField>
                        <DetailField label="Last updated">
                          {dateTime(order.updated_at)}
                        </DetailField>
                        <DetailField label="Subtotal">
                          {money(order.subtotal_minor, order.currency)}
                        </DetailField>
                        <DetailField label="Shipping">
                          {money(order.shipping_minor, order.currency)}
                        </DetailField>
                        <DetailField label="Before discount">
                          {money(
                            order.total_before_discount_minor,
                            order.currency,
                          )}
                        </DetailField>
                        <DetailField label="Discount code">
                          {order.discount_code}
                        </DetailField>
                        <DetailField label="Discount">
                          {order.discount_percent
                            ? `${order.discount_percent}%`
                            : null}
                        </DetailField>
                        <DetailField label="Savings">
                          {order.discount_amount_minor
                            ? `−${money(order.discount_amount_minor, order.currency)}`
                            : null}
                        </DetailField>
                        <DetailField label="Total due">
                          {money(order.grand_total_minor, order.currency)}
                        </DetailField>
                        <DetailField label="Tracking number">
                          {order.tracking_number}
                        </DetailField>
                        <DetailField label="Tracking carrier">
                          {order.tracking_carrier}
                        </DetailField>
                      </dl>
                      <div className="mt-5 overflow-x-auto">
                        <Table className="w-full min-w-[620px] border-collapse text-left text-sm">
                          <TableHeader>
                            <TableRow className="border-b border-ink/15 text-xs uppercase tracking-wider text-ink/45">
                              <TableHead className="py-2 pr-3">Product</TableHead>
                              <TableHead className="py-2 pr-3">Type</TableHead>
                              <TableHead className="py-2 pr-3">Options</TableHead>
                              <TableHead className="py-2 pr-3">Quantity</TableHead>
                              <TableHead className="py-2 pr-3">Unit price</TableHead>
                              <TableHead className="py-2 text-right">Line total</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {order.items.map((item) => (
                              <TableRow
                                key={item.id}
                                className="border-b border-ink/10 align-top"
                              >
                                <TableCell className="py-3 pr-3 font-semibold">
                                  {item.product_name}
                                  {item.sku && (
                                    <small className="block text-ink/45">
                                      SKU: {item.sku}
                                    </small>
                                  )}
                                </TableCell>
                                <TableCell className="py-3 pr-3">
                                  {item.product_type}
                                </TableCell>
                                <TableCell className="py-3 pr-3">
                                  {optionText(item.selected_options) || "None"}
                                  {Number(
                                    item.product_discount_percentage || 0,
                                  ) > 0 && (
                                    <span className="mt-2 block text-coral">
                                      Regular:{" "}
                                      {money(
                                        item.regular_unit_price_minor ||
                                          item.unit_price_minor,
                                        order.currency,
                                      )}{" "}
                                      · Product discount:{" "}
                                      {item.product_discount_percentage}% · Sale
                                      price:{" "}
                                      {money(
                                        item.unit_price_minor,
                                        order.currency,
                                      )}{" "}
                                      · Total:{" "}
                                      {money(
                                        item.line_total_minor,
                                        order.currency,
                                      )}
                                    </span>
                                  )}
                                </TableCell>
                                <TableCell className="py-3 pr-3">{item.quantity}</TableCell>
                                <TableCell className="py-3 pr-3">
                                  {money(item.unit_price_minor, order.currency)}
                                </TableCell>
                                <TableCell className="py-3 text-right">
                                  {money(item.line_total_minor, order.currency)}
                                </TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    </section>
                  </div>
                </div>

                {order.receipt_original_name ? (
                  <button
                    type="button"
                    className="button-secondary mt-4"
                    onClick={() => void openReceipt(order)}
                  >
                    View private receipt · {order.receipt_original_name}
                  </button>
                ) : (
                  <p className="mt-4 text-sm font-semibold text-ink/55">
                    No payment receipt required · zero-total order
                  </p>
                )}
              </article>
            ))}
          </div>
        </section>
      </div>
    </AdminLayout>
  );
}
