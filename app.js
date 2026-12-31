// Photos: put files in /images with these names. If one is missing, the old
// Lovable copy is used, and if that fails too, the cups photo is shown.
const LOVABLE = "https://ohcoco.lovable.app/__l5e/assets-v1/";
const SQUARE = {
  "oreo-crunch": "86f5f93b-b9e2-4cc1-9fa7-47738be43ab4/oreo-crunch-square.jpg",
  "brownie-overload": "6046a5cc-d20f-430a-aad3-be606428dd96/brownie-overload-square.jpg",
  "snick-treat": "6bb08d7c-2540-49fb-bd40-eaa2d565a0ea/snick-treat-square.jpg",
  "nutty-affair": "e2ea7ac3-3abb-4ad5-a9ed-356b159fe293/nutty-affair-square.jpg"
};

const PRODUCTS = [
  { id: "oreo-crunch", name: "Oreo Crunch", kind: "flavour", best: true,
    desc: "Chocolate combined with the irresistible crunch of Oreo cookies.",
    story: "A crisp chocolate shell filled with silky cookies-and-cream mousse and finished with a generous crunch of Oreo crumbs." },
  { id: "brownie-overload", name: "Brownie Overload", kind: "flavour", best: true,
    desc: "Rich, fudgy and intensely chocolatey.",
    story: "Dark ganache, chunks of gooey brownie and a slow drizzle of molten chocolate, held in our signature chocolate cup." },
  { id: "snick-treat", name: "Snick Treat", kind: "flavour",
    desc: "Inspired by chocolate, caramel and peanuts.",
    story: "Milk chocolate mousse layered with golden caramel and roasted peanuts. Sweet, salty and impossible to share." },
  { id: "nutty-affair", name: "Nutty Affair", kind: "flavour",
    desc: "A delightful chocolate treat with rich nutty flavours.",
    story: "Hazelnut praline mousse crowned with toasted hazelnuts, almonds and pistachios." }
  // ,{ id: "signature-four", name: "The Signature Four", kind: "combo", image: "combo-box.jpg",
  //   desc: "One of every flavour in a gold-ribboned gift box.",
  //   story: "Can't decide? All four cups together in one box: 1 of each flavour." },
  // { id: "party-pack", name: "Chocolate Party Pack", kind: "combo", image: "hero-cups.jpg",
  //   desc: "Eight cups, two of each flavour. Made for sharing.",
  //   story: "Birthdays, movie nights, office treats: 2 of each flavour." }
];

const $ = (s) => document.querySelector(s);
const app = $("#app");
const money = (n) => "₹" + n.toLocaleString("en-IN");
const MAX_PACKAGING_BOXES = 80;
const get = (id) => PRODUCTS.find((p) => p.id === id);
const price = (id) => CONFIG.PRICES[id];
const soldOut = (id) => CONFIG.SOLD_OUT.includes(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function load(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) || fallback; } catch (e) { return fallback; }
}
function save(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) {}
}

let cart = load("ohcoco-cart", {});      // { productId: quantity }
let orders = load("ohcoco-orders", []);  // orders placed from this phone
const savedPackagingBoxes = load("ohcoco-packaging-box", 0);
let packagingBoxes = savedPackagingBoxes === true ? 1 :
  Math.max(0, Math.min(MAX_PACKAGING_BOXES, Math.floor(Number(savedPackagingBoxes) || 0)));
let filter = "all", search = "", pendingId = null, sending = false;
let draft = {};                          // keeps typed checkout details

const lines = () => Object.keys(cart).filter((id) => get(id) && !soldOut(id)).map((id) => ({ id, qty: cart[id] }));
const total = () => lines().reduce((s, l) => s + price(l.id) * l.qty, 0);

