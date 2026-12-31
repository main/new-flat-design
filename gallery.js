"use strict";
const $ = id => document.getElementById(id);
const photo = $("photo");
const viewer = $("view");
const overview = $("all");
const rail = $("rail");
const rooms = $("rooms");
const number = n => String(n).padStart(2, "0");
const path = (i, dir = "full") => "images/" + dir + "/" + (views[i][5] || views[i][0]) + ".webp";
const buttons = [];
const roomTabs = new Map();
let index = 0;
let currentGroup;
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

views.forEach(([slug, room, title], i) => {
  if (!roomTabs.has(room)) {
    const link = button(rooms, room, () => go(i));
    link.textContent = room;
    roomTabs.set(room, link);
    const heading = document.createElement("h3");
    heading.textContent = room;
    currentGroup = document.createElement("div");
    currentGroup.className = "group";
    $("overview").append(heading, currentGroup);
  }
  const name = room + " · " + title;
  const select = () => { if (overview.open) overview.close(); go(i); };
  const thumb = button(rail, name, select);
  const card = button(currentGroup, name, select);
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

function center(parent, el, smooth) {
  const x = el.getBoundingClientRect().left - parent.getBoundingClientRect().left;
  if (!parent.clientWidth) return;
  const left = parent.scrollLeft + x + (el.offsetWidth - parent.clientWidth) / 2;
  parent.scrollTo({left, behavior: smooth && !matchMedia("(prefers-reduced-motion: reduce)").matches ? "smooth" : "auto"});
}

// Coalesce rapid swipes so WebKit can keep the address on the current view.
let hashTimer;
let lastHashUpdate = -Infinity;
function syncHash() {
  const hash = "#" + views[index][0];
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
  index = (n + views.length) % views.length;
  const [, room, title] = views[index];
  $("zone").textContent = room;
  $("caption").textContent = title;
  $("position").textContent = number(index + 1);
  document.title = title + " · Дом у реки";
  const file = path(index);
  if (photo.getAttribute("src") !== file) {
    photo.classList.remove("change");
    photo.src = file;
  }
  photo.alt = room + " · " + title;
  $("backdrop").style.backgroundImage = 'url("' + path(index, "thumb") + '")';
  buttons.forEach((pair, i) => pair.forEach(btn => btn.setAttribute("aria-current", String(i === index))));
  roomTabs.forEach((el, key) => el.setAttribute("aria-current", String(key === room)));
  center(rooms, roomTabs.get(room), updateUrl);
  center(rail, buttons[index][0], updateUrl);
  if (updateUrl) syncHash();
  for (const i of [(index + 1) % views.length, (index + views.length - 1) % views.length]) {
    const prefetch = new Image();
    prefetch.fetchPriority = "low";
    prefetch.src = path(i);
  }
}
function fromHash() {
  const oldName = location.hash.slice(1);
  const name = oldName === "studio" ? "kids" : oldName === "workbench" ? "desk" : oldName;
  go(Math.max(0, views.findIndex(view => view[0] === name)), oldName !== name);
}
photo.onload = () => photo.classList.add("change");
photo.onerror = () => showNotice("Не удалось загрузить этот вид");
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
    center(rooms, roomTabs.get(views[index][1]), false);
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
  const url = new URL(location.href);
  url.hash = views[index][0];
  try {
    await navigator.clipboard.writeText(url.href);
    showNotice("Ссылка на этот вид скопирована");
  } catch {
    window.prompt("Ссылка на этот вид", url.href);
  }
};
