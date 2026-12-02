import { apiRequest, ApiError } from "./api-client.js";
import { sendSignedBrowserPhoto } from "./browser-media-upload-policy.js";
import { renderSafeErrorState } from "./safe-error-state.js";

export function money(cents, kind) {
  if (kind === "donation") return "Doação";
  if (kind === "exchange") return "Troca";
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format((cents ?? 0) / 100);
}

function approvedAsset(item) {
  const brand = String(item.brand ?? item.title ?? "").toLocaleLowerCase("pt-BR");
  if (brand.includes("huggies")) return "huggies-approved.png";
  if (brand.includes("babysec")) return "babysec-approved.png";
  if (brand.includes("mamypoko")) return "mamypoko-approved.png";
  return "pampers-approved.png";
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character]);
}

function listingCondition(item) {
  if (item.package_condition === 'sealed') return 'Pacote fechado';
  if (item.kind === 'donation' && item.package_condition === 'open') return 'Pacote aberto';
  return 'Condição não confirmada';
}

function listingStatus(item) {
  const labels = { published: 'Disponível', unavailable: 'Indisponível', completed: 'Finalizado' };
  const label = labels[item.status];
  if (!label) return '';
  const tone = item.status === 'unavailable' ? ' warn' : item.status === 'completed' ? ' info' : '';
  return `<span class="badge${tone}" data-listing-status="${item.status}">${label}</span>`;
}

export function renderListingCard(item, surface) {
  const href = surface === "site" ? `/site/detail?id=${encodeURIComponent(item.id)}` : `/app/listing?id=${encodeURIComponent(item.id)}`;
  const proximity = item.distance_km == null ? "" : ` · ${Number(item.distance_km).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} km`;
  const condition = `<span class="badge info">${listingCondition(item)}</span>`;
  const status = listingStatus(item);
  if (surface === "site") {
    return `<article class="product-card" data-live-listing="${escapeHtml(item.id)}"><div class="product-image approved-product-stage"><img class="approved-product" src="/source/assets/approved/${approvedAsset(item)}" alt=""></div><div class="product-body"><span class="badge">${item.kind === "sale" ? "Venda" : item.kind === "exchange" ? "Troca" : "Doação"}</span>${condition}${status}<h3>${escapeHtml(item.title)}</h3><p>${escapeHtml(item.size ?? "Tamanho não informado")} · ${Number(item.quantity)} unidades${proximity}</p><div class="price">${money(item.price_cents, item.kind)}</div><a class="button secondary block small" href="${href}">Ver detalhes</a></div></article>`;
  }
  return `<a class="phone-card" data-live-listing="${escapeHtml(item.id)}" href="${href}"><img class="phone-thumb" src="/source/assets/approved/${approvedAsset(item)}" alt=""><div><span class="result-deal">${item.kind === "sale" ? "Venda" : item.kind === "exchange" ? "Troca" : "Doação"}</span> ${condition} ${status}<h3>${escapeHtml(item.title)}</h3><p>${escapeHtml(item.size ?? "Tamanho não informado")} · ${Number(item.quantity)} unidades${proximity}</p><strong>${money(item.price_cents, item.kind)}</strong></div><button class="favorite" type="button" data-live-favorite="${escapeHtml(item.id)}" aria-label="Favoritar" aria-pressed="false">♡</button></a>`;
}

export async function loadLiveSearch({ surface, query = "", kind = "", size = "", category = "", latitude = null, longitude = null, radiusKm = null }) {
  const params = new URLSearchParams();
  if (query) params.set("query", query);
  if (kind) params.set("kind", { Venda: "sale", Troca: "exchange", Doação: "donation" }[kind] ?? kind);
  if (size) params.set("size", size);
  if (category) params.set("category", category);
  if (latitude != null && longitude != null) {
    params.set("latitude", latitude);
    params.set("longitude", longitude);
    params.set("radiusKm", radiusKm ?? 25);
  }
  const { items } = await apiRequest(`/v1/listings?${params}`);
  return { items, markup: items.map((item) => renderListingCard(item, surface)).join("") };
}

