const app = document.querySelector("#app");
const cartButton = document.querySelector("#cartButton");
const closeCartButton = document.querySelector("#closeCart");
const cartDrawer = document.querySelector("#cartDrawer");
const overlay = document.querySelector("#overlay");
const cartCount = document.querySelector("#cartCount");
const cartItems = document.querySelector("#cartItems");
const cartTotal = document.querySelector("#cartTotal");
const authButton = document.querySelector("#authButton");

let products = [];
let cart = JSON.parse(localStorage.getItem("shopCart") || "[]");
let session = JSON.parse(localStorage.getItem("shopSession") || "null");

const money = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD"
});

async function api(path, options = {}) {
  const headers = { "Content-Type": "application/json", ...(options.headers || {}) };
  if (session?.token) headers.Authorization = `Bearer ${session.token}`;
  const response = await fetch(path, { ...options, headers });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || "Request failed.");
  return data;
}

function saveCart() {
  localStorage.setItem("shopCart", JSON.stringify(cart));
  renderCart();
}

function saveSession(nextSession) {
  session = nextSession;
  if (session) localStorage.setItem("shopSession", JSON.stringify(session));
  else localStorage.removeItem("shopSession");
  renderAuthButton();
}

function renderAuthButton() {
  authButton.textContent = session ? `Logout (${session.user.name})` : "Login";
}

function addToCart(productId) {
  const existing = cart.find((item) => item.productId === productId);
  if (existing) existing.quantity += 1;
  else cart.push({ productId, quantity: 1 });
  saveCart();
  openCart();
}

function updateQuantity(productId, change) {
  const item = cart.find((entry) => entry.productId === productId);
  if (!item) return;
  item.quantity += change;
  cart = cart.filter((entry) => entry.quantity > 0);
  saveCart();
}

function getCartLines() {
  return cart
    .map((item) => {
      const product = products.find((entry) => entry.id === item.productId);
      return product ? { ...item, product, subtotal: product.price * item.quantity } : null;
    })
    .filter(Boolean);
}

function renderCart() {
  const lines = getCartLines();
  cartCount.textContent = lines.reduce((sum, item) => sum + item.quantity, 0);
  cartTotal.textContent = money.format(lines.reduce((sum, item) => sum + item.subtotal, 0));

  if (!lines.length) {
    cartItems.innerHTML = `<p class="muted">Your cart is empty.</p>`;
    return;
  }

  cartItems.innerHTML = lines.map(({ product, quantity, subtotal }) => `
    <div class="cart-line">
      <img src="${product.image}" alt="${product.name}">
      <div>
        <strong>${product.name}</strong>
        <div class="muted">${money.format(subtotal)}</div>
        <div class="cart-actions">
          <button class="qty-button" type="button" data-qty="${product.id}" data-change="-1">-</button>
          <span>${quantity}</span>
          <button class="qty-button" type="button" data-qty="${product.id}" data-change="1">+</button>
        </div>
      </div>
    </div>
  `).join("");
}

function openCart() {
  cartDrawer.classList.add("open");
  cartDrawer.setAttribute("aria-hidden", "false");
  overlay.classList.add("show");
}

function closeCart() {
  cartDrawer.classList.remove("open");
  cartDrawer.setAttribute("aria-hidden", "true");
  overlay.classList.remove("show");
}

function productCard(product) {
  return `
    <article class="product-card">
      <img src="${product.image}" alt="${product.name}">
      <div class="product-card-body">
        <span class="muted">${product.category}</span>
        <h3>${product.name}</h3>
        <p class="muted">${product.shortDescription}</p>
        <span class="price">${money.format(product.price)}</span>
        <div class="button-row">
          <a class="secondary-button" href="#/products/${product.id}">Details</a>
          <button class="primary-button" type="button" data-add="${product.id}">Add to cart</button>
        </div>
      </div>
    </article>
  `;
}