function setQty(id, qty) {
  if (qty <= 0) delete cart[id]; else cart[id] = Math.min(20, qty);
  if (!lines().length) {
    packagingBoxes = 0;
    save("ohcoco-packaging-box", packagingBoxes);
  }
  pendingId = null; // the cart changed, so this is a new order
  save("ohcoco-cart", cart);
  badge();
}
function badge() {
  const n = lines().reduce((s, l) => s + l.qty, 0);
  $("#count").textContent = n;
  $("#count").hidden = !n;
}
let toastTimer;
function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("show"), 1800);
}

function img(p, extra = "") {
  const fallback = SQUARE[p.id] ? LOVABLE + SQUARE[p.id] : "";
  const src = "images/" + (p.image || p.id + ".jpg");
  return `<img src="${src}" data-fallback="${fallback}" alt="${p.name}" ${extra}>`;
}
// swap in the backup photo when one fails to load
document.addEventListener("error", (e) => {
  const el = e.target;
  if (el.tagName !== "IMG") return;
  if (el.dataset.fallback) { el.src = el.dataset.fallback; el.dataset.fallback = ""; }
  else if (!el.src.endsWith("images/hero-cups.jpg")) el.src = "images/hero-cups.jpg";
}, true);

function card(p) {
  return `<article class="card">
    <a href="#/product/${p.id}">${img(p, 'loading="lazy"')}</a>
    <div class="body">
      ${p.best ? '<span class="tag">★ Bestseller</span>' : ""}
      <a href="#/product/${p.id}"><h3>${p.name}</h3></a>
      <p>${p.desc}</p>
      <div class="row"><span class="price">${money(price(p.id))}</span>
        <button class="btn" data-add="${p.id}" ${soldOut(p.id) ? "disabled" : ""}>${soldOut(p.id) ? "Sold out" : "+ Add"}</button></div>
    </div></article>`;
}
const stepper = (id, qty, attr) => `<span class="qty">
  <button type="button" ${attr}="${id}" data-d="-1" aria-label="Less">−</button><span>${qty}</span>
  <button type="button" ${attr}="${id}" data-d="1" aria-label="More">+</button></span>`;

const empty = (title) => `<div class="center"><h1>${title}</h1><a class="btn" href="#/shop">Explore flavours</a></div>`;

function shopGrid() {
  const q = search.trim().toLowerCase();
  const list = PRODUCTS.filter((p) => (filter === "all" || p.kind === filter) && (p.name + " " + p.desc + " " + p.story).toLowerCase().includes(q));
  return list.length ? list.map(card).join("") : '<p class="muted">No cups match that search.</p>';
}