export async function renderSiteSearch() {
  const grid = document.querySelector(".product-grid");
  const input = document.querySelector("#q");
  if (!grid || !input) return;
  const kindFilter = document.querySelector('#site-filter-kind');
  const categoryFilter = document.querySelector('#site-filter-category');
  const sizeFilter = document.querySelector('#site-filter-size');
  const requested = new URL(window.location.href).searchParams;
  const requestedKind = requested.get('kind');
  if (kindFilter && ['sale', 'exchange', 'donation'].includes(requestedKind)) kindFilter.value = requestedKind;
  if (categoryFilter && ['infant', 'swim'].includes(requested.get('category'))) categoryFilter.value = requested.get('category');
  if (sizeFilter && [...sizeFilter.options].some((option) => option.value === requested.get('size'))) sizeFilter.value = requested.get('size');
  let timer, generation = 0;
  async function refresh() {
    clearTimeout(timer);
    const request = ++generation;
    try {
      const { items, markup } = await loadLiveSearch({
        surface: "site", query: input.value.trim(), kind: kindFilter?.value ?? '',
        category: categoryFilter?.value ?? '', size: sizeFilter?.value ?? '',
      });
      if (request !== generation) return;
      grid.innerHTML = items.length ? markup : '<div class="ui-state empty-state"><div class="state-icon">⌕</div><h2>Nenhum anúncio encontrado</h2><p>Tente outro termo de busca.</p></div>';
      document.documentElement.dataset.marketplaceState = items.length ? "live" : "empty";
    } catch (error) {
      if (request !== generation) return;
      document.documentElement.dataset.marketplaceState = error instanceof ApiError && error.code === "network_error" ? "fallback" : "error";
      grid.innerHTML = '<div class="ui-state error-state"><h2>Não foi possível consultar o marketplace</h2><p>Tente novamente em instantes.</p></div>';
    }
  }
  input.addEventListener("input", () => { generation += 1; clearTimeout(timer); timer = setTimeout(refresh, 250); });
  kindFilter?.addEventListener('change', refresh);
  categoryFilter?.addEventListener('change', refresh);
  sizeFilter?.addEventListener('change', refresh);
  await refresh();
}

function currentCoordinates() {
  if (!navigator.geolocation) return Promise.resolve(null);
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), 2_500);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => { clearTimeout(timer); resolve({ latitude: coords.latitude, longitude: coords.longitude, radiusKm: 25 }); },
      () => { clearTimeout(timer); resolve(null); },
      { enableHighAccuracy: false, timeout: 2_000, maximumAge: 300_000 },
    );
  });
}

export async function renderAppSearch({ root = document, search = loadLiveSearch, coordinates = currentCoordinates } = {}) {
  const results = root.querySelector("#app-search-results");
  const button = root.querySelector("#app-search-submit");
  const input = root.querySelector("#app-search-input");
  const type = root.querySelector("#app-filter-type");
  const size = root.querySelector("#app-filter-size");
  if (!results || !button || !input) return;
  let generation = 0;
  root.querySelector("#app-filter-reset")?.addEventListener("click", () => {
    generation += 1;
    input.value = "";
    if (type) type.value = "";
    if (size) size.value = "";
    button.disabled = false;
    button.textContent = "Buscar anúncios";
    results.setAttribute("aria-busy", "false");
    results.innerHTML = '<div class="ui-state empty-state"><div class="state-icon">⌕</div><h2>Faça uma busca</h2><p>Os resultados serão consultados diretamente no marketplace.</p></div>';
    input.focus();
  });
  button.addEventListener("click", async (event) => {
    event.stopImmediatePropagation();
    if (button.disabled) return;
    const request = ++generation;
    const filters = { surface: "app", query: input.value.trim(), kind: type?.value, size: size?.value };
    button.disabled = true;
    results.setAttribute("aria-busy", "true");
    results.innerHTML = '<div class="ui-state loading-state" role="status"><div class="skeleton-stack"><i></i><i></i><i></i></div><p>Buscando itens próximos...</p></div>';
    try {
      const location = await coordinates();
      if (request !== generation) return;
      const { items, markup } = await search({ ...filters, ...location });
      if (request !== generation) return;
      results.innerHTML = items.length ? `<div class="section-head compact"><h2>${items.length} resultados</h2><span class="muted">Dados reais</span></div><div class="phone-list">${markup}</div>` : '<div class="ui-state empty-state"><div class="state-icon">⌕</div><h2>Nenhum item encontrado</h2><p>Tente outro termo ou tamanho.</p></div>';
      bindFavoriteButtons(results);
    } catch (error) {
      if (request !== generation) return;
      renderSafeErrorState(results, {
        heading: "Não foi possível buscar",
        message: error?.message,
      });
    } finally {
      if (request === generation) {
        button.disabled = false;
        button.textContent = "Buscar novamente";
        results.setAttribute("aria-busy", "false");
      }
    }
  }, true);
}