function renderProducts() {
  app.innerHTML = `
    <section class="hero">
      <div>
        <h1>Thoughtful everyday goods, ready to ship.</h1>
        <p>Browse a compact catalog, inspect product details, add items to your cart, and place a processing order through the Express backend.</p>
        <a class="primary-button" href="#products">Shop products</a>
      </div>
      <div class="hero-panel">
        <strong>Featured categories</strong>
        <p class="muted">Home office, accessories, kitchen, electronics, stationery, and decor.</p>
      </div>
    </section>
    <section id="products">
      <div class="toolbar">
        <h2>Products</h2>
        <input id="searchInput" class="search" type="search" placeholder="Search products">
      </div>
      <div id="productGrid" class="product-grid"></div>
    </section>
  `;
  const grid = document.querySelector("#productGrid");
  const search = document.querySelector("#searchInput");
  const paint = () => {
    const term = search.value.trim().toLowerCase();
    const filtered = products.filter((product) => {
      return [product.name, product.category, product.shortDescription].join(" ").toLowerCase().includes(term);
    });
    grid.innerHTML = filtered.map(productCard).join("") || `<p class="muted">No products found.</p>`;
  };
  search.addEventListener("input", paint);
  paint();
}

function renderProductDetails(id) {
  const product = products.find((item) => item.id === id);
  if (!product) {
    app.innerHTML = `<section class="panel"><h1>Product not found</h1><a class="primary-button" href="#/">Back to products</a></section>`;
    return;
  }

  app.innerHTML = `
    <section class="detail-layout">
      <img class="detail-image panel" src="${product.image}" alt="${product.name}">
      <div class="detail-copy panel">
        <a class="muted" href="#/">Back to products</a>
        <span class="muted">${product.category}</span>
        <h1>${product.name}</h1>
        <strong class="price">${money.format(product.price)}</strong>
        <p>${product.description}</p>
        <p class="muted">${product.stock} in stock</p>
        <button class="primary-button" type="button" data-add="${product.id}">Add to cart</button>
      </div>
    </section>
  `;
}

function renderAuth() {
  app.innerHTML = `
    <section class="auth-grid">
      <form id="loginForm" class="panel form">
        <h1>Login</h1>
        <label>Email<input name="email" type="email" required></label>
        <label>Password<input name="password" type="password" required></label>
        <button class="primary-button" type="submit">Login</button>
        <div id="loginMessage" class="message"></div>
      </form>
      <form id="registerForm" class="panel form">
        <h1>Create account</h1>
        <label>Name<input name="name" required></label>
        <label>Email<input name="email" type="email" required></label>
        <label>Password<input name="password" type="password" required minlength="6"></label>
        <button class="primary-button" type="submit">Register</button>
        <div id="registerMessage" class="message"></div>
      </form>
    </section>
  `;

  document.querySelector("#loginForm").addEventListener("submit", handleAuth("login"));
  document.querySelector("#registerForm").addEventListener("submit", handleAuth("register"));
}

function handleAuth(mode) {
  return async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const message = form.querySelector(".message");
    const formData = Object.fromEntries(new FormData(form).entries());
    message.textContent = "";

    try {
      const data = await api(`/api/auth/${mode}`, {
        method: "POST",
        body: JSON.stringify(formData)
      });
      saveSession(data);
      location.hash = "#/";
    } catch (error) {
      message.textContent = error.message;
    }
  };
}