const views = {
  home() {
    return `<section class="hero"><img src="images/hero-cups.jpg" alt="Chocolate dessert cups"><div>
        <h1>Your happiness comes in little cups.</h1>
        <a class="btn gold" href="#/shop">Explore flavours →</a></div></section>
      <h2>Featured flavours</h2><div class="grid">${PRODUCTS.filter((p) => p.kind === "flavour").map(card).join("")}</div>
      <!-- <h2>Special combo offers</h2><div class="grid">${PRODUCTS.filter((p) => p.kind === "combo").map(card).join("")}</div> -->`;
  },
  shop() {
    return `<h2>Flavour collection</h2>
      <input id="search" type="search" placeholder="What are you craving today?" aria-label="Search" value="${esc(search)}">
      <div class="tools">${[["all", "All"], ["flavour", "Flavours"], ["combo", "Combos"]].map(([k, l]) =>
        `<button class="chip ${filter === k ? "on" : ""}" data-filter="${k}">${l}</button>`).join("")}</div>
      <div class="grid" id="results">${shopGrid()}</div>`;
  },
  product(id) {
    const p = get(id);
    if (!p) return empty("This cup has melted away");
    return `<div class="split product">${img(p)}<div class="box">
      <span class="tag">${p.kind === "combo" ? "Combo offer" : "Signature flavour"}</span>
      <h1>${p.name}</h1><p class="price">${money(price(id))}</p>
      <p style="margin:12px 0 18px">${p.story}</p>
      <button class="btn full" data-add="${id}" ${soldOut(id) ? "disabled" : ""}>${soldOut(id) ? "Sold out" : "Add to cart"}</button>
    </div></div>`;
  },
  cart() {
    if (!lines().length) return empty("Your cart is craving chocolate");
    return `<h2>Your cart</h2><div class="split"><div>${lines().map((l) => {
        const p = get(l.id);
        return `<div class="box line">${img(p)}<div><h3>${p.name}</h3><p class="muted">${money(price(l.id))} each</p>
          <div class="row">${stepper(l.id, l.qty, "data-qty")}<b>${money(price(l.id) * l.qty)}</b></div></div></div>`;
      }).join("")}</div>
      <div><div class="box box-option"><div><b>Boxes</b><p class="muted">No extra charge; helps us track packaging given.</p></div>
        <span class="qty"><button type="button" data-box-qty data-d="-1" aria-label="Remove a box" ${packagingBoxes === 0 ? "disabled" : ""}>−</button>
        <span>${packagingBoxes}</span><button type="button" data-box-qty data-d="1" aria-label="Add a box" ${packagingBoxes === MAX_PACKAGING_BOXES ? "disabled" : ""}>+</button></span></div>
      <div class="box"><div class="row total"><span>Total</span><b>${money(total())}</b></div>
      <a class="btn gold full" href="#/checkout">Checkout</a></div></div>`;
  },
  checkout() {
    if (!lines().length) return empty("Nothing to check out yet");
    const v = (k) => esc(draft[k] || "");
    const now = new Date();
    const today = [now.getFullYear(), String(now.getMonth() + 1).padStart(2, "0"),
      String(now.getDate()).padStart(2, "0")].join("-");
    return `<h2>Checkout</h2><div class="split">
      <form id="form" class="box" novalidate>
        <label>Order date<input name="orderDate" type="date" required value="${v("orderDate") || today}"></label>
        <label>Full name<input name="name" autocomplete="name" maxlength="80" value="${v("name")}"></label>
        <fieldset class="payment-field">
          <legend>Payment mode</legend>
          <div class="payment-options">
            ${[["Cash", "Cash"], ["Online", "Online"]].map(([value, label]) =>
              `<label class="payment-card"><input type="radio" name="paymentMode" value="${value}" required ${draft.paymentMode === value ? "checked" : ""}><span>${label}</span></label>`).join("")}
          </div>
        </fieldset>
        <input class="trap" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
        <p class="error" id="error" role="alert"></p>
        <button class="btn full" type="submit">Place order · ${money(total())}</button>
      </form>
      <div class="box"><h3>Order summary</h3>${lines().map((l) =>
        `<div class="row"><span class="muted">${l.qty} × ${get(l.id).name}</span><b>${money(price(l.id) * l.qty)}</b></div>`).join("")}
        ${packagingBoxes ? `<div class="row"><span class="muted">${packagingBoxes} × Boxes</span><b>No charge</b></div>` : ""}
        <div class="row total"><span>Total</span><b>${money(total())}</b></div></div></div>`;
  },
  order(id) {
    const o = orders.find((x) => x.id === id);
    if (!o) return empty("We couldn't find this order on this phone");
    return `<div class="center"><h1>Order placed! ✓</h1><p>Order #${esc(o.id)} · ${money(o.total)}</p>
      <p class="muted">${esc(o.items)}</p><a class="btn" href="#/home">Back to home</a></div>`;
  },
  orders() {
    if (!orders.length) return empty("No orders yet");
    return `<h2>My orders</h2>${orders.map((o) => `<a class="box line" href="#/order/${esc(o.id)}"><div>
      <div class="row"><b>#${esc(o.id)}</b><b>${money(o.total)}</b></div>
      <p class="muted">${esc(o.date)} · ${esc(o.items)}</p></div></a>`).join("")}`;
  }
};

