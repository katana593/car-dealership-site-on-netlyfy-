const $ = (id) => document.getElementById(id);
const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

let password = sessionStorage.getItem("adminPw") || "";
let vehicles = [];
let editingId = null;
let images = [];
let logo = "";

const FIELDS = ["title", "make", "model", "year", "price", "mileage", "transmission", "fuel", "color", "status", "description"];

function toast(msg, error = false) {
  const t = document.createElement("div");
  t.className = "toast" + (error ? " error" : "");
  t.textContent = msg;
  document.body.append(t);
  setTimeout(() => t.remove(), 3500);
}

async function api(path, opts = {}) {
  const res = await fetch("/api/" + path, {
    ...opts,
    headers: { "x-admin-password": password, ...(opts.headers || {}) },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Something went wrong.");
  return data;
}
const send = (path, method, body) =>
  api(path, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

/* ---------- Login ---------- */
async function tryLogin(pw) {
  password = pw;
  try {
    await api("login", { method: "POST" });
    sessionStorage.setItem("adminPw", pw);
    $("loginForm").hidden = true;
    $("app").hidden = false;
    await Promise.all([loadVehicles(), loadSettings()]);
    return true;
  } catch (e) {
    password = "";
    sessionStorage.removeItem("adminPw");
    if (pw) toast(e.message, true);
    return false;
  }
}
$("loginForm").addEventListener("submit", (e) => {
  e.preventDefault();
  tryLogin($("pw").value);
});
$("logout").addEventListener("click", () => {
  sessionStorage.removeItem("adminPw");
  location.reload();
});
if (password) tryLogin(password);

/* ---------- Tabs ---------- */
function showTab(v) {
  $("paneV").hidden = !v;
  $("paneB").hidden = v;
  $("tabV").setAttribute("aria-selected", v);
  $("tabB").setAttribute("aria-selected", !v);
}
$("tabV").onclick = () => showTab(true);
$("tabB").onclick = () => showTab(false);

/* ---------- Image helpers ---------- */
function resizeImage(file, max = 1600) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * scale);
      c.height = Math.round(img.height * scale);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      c.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not read that image."))), "image/jpeg", 0.85);
    };
    img.onerror = () => reject(new Error("Could not read that image."));
    img.src = url;
  });
}
async function uploadFile(file) {
  const blob = await resizeImage(file);
  const res = await api("upload", { method: "POST", headers: { "content-type": "image/jpeg" }, body: blob });
  return res.url;
}

function renderImgs() {
  $("imgList").innerHTML = images
    .map(
      (u, i) => `<div class="im"><img src="${esc(u)}" alt="Photo ${i + 1}">
        ${i === 0 ? '<span class="first">Cover</span>' : ""}
        <button type="button" data-i="${i}" aria-label="Remove photo ${i + 1}">×</button></div>`
    )
    .join("");
}
$("imgList").addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  images.splice(Number(b.dataset.i), 1);
  renderImgs();
});
$("f_files").addEventListener("change", async (e) => {
  const files = [...e.target.files];
  if (!files.length) return;
  $("saveBtn").disabled = true;
  try {
    for (const f of files) images.push(await uploadFile(f));
    renderImgs();
  } catch (err) {
    toast(err.message, true);
  }
  $("saveBtn").disabled = false;
  e.target.value = "";
});

/* ---------- Vehicles ---------- */
async function loadVehicles() {
  vehicles = await api("vehicles");
  const list = $("vlist");
  if (!vehicles.length) {
    list.innerHTML = '<div class="empty">No vehicles yet. Post your first one above.</div>';
    return;
  }
  list.innerHTML = vehicles
    .map(
      (v) => `<div class="vrow">
      ${v.images?.[0] ? `<img src="${esc(v.images[0])}" alt="">` : '<div class="ph"></div>'}
      <div class="info"><strong>${esc(v.title)}<span class="status ${esc(v.status)}">${esc(v.status)}</span></strong>
        <span>${v.price != null ? "$" + Number(v.price).toLocaleString("en-US") : "No price"}</span></div>
      <button class="btn small ghost" data-edit="${esc(v.id)}" type="button">Edit</button>
      <button class="btn small danger" data-del="${esc(v.id)}" type="button">Delete</button></div>`
    )
    .join("");
}

function resetForm() {
  editingId = null;
  images = [];
  $("vForm").reset();
  $("formTitle").textContent = "Post a new vehicle";
  $("saveBtn").textContent = "Publish vehicle";
  $("cancelEdit").hidden = true;
  renderImgs();
}
$("cancelEdit").onclick = resetForm;

$("vlist").addEventListener("click", async (e) => {
  const ed = e.target.closest("[data-edit]");
  const del = e.target.closest("[data-del]");
  if (ed) {
    const v = vehicles.find((x) => x.id === ed.dataset.edit);
    editingId = v.id;
    FIELDS.forEach((f) => ($("f_" + f).value = v[f] ?? ""));
    $("f_featured").checked = !!v.featured;
    images = [...(v.images || [])];
    renderImgs();
    $("formTitle").textContent = "Edit vehicle";
    $("saveBtn").textContent = "Save changes";
    $("cancelEdit").hidden = false;
    $("vForm").scrollIntoView({ behavior: "smooth" });
  }
  if (del && confirm("Delete this vehicle and its photos? This cannot be undone.")) {
    try {
      await api("vehicles/" + del.dataset.del, { method: "DELETE" });
      toast("Deleted");
      if (editingId === del.dataset.del) resetForm();
      loadVehicles();
    } catch (err) {
      toast(err.message, true);
    }
  }
});

$("vForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const body = { images, featured: $("f_featured").checked };
  FIELDS.forEach((f) => (body[f] = $("f_" + f).value));
  $("saveBtn").disabled = true;
  try {
    if (editingId) await send("vehicles/" + editingId, "PUT", body);
    else await send("vehicles", "POST", body);
    toast(editingId ? "Saved" : "Published");
    resetForm();
    loadVehicles();
  } catch (err) {
    toast(err.message, true);
  }
  $("saveBtn").disabled = false;
});

/* ---------- Branding ---------- */
const SFIELDS = ["name", "tagline", "about", "email", "phone", "address", "hours", "accent"];
async function loadSettings() {
  const s = await api("settings");
  SFIELDS.forEach((f) => ($("s_" + f).value = s[f] ?? ""));
  logo = s.logo || "";
  renderLogo();
}
function renderLogo() {
  $("logoPreview").innerHTML = logo
    ? `<div class="im"><img src="${esc(logo)}" alt="Logo"><button type="button" aria-label="Remove logo" id="rmLogo">×</button></div>`
    : "";
  const rm = $("rmLogo");
  if (rm) rm.onclick = () => { logo = ""; renderLogo(); };
}
$("s_logofile").addEventListener("change", async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  try {
    logo = await uploadFile(f);
    renderLogo();
  } catch (err) {
    toast(err.message, true);
  }
  e.target.value = "";
});
$("sForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const body = { logo };
  SFIELDS.forEach((f) => (body[f] = $("s_" + f).value));
  try {
    await send("settings", "PUT", body);
    toast("Saved. Your website is updated.");
  } catch (err) {
    toast(err.message, true);
  }
});
