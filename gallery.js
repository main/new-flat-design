"use strict";
const $ = id => document.getElementById(id);
const photo = $("photo");
const viewer = $("view");
const overview = $("all");
const rail = $("rail");
const rooms = $("rooms");
const number = n => String(n).padStart(2, "0");
const apartments = $("apartments");
const links = new Map();
let house;
let views;

function path(i, dir = "full") {
  const folder = house === "b" ? "" : house + "/";
  const file = views[i][5] || views[i][0];
  const src = "images/" + folder + dir + "/" + file + ".webp";
  return window.galleryFiles?.[src] || src;
}

function address(key, slug) {
  return "#" + (key === "b" ? "" : key + "/") + slug;
}

function labelOf({building, number}) {
  return "Дом " + building + (number ? " · кв. " + number : "");
}

function pageLabel(home) {
  return labelOf(home) + " · " + home.floor + " этаж";
}

function prepareLinks() {
  for (const [key, home] of Object.entries(homes)) {
    if (!home.views.length) continue;
    const link = document.createElement("a");
    const heading = document.createElement("strong");
    heading.textContent = labelOf(home);
    const detail = document.createElement("span");
    detail.textContent = home.floor + " этаж · " + home.area + " м²";
    const separator = document.createElement("i");
    separator.textContent = " · ";
    link.append(heading, separator, detail);
    link.setAttribute("aria-label", link.textContent);
    apartments.append(link);
    links.set(key, link);
  }
  apartments.hidden = links.size < 2;
}

// Some angles cover a different set of objects in different apartments.
const relatedViews = {
  fridge: "hall-fridge", "hall-fridge": "fridge", hall: "hall-fridge", robot: "hall-fridge", shelves: "laundry",
  plants: "kitchen", piano: "kids"
};

// Prefer a matching angle, then a related subject, then the same room.
function updateLinks([slug, room]) {
  for (const [key, link] of links) {
    const list = homes[key].views;
    const alternative = key === "a19" && slug === "storage" ? "hall" : relatedViews[slug];
    const view = list.find(v => v[0] === slug)
      || list.find(v => v[0] === alternative)
      || list.find(v => v[1] === room) || list[0];
    link.href = address(key, view[0]);
    link.setAttribute("aria-current", key === house ? "page" : "false");
  }
}
const buttons = [];
const roomTabs = new Map();
let index = 0;
let noticeTimer;

function showNotice(message) {
  clearTimeout(noticeTimer);
  $("notice").textContent = message;
  noticeTimer = setTimeout(() => { $("notice").textContent = ""; }, 2200);
}

function button(parent, label, click) {
  const el = document.createElement("button");
  el.type = "button";
  el.setAttribute("aria-label", label);
  el.onclick = click;
  parent.appendChild(el);
  return el;
}

function openHouse(key) {
  house = key;
  views = homes[key].views;
  buttons.length = 0;
  roomTabs.clear();
  rail.replaceChildren();
  rail.style.setProperty("--frames", views.length);
  rooms.replaceChildren();
  $("overview").replaceChildren();
  document.querySelector(".identity").href = address(key, views[0][0]);
  $("all-title").textContent = "Все виды · " + pageLabel(homes[key]);

  views.forEach(([slug, room, title], i) => {
    if (!roomTabs.has(room)) {
      const link = button(rooms, room, () => go(i));
      link.textContent = room;
      const heading = document.createElement("h3");
      heading.textContent = room;
      const currentGroup = document.createElement("div");
      currentGroup.className = "group";
      roomTabs.set(room, {link, currentGroup});
      $("overview").append(heading, currentGroup);
    }
    const name = room + " · " + title;
    const select = () => { if (overview.open) overview.close(); go(i); };
    const thumb = button(rail, name, select);
    const card = button(roomTabs.get(room).currentGroup, name, select);
    for (const el of [thumb, card]) {
      const image = new Image();
      image.alt = "";
      image.decoding = "async";
      image.src = path(i, "thumb");
      el.appendChild(image);
    }
    card.append(title);
    buttons.push([thumb, card]);
  });
  $("count").textContent = number(views.length);
}

function center(parent, el, smooth) {
  const x = el.getBoundingClientRect().left - parent.getBoundingClientRect().left;
  if (!parent.clientWidth) return;
  const left = parent.scrollLeft + x + (el.offsetWidth - parent.clientWidth) / 2;
  // Long jumps, background previews and reduced motion need an immediate position.
  const animate = smooth && !document.hidden && Math.abs(left - parent.scrollLeft) < parent.clientWidth
    && !matchMedia("(prefers-reduced-motion: reduce)").matches;
  parent.scrollTo({left, behavior: animate ? "smooth" : "auto"});
}

// Coalesce rapid swipes so WebKit can keep the address on the current view.
let hashTimer;
let lastHashUpdate = -Infinity;
function syncHash() {
  const hash = address(house, views[index][0]);
  if (hash === location.hash) return;
  const delay = 360 - (performance.now() - lastHashUpdate);
  if (delay > 0) {
    hashTimer = setTimeout(syncHash, Math.ceil(delay));
    return;
  }
  history.replaceState(null, "", hash);
  lastHashUpdate = performance.now();
}