function renderCheckout() {
  const lines = getCartLines();
  if (!session) {
    app.innerHTML = `<section class="panel"><h1>Login required</h1><p class="muted">Create an account or log in before checkout.</p><a class="primary-button" href="#/auth">Go to login</a></section>`;
    return;
  }
  if (!lines.length) {
    app.innerHTML = `<section class="panel"><h1>Your cart is empty</h1><a class="primary-button" href="#/">Shop products</a></section>`;
    return;
  }

  app.innerHTML = `
    <section class="checkout-grid">
      <form id="checkoutForm" class="panel form">
        <h1>Checkout</h1>
        <label>Full name<input name="name" value="${session.user.name}" required></label>
        <label>Address<input name="address" required></label>
        <label>City<input name="city" required></label>
        <label>ZIP<input name="zip" required></label>
        <button class="primary-button" type="submit">Place order</button>
        <div id="checkoutMessage" class="message"></div>
      </form>
      <div class="panel">
        <h2>Order summary</h2>
        ${lines.map(({ product, quantity, subtotal }) => `
          <div class="total-row"><span>${product.name} x ${quantity}</span><strong>${money.format(subtotal)}</strong></div>
        `).join("")}
        <div class="total-row"><span>Total</span><strong>${money.format(lines.reduce((sum, item) => sum + item.subtotal, 0))}</strong></div>
      </div>
    </section>
  `;

  document.querySelector("#checkoutForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const message = document.querySelector("#checkoutMessage");
    message.textContent = "";
    const shipping = Object.fromEntries(new FormData(event.currentTarget).entries());

    try {
      const data = await api("/api/orders", {
        method: "POST",
        body: JSON.stringify({ items: cart, shipping })
      });
      cart = [];
      saveCart();
      app.innerHTML = `
        <section class="panel">
          <h1>Order placed</h1>
          <p class="muted">Order ${data.order.id} is now ${data.order.status.toLowerCase()}.</p>
          <a class="primary-button" href="#/orders">View orders</a>
        </section>
      `;
      closeCart();
    } catch (error) {
      message.textContent = error.message;
    }
  });
}

async function renderOrders() {
  if (!session) {
    app.innerHTML = `<section class="panel"><h1>Login required</h1><a class="primary-button" href="#/auth">Go to login</a></section>`;
    return;
  }

  try {
    const orders = await api("/api/orders");
    app.innerHTML = `
      <section class="panel">
        <h1>Your orders</h1>
        ${orders.length ? orders.map((order) => `
          <article class="order-card">
            <strong>Order ${order.id}</strong>
            <span class="muted">${new Date(order.createdAt).toLocaleString()} - ${order.status}</span>
            <span>${order.items.map((item) => `${item.name} x ${item.quantity}`).join(", ")}</span>
            <strong>${money.format(order.total)}</strong>
          </article>
        `).join("") : `<p class="muted">No orders yet.</p>`}
      </section>
    `;
  } catch (error) {
    app.innerHTML = `<section class="panel"><h1>Could not load orders</h1><p class="message">${error.message}</p></section>`;
  }
}

function router() {
  const [route, id] = location.hash.replace("#/", "").split("/");
  closeCart();
  if (!route) renderProducts();
  else if (route === "products") renderProductDetails(id);
  else if (route === "auth") renderAuth();
  else if (route === "checkout") renderCheckout();
  else if (route === "orders") renderOrders();
  else renderProducts();
}

document.addEventListener("click", (event) => {
  const addButton = event.target.closest("[data-add]");
  const qtyButton = event.target.closest("[data-qty]");
  if (addButton) addToCart(addButton.dataset.add);
  if (qtyButton) updateQuantity(qtyButton.dataset.qty, Number(qtyButton.dataset.change));
});

cartButton.addEventListener("click", openCart);
closeCartButton.addEventListener("click", closeCart);
overlay.addEventListener("click", closeCart);
authButton.addEventListener("click", () => {
  if (session) {
    saveSession(null);
    location.hash = "#/";
  } else {
    location.hash = "#/auth";
  }
});
window.addEventListener("hashchange", router);

async function start() {
  products = await api("/api/products");
  renderAuthButton();
  renderCart();
  router();
}

start().catch((error) => {
  app.innerHTML = `<section class="panel"><h1>Could not start shop</h1><p class="message">${error.message}</p></section>`;
});
