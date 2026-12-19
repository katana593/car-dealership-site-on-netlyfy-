import { getStore } from "@netlify/blobs";

const DEFAULT_SETTINGS = {
  name: "Katana Motors",
  tagline: "Quality used vehicles, ready to drive",
  about: "Browse our current inventory, then email us or stop by the lot to see a vehicle in person.",
  email: "ayubronokatanaoffshore@gmail.com",
  phone: "",
  address: "Diamond Plaza",
  hours: "",
  accent: "#F2C230",
  logo: "",
};

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

const isAdmin = (req) => {
  const pw = process.env.ADMIN_PASSWORD;
  return Boolean(pw) && req.headers.get("x-admin-password") === pw;
};

const str = (v, max = 500) => String(v ?? "").slice(0, max);
const num = (v) => (v === "" || v == null || isNaN(Number(v)) ? null : Number(v));

function cleanVehicle(input, existing = {}) {
  return {
    ...existing,
    title: str(input.title, 120),
    make: str(input.make, 60),
    model: str(input.model, 60),
    year: num(input.year),
    price: num(input.price),
    mileage: num(input.mileage),
    transmission: str(input.transmission, 40),
    fuel: str(input.fuel, 40),
    color: str(input.color, 40),
    description: str(input.description, 4000),
    images: Array.isArray(input.images) ? input.images.slice(0, 12).map((u) => str(u, 200)) : [],
    status: ["available", "pending", "sold"].includes(input.status) ? input.status : "available",
    featured: Boolean(input.featured),
  };
}

export default async (req) => {
  const url = new URL(req.url);
  const parts = url.pathname.replace(/^\/api\/?/, "").split("/").filter(Boolean);
  const [resource, id] = parts;
  const method = req.method;

  const data = getStore("dealership");
  const images = getStore("images");

  try {
    // ---- Login check ----
    if (resource === "login" && method === "POST") {
      if (!process.env.ADMIN_PASSWORD) {
        return json({ error: "ADMIN_PASSWORD is not set in Netlify environment variables." }, 500);
      }
      return isAdmin(req) ? json({ ok: true }) : json({ error: "Wrong password." }, 401);
    }

    // ---- Settings (branding) ----
    if (resource === "settings") {
      if (method === "GET") {
        const saved = (await data.get("settings", { type: "json" })) || {};
        return json({ ...DEFAULT_SETTINGS, ...saved });
      }
      if (method === "PUT") {
        if (!isAdmin(req)) return json({ error: "Unauthorized" }, 401);
        const body = await req.json();
        const next = {};
        for (const key of Object.keys(DEFAULT_SETTINGS)) {
          next[key] = str(body[key] ?? DEFAULT_SETTINGS[key], key === "about" ? 1000 : 200);
        }
        if (!/^#[0-9a-fA-F]{6}$/.test(next.accent)) next.accent = DEFAULT_SETTINGS.accent;
        await data.setJSON("settings", next);
        return json(next);
      }
    }

    // ---- Vehicles ----
    if (resource === "vehicles") {
      if (method === "GET" && !id) {
        const { blobs } = await data.list({ prefix: "vehicle:" });
        const all = (await Promise.all(blobs.map((b) => data.get(b.key, { type: "json" })))).filter(Boolean);
        all.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        return json(all);
      }
      if (method === "GET" && id) {
        const v = await data.get(`vehicle:${id}`, { type: "json" });
        return v ? json(v) : json({ error: "Not found" }, 404);
      }
      if (!isAdmin(req)) return json({ error: "Unauthorized" }, 401);

      if (method === "POST" && !id) {
        const body = await req.json();
        const newId = crypto.randomUUID();
        const vehicle = { ...cleanVehicle(body), id: newId, createdAt: Date.now() };
        if (!vehicle.title) return json({ error: "Title is required." }, 400);
        await data.setJSON(`vehicle:${newId}`, vehicle);
        return json(vehicle, 201);
      }
      if (method === "PUT" && id) {
        const existing = await data.get(`vehicle:${id}`, { type: "json" });
        if (!existing) return json({ error: "Not found" }, 404);
        const body = await req.json();
        const vehicle = cleanVehicle(body, existing);
        if (!vehicle.title) return json({ error: "Title is required." }, 400);
        await data.setJSON(`vehicle:${id}`, vehicle);
        return json(vehicle);
      }
      if (method === "DELETE" && id) {
        const existing = await data.get(`vehicle:${id}`, { type: "json" });
        if (existing) {
          for (const u of existing.images || []) {
            const m = u.match(/^\/api\/image\/([\w-]+)$/);
            if (m) await images.delete(m[1]);
          }
        }
        await data.delete(`vehicle:${id}`);
        return json({ ok: true });
      }
    }

    // ---- Images ----
    if (resource === "upload" && method === "POST") {
      if (!isAdmin(req)) return json({ error: "Unauthorized" }, 401);
      const type = req.headers.get("content-type") || "";
      if (!type.startsWith("image/")) return json({ error: "Only images are allowed." }, 400);
      const buf = await req.arrayBuffer();
      if (buf.byteLength > 5 * 1024 * 1024) return json({ error: "Image is over 5 MB." }, 413);
      const imageId = crypto.randomUUID();
      await images.set(imageId, buf, { metadata: { contentType: type } });
      return json({ url: `/api/image/${imageId}` }, 201);
    }

    if (resource === "image" && id && method === "GET") {
      const res = await images.getWithMetadata(id, { type: "arrayBuffer" });
      if (!res) return new Response("Not found", { status: 404 });
      return new Response(res.data, {
        headers: {
          "content-type": res.metadata?.contentType || "image/jpeg",
          "cache-control": "public, max-age=31536000, immutable",
        },
      });
    }

    return json({ error: "Not found" }, 404);
  } catch (err) {
    console.error(err);
    return json({ error: "Server error. Check the function logs in Netlify." }, 500);
  }
};

export const config = { path: "/api/*" };
