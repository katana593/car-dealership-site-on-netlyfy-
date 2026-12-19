const $ = (id) => document.getElementById(id);
const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const money = (n) => (n == null ? "Call for price" : "$" + Number(n).toLocaleString("en-US"));
const miles = (n) => (n == null ? "" : Number(n).toLocaleString("en-US") + " mi");

let settings = {};
let vehicles = [];

async function load() {
  try {
    const [s, v] = await Promise.all([fetch("/api/settings"), fetch("/api/vehicles")]);
    settings = await s.json();
    vehicles = await v.json();
  } catch (e) {
    $("grid").innerHTML = '<div class="empty">Could not load vehicles. Refresh the page to try again.</div>';
    return;
  }
  applyBrand();
  fillMakes();
  render();
}

function applyBrand() {
  document.documentElement.style.setProperty("--accent", settings.accent);
  document.title = `${settings.name} | Vehicles for sale`;
  $("brandName").textContent = settings.name;
  if (settings.logo) {
    $("logo").src = settings.logo;
    $("logo").alt = "";
    $("logo").hidden = false;
  }
  $("heroTitle").textContent = settings.tagline;
  $("heroText").textContent = settings.about;
  $("heroAddress").textContent = settings.address;
  const mail = `mailto:${settings.email}`;
  $("heroEmail").href = mail;
  $("visitEmail").href = mail;
  $("visitEmail").textContent = settings.email;
  $("visitAddress").textContent = settings.address;
  $("visitHours").textContent = settings.hours;
  $("visitAbout").textContent = settings.about;
  if (settings.phone) {
    $("visitPhone").href = "tel:" + settings.phone.replace(/[^\d+]/g, "");
    $("visitPhone").textContent = settings.phone;
    $("visitPhone").hidden = false;
  }
  $("footer").textContent = `© ${new Date().getFullYear()} ${settings.name}`;
}

function fillMakes() {
  const makes = [...new Set(vehicles.map((v) => v.make).filter(Boolean))].sort();
  $("make").innerHTML = '<option value="">All makes</option>' + makes.map((m) => `<option>${esc(m)}</option>`).join("");
}

function render() {
  const q = $("q").value.trim().toLowerCase();
  const make = $("make").value;
  const sort = $("sort").value;
  let list = vehicles.filter((v) => {
    const hay = [v.title, v.make, v.model, v.year, v.color].join(" ").toLowerCase();
    return (!q || hay.includes(q)) && (!make || v.make === make);
  });
  const by = {
    new: (a, b) => (b.createdAt || 0) - (a.createdAt || 0),
    low: (a, b) => (a.price ?? 1e12) - (b.price ?? 1e12),
    high: (a, b) => (b.price ?? -1) - (a.price ?? -1),
    miles: (a, b) => (a.mileage ?? 1e12) - (b.mileage ?? 1e12),
  }[sort];
  list.sort((a, b) => (a.status === "sold") - (b.status === "sold") || by(a, b));

  if (!list.length) {
    $("grid").innerHTML = vehicles.length
      ? '<div class="empty" style="grid-column:1/-1">No vehicles match your search. Clear the filters to see everything.</div>'
      : '<div class="empty" style="grid-column:1/-1">New vehicles are coming soon. Check back or email us.</div>';
    return;
  }
  $("grid").innerHTML = list
    .map((v) => {
      const img = v.images?.[0]
        ? `<img src="${esc(v.images[0])}" alt="${esc(v.title)}" loading="lazy">`
        : '<div class="noimg">No photo yet</div>';
      const badge =
        v.status === "sold" ? '<span class="badge sold">Sold</span>'
        : v.status === "pending" ? '<span class="badge pending">Sale pending</span>'
        : v.featured ? '<span class="badge">Featured</span>' : "";
      const specs = [v.year, miles(v.mileage), v.transmission, v.fuel].filter(Boolean).join(", ");
      return `<button class="card" type="button" data-id="${esc(v.id)}">
        <div class="thumb">${img}${badge}</div>
        <div class="card-body">
          <h3>${esc(v.title)}</h3>
          <div class="price">${money(v.price)}</div>
          <div class="specs">${esc(specs)}</div>
        </div></button>`;
    })
    .join("");
}

function openDetail(id) {
  const v = vehicles.find((x) => x.id === id);
  if (!v) return;
  const imgs = v.images?.length ? v.images : [];
  const rows = [
    ["Year", v.year], ["Make", v.make], ["Model", v.model], ["Mileage", miles(v.mileage)],
    ["Transmission", v.transmission], ["Fuel", v.fuel], ["Color", v.color],
  ].filter(([, val]) => val);
  const subject = encodeURIComponent(`Question about: ${v.title}`);
  const body = encodeURIComponent(`Hi, I'm interested in the ${v.title}. Is it still available?`);
  $("detailBody").innerHTML = `
    <div class="detail-grid">
      <div class="gallery">
        <div class="main">${imgs[0] ? `<img id="mainImg" src="${esc(imgs[0])}" alt="${esc(v.title)}">` : ""}</div>
        ${imgs.length > 1 ? `<div class="thumbs">${imgs
          .map((u, i) => `<button type="button" data-src="${esc(u)}" aria-label="Photo ${i + 1}" ${i === 0 ? 'aria-current="true"' : ""}><img src="${esc(u)}" alt=""></button>`)
          .join("")}</div>` : ""}
      </div>
      <div class="detail-info">
        <h2>${esc(v.title)}</h2>
        <div class="price">${money(v.price)}${v.status === "sold" ? " (sold)" : v.status === "pending" ? " (sale pending)" : ""}</div>
        <dl>${rows.map(([k, val]) => `<dt>${k}</dt><dd>${esc(val)}</dd>`).join("")}</dl>
        ${v.description ? `<p>${esc(v.description)}</p>` : ""}
        <p><strong>See it at:</strong> ${esc(settings.address)}</p>
        <a class="btn" href="mailto:${esc(settings.email)}?subject=${subject}&body=${body}">Email about this vehicle</a>
      </div>
    </div>`;
  const d = $("detail");
  d.showModal();
  d.scrollTop = 0;
}

$("grid").addEventListener("click", (e) => {
  const card = e.target.closest(".card");
  if (card) openDetail(card.dataset.id);
});
$("detailBody").addEventListener("click", (e) => {
  const b = e.target.closest(".thumbs button");
  if (!b) return;
  $("mainImg").src = b.dataset.src;
  document.querySelectorAll(".thumbs button").forEach((x) => x.removeAttribute("aria-current"));
  b.setAttribute("aria-current", "true");
});
$("closeDetail").addEventListener("click", () => $("detail").close());
$("detail").addEventListener("click", (e) => { if (e.target === $("detail")) $("detail").close(); });
["q", "make", "sort"].forEach((id) => $(id).addEventListener("input", render));

load();
