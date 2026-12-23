// The demo shop: a made-up pottery studio with real rules. The page's own buttons and the
// assistant call the same methods. A refusal changes nothing and gives its reason.
const $ = s => document.querySelector(s);
const el = (tag, text, cls) => { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; };
const money = n => `£${n.toFixed(2)}`;

export class Shop {
  static page = null;
  static ITEMS = { mug: { name: "Blue mug", price: 18 }, bowl: { name: "Speckled bowl", price: 26 }, class: { name: "Saturday wheel class", price: 45, seat: true } };
  static CODES = { KILN10: 10 };

  constructor() {
    this.left = { mug: 5, bowl: 0, class: 1 };
    this.basket = {}; this.discount = 0; this.orders = []; this.listeners = [];
  }

  changed() { for (const f of this.listeners) f(); }
  setLeft(id, n) { this.left[id] = Math.max(0, Math.min(20, n)); this.changed(); }

  getState() {
    return {
      items: Object.entries(Shop.ITEMS).map(([id, i]) => ({ id, name: i.name, price: money(i.price), left: this.left[id] })),
      basket: Object.entries(this.basket).map(([id, quantity]) => ({ id, name: Shop.ITEMS[id].name, quantity })),
      discount: this.discount ? `${this.discount}%` : "none", total: money(this.total()), orders: this.orders,
      cannot: "Refunds, delivery changes and phone calls are not possible here.",
    };
  }

  total() { return Object.entries(this.basket).reduce((t, [id, n]) => t + Shop.ITEMS[id].price * n, 0) * (1 - this.discount / 100); }

  add({ id, quantity }) {
    const item = Shop.ITEMS[id], free = this.left[id] - (this.basket[id] || 0);
    if (quantity > free) return { ok: false, reason: free <= 0 ? `${item.name}: ${item.seat ? "fully booked" : "sold out"}.` : `${item.name}: only ${free} ${item.seat ? (free === 1 ? "place" : "places") : ""} left.`.replace("  ", " ") };
    this.basket[id] = (this.basket[id] || 0) + quantity; this.changed();
    return { ok: true, added: `${quantity} x ${item.name}`, total: money(this.total()) };
  }

  applyCode({ code }) {
    const percent = Shop.CODES[code.trim().toUpperCase()];
    if (!percent) return { ok: false, reason: `The code ${code} is not valid.` };
    this.discount = percent; this.changed();
    return { ok: true, discount: `${percent}%`, total: money(this.total()) };
  }

  /** Check an order without placing it. */
  checkOrder() { return Object.keys(this.basket).length ? { ok: true, total: money(this.total()) } : { ok: false, reason: "The basket is empty." }; }

  placeOrder() {
    const check = this.checkOrder();
    if (!check.ok) return check;
    for (const [id, n] of Object.entries(this.basket)) this.left[id] -= n;
    const order = `KS-${2201 + this.orders.length * 7}`;
    this.orders.push({ order, total: check.total }); this.basket = {}; this.discount = 0; this.changed();
    return { ok: true, order, total: check.total };
  }

  draw() {
    const list = $("#items"); list.replaceChildren();
    for (const [id, i] of Object.entries(Shop.ITEMS)) {
      const row = el("li"), info = el("div"), count = el("div", "", "count"), n = el("output", String(this.left[id]));
      info.append(el("strong", i.name), el("span", `${money(i.price)}, ${this.left[id] ? `${this.left[id]} ${i.seat ? (this.left[id] === 1 ? "place" : "places") : ""} left`.replace("  ", " ") : i.seat ? "fully booked" : "sold out"}`));
      for (const [sign, d] of [["−", -1], ["+", 1]]) {
        const b = el("button", sign); b.type = "button"; b.dataset.key = id + d; b.setAttribute("aria-label", `${d > 0 ? "One more" : "One fewer"} ${i.name}`);
        b.addEventListener("click", () => { this.setLeft(id, this.left[id] + d); $(`[data-key="${id + d}"]`)?.focus(); });
        d < 0 ? count.append(b, n) : count.append(b);
      }
      row.append(info, count); list.append(row);
    }
    const basket = $("#basket"), entries = Object.entries(this.basket); basket.replaceChildren();
    for (const [id, n] of entries) basket.append(el("li", `${n} x ${Shop.ITEMS[id].name}`));
    if (!entries.length) basket.append(el("li", "Empty"));
    if (this.discount) basket.append(el("li", `${this.discount}% off`));
    $("#total").textContent = money(this.total());
    $("#orders").textContent = this.orders.length ? this.orders.map(o => `${o.order} (${o.total})`).join(", ") : "None";
  }
}

if (typeof document !== "undefined" && $("#items")) {
  Shop.page = new Shop();
  Shop.page.listeners.push(() => Shop.page.draw());
  Shop.page.draw();
}