function go(n, updateUrl = true) {
  clearTimeout(hashTimer);
  const previous = index;
  index = (n + views.length) % views.length;
  const [, room, title] = views[index];
  $("zone").textContent = room;
  $("caption").textContent = title;
  $("position").textContent = number(index + 1);
  document.title = title + " · " + pageLabel(homes[house]) + " · Дом у реки";
  updateLinks(views[index]);
  const file = path(index);
  if (photo.getAttribute("src") !== file) {
    photo.classList.remove("change");
    photo.src = file;
  }
  photo.alt = room + " · " + title;
  $("backdrop").style.backgroundImage = 'url("' + path(index, "thumb") + '")';
  buttons.forEach((pair, i) => pair.forEach(btn => btn.setAttribute("aria-current", String(i === index))));
  roomTabs.forEach(({link}, key) => link.setAttribute("aria-current", String(key === room)));
  const step = updateUrl && Math.abs(index - previous) === 1;
  center(rooms, roomTabs.get(room).link, step);
  center(rail, buttons[index][0], step);
  if (updateUrl) syncHash();
  for (const i of [(index + 1) % views.length, (index + views.length - 1) % views.length]) {
    const prefetch = new Image();
    prefetch.fetchPriority = "low";
    prefetch.src = path(i);
  }
}
function fromHash() {
  const [first, second] = location.hash.slice(1).split("/");
  const key = links.has(first) ? first : "b";
  const oldName = links.has(first) ? second : first;
  const name = oldName === "studio" ? "kids" : oldName === "workbench" ? "desk" : oldName;
  const changed = key !== house;
  if (changed) {
    if (overview.open) overview.close();
    openHouse(key);
  }
  const i = views.findIndex(view => view[0] === name);
  go(Math.max(0, i), false);
  if (location.hash && address(house, views[index][0]) !== location.hash) syncHash();
  if (changed) recenter();
}
photo.onload = () => photo.classList.add("change");
photo.onerror = () => showNotice("Не удалось загрузить этот вид");
prepareLinks();
addEventListener("hashchange", fromHash);
fromHash();

function toggleFocus() {
  const active = document.body.classList.toggle("focus");
  const control = document.querySelector(".mode");
  const name = active ? "Свернуть изображение" : "Развернуть изображение";
  control.querySelector("use").setAttribute("href", active ? "#close" : "#expand");
  control.setAttribute("aria-label", name);
  control.title = name;
  viewer.setAttribute("aria-label", name);
  if (!active) recenter();
}
function recenter() {
  requestAnimationFrame(() => {
    center(rooms, roomTabs.get(views[index][1]).link, false);
    center(rail, buttons[index][0], false);
  });
}
addEventListener("resize", recenter);
document.querySelector(".browse").onclick = () => {
  overview.showModal();
  const item = buttons[index][1];
  item.focus({preventScroll: true});
  const top = item.getBoundingClientRect().top - overview.getBoundingClientRect().top;
  const header = overview.querySelector(".menu").offsetHeight;
  overview.scrollTop += top - header - 62;
};
document.querySelector(".dismiss").onclick = () => overview.close();
overview.onclick = event => {
  const r = overview.getBoundingClientRect();
  if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) overview.close();
};
document.querySelectorAll(".prev").forEach(el => el.onclick = () => go(index - 1));
document.querySelectorAll(".next").forEach(el => el.onclick = () => go(index + 1));
document.querySelector(".mode").onclick = toggleFocus;
addEventListener("keydown", e => {
  if (overview.open || e.ctrlKey || e.metaKey || e.altKey) return;
  const keys = {ArrowLeft:index-1, ArrowRight:index+1, Home:0, End:views.length-1};
  if (Object.hasOwn(keys, e.key)) { e.preventDefault(); go(keys[e.key]); }
  if (e.key === "Escape" && document.body.classList.contains("focus")) toggleFocus();
});

let start = null;
let ignoreClick = false;
viewer.addEventListener("pointerdown", e => {
  if (!e.isPrimary || e.button !== 0) { start = null; return; }
  ignoreClick = false;
  start = [e.clientX, e.clientY, e.pointerId];
  if (viewer.hasPointerCapture && window.PointerEvent && e.isTrusted) viewer.setPointerCapture(e.pointerId);
});
viewer.addEventListener("pointercancel", () => { start = null; });
viewer.addEventListener("pointerup", e => {
  if (!start || start[2] !== e.pointerId) return;
  const dx = e.clientX - start[0];
  const dy = e.clientY - start[1];
  start = null;
  ignoreClick = Math.hypot(dx,dy) > 14;
  if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.4) go(index + (dx < 0 ? 1 : -1));
});
viewer.onclick = e => {
  if (ignoreClick && e.detail) { ignoreClick = false; return; }
  toggleFocus();
};
document.querySelector(".copy").onclick = async () => {
  const offline = location.protocol === "file:";
  const url = new URL(offline ? "https://lifeschanger.com/" : location.href);
  url.hash = address(house, views[index][0]);
  try {
    await navigator.clipboard.writeText(url.href);
    showNotice("Ссылка на этот вид скопирована");
  } catch {
    window.prompt("Ссылка на этот вид", url.href);
  }
};
