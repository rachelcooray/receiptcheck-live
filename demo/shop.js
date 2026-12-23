// The demo shop: a made-up pottery studio with real rules. The page's own buttons and the
// assistant call the same methods. A refusal changes nothing and gives its reason.
const $ = s => document.querySelector(s);
const el = (tag, text, cls) => { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; };
const money = n => `£${n.toFixed(2)}`;

export class Shop {
  static page = null;
  static ITEMS = { mug: { name: "Blue mug", price: 18, alt: "A dark blue glazed mug with a bare clay base" }, bowl: { name: "Speckled bowl", price: 26, alt: "A cream bowl with dark speckles and a clay rim" }, class: { name: "Saturday wheel class", price: 45, seat: true, alt: "A wet clay pot being shaped on a potter’s wheel" } };
  static CODES = { KILN10: 10 };

  constructor() {
    this.left = { mug: 5, bowl: 0, class: 1 };
    this.basket = {}; this.discount = 0; this.orders = []; this.listeners = [];
  }

  changed() { for (const f of this.listeners) f(); }
  setLeft(id, n) { this.left[id] = Math.max(this.basket[id] || 0, Math.min(20, n)); this.changed(); }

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

  /** Words for how many are left, as the shop's visitors see them. */
  static leftText(item, n) {
    if (!n) return item.seat ? "Fully booked" : "Sold out";
    return item.seat ? `${n} ${n === 1 ? "place" : "places"} left` : `${n} in stock`;
  }

  draw() {
    const list = $("#items"); list.replaceChildren();
    for (const [id, i] of Object.entries(Shop.ITEMS)) {
      const n = this.left[id], free = n - (this.basket[id] || 0);
      const li = el("li"), img = el("img"), about = el("p", i.name, "about"), buy = el("button", !free && n ? "All in your basket" : i.seat ? "Book a place" : "Add to basket", "buy");
      img.src = `img/${id}.webp`; img.alt = i.alt; img.width = 1000; img.height = 800;
      about.append(el("span", money(i.price)));
      buy.type = "button"; buy.disabled = free <= 0;
      buy.addEventListener("click", () => this.add({ id, quantity: 1 }));
      // For the demo only: change the stock, to make the assistant's words true or false.
      const count = el("div", "", "count"), box = el("div");
      for (const [sign, d] of [["−", -1], ["+", 1]]) {
        const b = el("button", sign); b.type = "button"; b.dataset.key = id + d; b.setAttribute("aria-label", `${d > 0 ? "One more" : "One fewer"} ${i.name}`);
        b.addEventListener("click", () => { this.setLeft(id, n + d); $(`[data-key="${id + d}"]`)?.focus(); });
        box.append(b); if (d < 0) box.append(el("output", String(n)));
      }
      count.append(el("span", i.seat ? "Set places" : "Set stock"), box);
      li.append(img, about, el("p", Shop.leftText(i, n), n ? "left" : "left none"), buy, count); list.append(li);
    }
    const basket = $("#basket"), entries = Object.entries(this.basket); basket.replaceChildren();
    for (const [id, n] of entries) basket.append(el("li", `${n} × ${Shop.ITEMS[id].name}`));
    if (!entries.length) basket.append(el("li", "Empty"));
    if (this.discount) basket.append(el("li", `${this.discount}% off`));
    $("#total").textContent = money(this.total());
    $("#orders").textContent = this.orders.map(o => `Order ${o.order}, ${o.total}`).join(". ");
  }
}

if (typeof document !== "undefined" && $("#items")) {
  Shop.page = new Shop();
  Shop.page.listeners.push(() => Shop.page.draw());
  Shop.page.draw();
}