export async function setFavorite(id, saved) {
  return apiRequest(`/v1/favorites/${id}`, { method: saved ? "POST" : "DELETE" });
}

export function bindFavoriteButtons(root = document) {
  root.querySelectorAll("[data-live-favorite]").forEach((button) => button.addEventListener("click", async (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (button.disabled) return;
    const saved = !button.classList.contains("active");
    button.disabled = true;
    try {
      await setFavorite(button.dataset.liveFavorite, saved);
      button.classList.toggle("active", saved);
      button.setAttribute("aria-pressed", String(saved));
      button.textContent = saved ? "♥" : "♡";
    } catch (error) {
      if (error.status === 401) location.pathname = "/app/login";
    } finally {
      button.disabled = false;
    }
  }));
}

export async function renderFavorites({ surface }) {
  const target = surface === "site" ? document.querySelector("#site-favorites-content") : document.querySelector(".phone-list");
  if (!target) return;
  try {
    const { items } = await apiRequest("/v1/favorites");
    target.innerHTML = items.length
      ? `<div class="${surface === "site" ? "product-grid" : "phone-list"}">${items.map((item) => renderListingCard(item, surface)).join("")}</div>`
      : '<div class="ui-state empty-state"><div class="state-icon">♡</div><h2>Nenhum favorito salvo</h2><p>Os anúncios favoritados aparecerão aqui.</p></div>';
    target.querySelectorAll("[data-live-listing]").forEach((card) => {
      const id = card.dataset.liveListing;
      const button = card.querySelector(".favorite");
      if (button) { button.dataset.liveFavorite = id; button.classList.add("active"); button.setAttribute("aria-pressed", "true"); button.textContent = "♥"; }
    });
    bindFavoriteButtons(target);
  } catch (error) {
    if (error.status === 401) location.pathname = surface === "site" ? "/site/login" : "/app/login";
    else target.innerHTML = '<div class="ui-state error-state"><h2>Não foi possível carregar os favoritos</h2><p>Tente novamente em instantes.</p></div>';
  }
}

export async function publishListing(input) {
  return apiRequest("/v1/listings", { method: "POST", body: input });
}

export async function readListingPhoto(storageKey){
  const {media}=await apiRequest('/v1/media/listing-read',{method:'POST',body:{storageKey}});
  return media;
}

export async function uploadListingMedia(file) {
  const { upload } = await apiRequest("/v1/media/uploads", {
    method: "POST",
    body: { contentType: file.type, sizeBytes: file.size },
  });
  // A signed response is not permission for the browser to follow arbitrary
  // redirects or attach its cookies to the destination for a selected photo.
  return sendSignedBrowserPhoto(file, upload);
}

export async function geocodeLocation(address) {
  try {
    const { location } = await apiRequest("/v1/geocoding/resolve", {
      method: "POST", body: { address },
    });
    return location;
  } catch (error) {
    if (error instanceof ApiError && error.code === "provider_not_configured") return null;
    throw error;
  }
}
