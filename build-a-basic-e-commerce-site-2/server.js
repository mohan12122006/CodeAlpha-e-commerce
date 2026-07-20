const express = require("express");
const fs = require("fs/promises");
const path = require("path");
const crypto = require("crypto");

const app = express();
const PORT = process.env.PORT || 3000;
const DB_DIR = path.join(__dirname, "data");
const PUBLIC_DIR = path.join(__dirname, "public");

const files = {
  products: path.join(DB_DIR, "products.json"),
  users: path.join(DB_DIR, "users.json"),
  orders: path.join(DB_DIR, "orders.json")
};

app.use(express.json());
app.use(express.static(PUBLIC_DIR));

async function readJson(file, fallback) {
  try {
    const data = await fs.readFile(file, "utf8");
    return JSON.parse(data);
  } catch (error) {
    if (error.code === "ENOENT") {
      await fs.mkdir(path.dirname(file), { recursive: true });
      await writeJson(file, fallback);
      return fallback;
    }
    throw error;
  }
}

async function writeJson(file, data) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, JSON.stringify(data, null, 2));
}

function createToken() {
  return crypto.randomBytes(24).toString("hex");
}

function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

function verifyPassword(password, storedHash) {
  const [salt, hash] = storedHash.split(":");
  if (!salt || !hash) return false;
  const candidate = crypto.scryptSync(password, salt, 64);
  const stored = Buffer.from(hash, "hex");
  return stored.length === candidate.length && crypto.timingSafeEqual(stored, candidate);
}

async function getUserFromAuth(req) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) return null;
  const users = await readJson(files.users, []);
  return users.find((user) => user.token === token) || null;
}

function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email
  };
}

function requireFields(body, fields) {
  return fields.filter((field) => !String(body[field] || "").trim());
}

app.get("/api/products", async (_req, res, next) => {
  try {
    const products = await readJson(files.products, []);
    res.json(products);
  } catch (error) {
    next(error);
  }
});

app.get("/api/products/:id", async (req, res, next) => {
  try {
    const products = await readJson(files.products, []);
    const product = products.find((item) => item.id === req.params.id);
    if (!product) return res.status(404).json({ message: "Product not found." });
    res.json(product);
  } catch (error) {
    next(error);
  }
});

app.post("/api/auth/register", async (req, res, next) => {
  try {
    const missing = requireFields(req.body, ["name", "email", "password"]);
    if (missing.length) {
      return res.status(400).json({ message: `Missing fields: ${missing.join(", ")}` });
    }

    const users = await readJson(files.users, []);
    const email = req.body.email.trim().toLowerCase();
    if (users.some((user) => user.email === email)) {
      return res.status(409).json({ message: "An account already exists for this email." });
    }

    const user = {
      id: crypto.randomUUID(),
      name: req.body.name.trim(),
      email,
      passwordHash: hashPassword(req.body.password),
      token: createToken(),
      createdAt: new Date().toISOString()
    };

    users.push(user);
    await writeJson(files.users, users);
    res.status(201).json({ user: publicUser(user), token: user.token });
  } catch (error) {
    next(error);
  }
});

app.post("/api/auth/login", async (req, res, next) => {
  try {
    const missing = requireFields(req.body, ["email", "password"]);
    if (missing.length) {
      return res.status(400).json({ message: `Missing fields: ${missing.join(", ")}` });
    }

    const users = await readJson(files.users, []);
    const email = req.body.email.trim().toLowerCase();
    const user = users.find((item) => item.email === email);
    if (!user || !verifyPassword(req.body.password, user.passwordHash)) {
      return res.status(401).json({ message: "Invalid email or password." });
    }

    user.token = createToken();
    await writeJson(files.users, users);
    res.json({ user: publicUser(user), token: user.token });
  } catch (error) {
    next(error);
  }
});

app.get("/api/auth/me", async (req, res, next) => {
  try {
    const user = await getUserFromAuth(req);
    if (!user) return res.status(401).json({ message: "Not authenticated." });
    res.json({ user: publicUser(user) });
  } catch (error) {
    next(error);
  }
});

app.post("/api/orders", async (req, res, next) => {
  try {
    const user = await getUserFromAuth(req);
    if (!user) return res.status(401).json({ message: "Please log in before placing an order." });

    const items = Array.isArray(req.body.items) ? req.body.items : [];
    const shipping = req.body.shipping || {};
    const missing = requireFields(shipping, ["name", "address", "city", "zip"]);
    if (!items.length) return res.status(400).json({ message: "Cart is empty." });
    if (missing.length) {
      return res.status(400).json({ message: `Missing shipping fields: ${missing.join(", ")}` });
    }

    const products = await readJson(files.products, []);
    const orderItems = [];

    for (const item of items) {
      const product = products.find((entry) => entry.id === item.productId);
      const quantity = Number.parseInt(item.quantity, 10);
      if (!product || Number.isNaN(quantity) || quantity < 1) {
        return res.status(400).json({ message: "Cart contains an invalid item." });
      }
      orderItems.push({
        productId: product.id,
        name: product.name,
        price: product.price,
        quantity,
        subtotal: Number((product.price * quantity).toFixed(2))
      });
    }

    const total = Number(orderItems.reduce((sum, item) => sum + item.subtotal, 0).toFixed(2));
    const orders = await readJson(files.orders, []);
    const order = {
      id: crypto.randomUUID(),
      userId: user.id,
      items: orderItems,
      total,
      shipping: {
        name: shipping.name.trim(),
        address: shipping.address.trim(),
        city: shipping.city.trim(),
        zip: shipping.zip.trim()
      },
      status: "Processing",
      createdAt: new Date().toISOString()
    };

    orders.push(order);
    await writeJson(files.orders, orders);
    res.status(201).json({ order });
  } catch (error) {
    next(error);
  }
});

app.get("/api/orders", async (req, res, next) => {
  try {
    const user = await getUserFromAuth(req);
    if (!user) return res.status(401).json({ message: "Not authenticated." });
    const orders = await readJson(files.orders, []);
    res.json(orders.filter((order) => order.userId === user.id));
  } catch (error) {
    next(error);
  }
});

app.use((_req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, "index.html"));
});

app.use((error, _req, res, _next) => {
  console.error(error);
  res.status(500).json({ message: "Something went wrong on the server." });
});

app.listen(PORT, () => {
  console.log(`ShopEase running at http://localhost:${PORT}`);
});