function render(keepScroll) {
  const [, page = "home", id] = location.hash.split("/");
  const view = views[page] ? page : "home";
  app.innerHTML = views[view](id);
  document.querySelectorAll("[data-nav]").forEach((a) => a.classList.toggle("on", a.dataset.nav === view));
  if (!keepScroll) window.scrollTo(0, 0);
  badge();
}

app.addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  if (b.dataset.add) {
    setQty(b.dataset.add, (cart[b.dataset.add] || 0) + 1);
    toast(get(b.dataset.add).name + " added to cart");
  } else if (b.dataset.qty) {
    setQty(b.dataset.qty, cart[b.dataset.qty] + Number(b.dataset.d));
    render(true);
  } else if (b.hasAttribute("data-box-qty")) {
    packagingBoxes = Math.max(0, Math.min(MAX_PACKAGING_BOXES, packagingBoxes + Number(b.dataset.d)));
    save("ohcoco-packaging-box", packagingBoxes);
    pendingId = null;
    render(true);
  } else if (b.dataset.filter) {
    filter = b.dataset.filter;
    render(true);
  }
});

app.addEventListener("input", (e) => {
  if (e.target.id === "search") {
    search = e.target.value;
    $("#results").innerHTML = shopGrid();
  } else if (e.target.name) {
    draft[e.target.name] = e.target.value;
    pendingId = null;
  }
});

app.addEventListener("change", (e) => {
  if (e.target.name === "paymentMode") {
    draft.paymentMode = e.target.value;
    pendingId = null;
  }
});

app.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (sending) return;
  const form = e.target;
  const data = Object.fromEntries(new FormData(form));
  Object.keys(data).forEach((k) => (data[k] = data[k].trim()));
  const fail = (msg) => { form.querySelector("#error").textContent = msg; };

  if (!data.orderDate || !/^\d{4}-\d{2}-\d{2}$/.test(data.orderDate)) return fail("Please choose an order date.");
  if (data.name.length < 2) return fail("Please enter your full name.");
  if (!["Cash", "Online"].includes(data.paymentMode)) return fail("Please choose a payment mode.");
  if (!CONFIG.SCRIPT_URL) return fail("Ordering is not set up yet. (Owner: add SCRIPT_URL in config.js.)");

  const button = form.querySelector("[type=submit]");
  const label = button.textContent;
  sending = true;
  button.disabled = true;
  button.textContent = "Sending…";
  fail("");
  pendingId = pendingId || "OC" + Date.now().toString(36).toUpperCase() + Math.floor(Math.random() * 90 + 10);
  const sent = lines();

  try {
    // no custom headers: this keeps the request simple enough for Apps Script
    const res = await fetch(CONFIG.SCRIPT_URL, { method: "POST", body: JSON.stringify({
      ...data, id: pendingId, lines: sent, packagingBoxes
    }) });
    const out = await res.json();
    if (!res.ok) throw new Error("Apps Script returned HTTP " + res.status);
    if (!out || !out.ok) throw new Error(out && out.error ? out.error : "Apps Script returned an invalid response");
    orders.unshift({ id: pendingId, total: out.total, date: new Date().toLocaleDateString("en-IN"),
      items: sent.map((l) => l.qty + " × " + get(l.id).name).join(", ") });
    save("ohcoco-orders", orders.slice(0, 20));
    const id = pendingId;
    cart = {}; draft = {}; packagingBoxes = 0; pendingId = null;
    save("ohcoco-cart", cart);
    save("ohcoco-packaging-box", packagingBoxes);
    location.hash = "#/order/" + id;
  } catch (err) {
    const detail = err && err.message ? err.message : String(err);
    console.error("Order submission failed:", err);
    fail("We couldn't confirm your order. " + detail + ". Please check the issue and try again.");
    button.disabled = false;
    button.textContent = label;
  }
  sending = false;
});

window.addEventListener("hashchange", () => render());
render();
