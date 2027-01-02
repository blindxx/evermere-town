// The page in public/index.html, with just enough of a browser to run its
// scripts. They load in the page's own order, so a new one needs no change here.
const vm = require("node:vm"),
  fs = require("node:fs"),
  path = require("node:path"),
  crypto = require("node:crypto");
const { seeded } = require("./random");
const read = (name) => fs.readFileSync(path.join(__dirname, "../../public", name), "utf8");
const html = read("index.html");
// deployment-mode.js is written during a build. Its two values are options below.
const scripts = [...html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g)]
  .map((m) => m[1])
  .filter((name) => name !== "deployment-mode.js")
  .map((name) => new vm.Script(read(name), { filename: name }));
const tabs = [...html.matchAll(/data-mobile-tab="(\w+)"/g)].map((m) => m[1]);

function classList() {
  const names = new Set();
  return {
    added: [], // Every class ever added, to count how often something restarts.
    add(name) {
      names.add(name);
      this.added.push(name);
    },
    remove(name) {
      names.delete(name);
    },
    contains: (name) => names.has(name),
    toggle(name, on = !names.has(name)) {
      if (on) this.add(name);
      else this.remove(name);
      return on;
    },
  };
}
// Options: live and scope are what deployment-mode.js would set, so without them
// the page opens as if that file were missing. mobile and reducedMotion are the
// starting media, and without mobile the browser has no matchMedia. now is a
// clock, as a function. Without their own versions, using sessionStorage or the
// network throws.
function openPage({
  live,
  scope,
  search = "",
  mobile,
  reducedMotion = false,
  now,
  localStorage,
  sessionStorage,
  fetch,
} = {}) {
  const elements = {},
    frames = [],
    timers = [],
    events = {};
  const calls = { scrolls: 0, reveals: 0, focus: [], network: 0, session: 0 };
  const context = new Proxy(
    {
      measureText: (t) => ({ width: t.length * 7 }),
      createLinearGradient: () => ({ addColorStop() {} }),
    },
    {
      get: (o, k) => (k in o ? o[k] : () => {}),
      set(o, k, v) {
        o[k] = v;
        return true;
      },
    },
  );
  const make = (id) => ({
    id,
    innerHTML: "",
    textContent: "",
    value: "",
    style: {},
    attrs: {},
    listeners: {},
    dataset: {},
    hidden: false,
    offsetWidth: 1000,
    offsetHeight: 660,
    classList: classList(),
    querySelector: () => null,
    querySelectorAll: () => [],
    getContext: () => context,
    focus() {
      calls.focus.push(id);
    },
    scrollIntoView() {
      this.revealed = true;
      calls.reveals++;
    },
    setAttribute(k, v) {
      this.attrs[k] = v;
    },
    removeAttribute(k) {
      delete this.attrs[k];
    },
    append(child) {
      if (child) child.parentElement = this;
    },
    prepend(child) {
      if (child) child.parentElement = this;
    },
    addEventListener(name, fn) {
      this.listeners[name] = fn;
    },
    getBoundingClientRect: () => ({
      width: 1000,
      height: 660,
      left: 0,
      top: 0,
      right: 1000,
      bottom: 660,
    }),
  });
  // Any id or selector the scripts ask for exists, and stays the same element.
  const elem = (id) => (elements[id] ??= make(id));
  elem("mapTip").parentElement = elem("scene");
  const mobileTabs = tabs.map((view) =>
    Object.assign(elem("tab-" + view), { dataset: { mobileTab: view } }),
  );
  const query = (matches) => ({
    matches,
    addEventListener(name, fn) {
      this.listener = fn;
    },
  });
  const media = { mobile: query(mobile), reducedMotion: query(reducedMotion) };
  const refuse = (count, text) => () => {
    calls[count]++;
    throw Error(text);
  };
  const noSession = refuse("session", "This page must not use the live key");
  const listen = (name, fn) => {
    events[name] = fn;
  };
  const box = {
    ...(live === undefined ? {} : { EVERMERE_LIVE: live }),
    ...(scope === undefined ? {} : { EVERMERE_SANDBOX_SCOPE: scope }),
    console,
    crypto,
    Blob,
    URL,
    Math: Object.create(Math),
    Date: now
      ? class extends Date {
          constructor(...args) {
            super(...(args.length ? args : [now()]));
          }
          static now() {
            return now();
          }
        }
      : Date,
    performance: { now: () => 0 },
    innerWidth: 1200,
    innerHeight: 900,
    document: {
      body: elem("body"),
      getElementById: elem,
      querySelector: elem,
      createElement: make,
      addEventListener: listen,
      querySelectorAll: (selector) => (selector === "[data-mobile-tab]" ? mobileTabs : []),
    },
    window: {
      scrollY: 300,
      location: { search },
      localStorage,
      addEventListener: listen,
      scrollTo() {
        calls.scrolls++;
      },
      matchMedia:
        mobile === undefined
          ? undefined
          : (text) => (text.includes("max-width") ? media.mobile : media.reducedMotion),
    },
    sessionStorage: sessionStorage || {
      getItem: noSession,
      setItem: noSession,
      removeItem: noSession,
    },
    fetch: fetch || (async () => refuse("network", "This page must not use the network")()),
    requestAnimationFrame: (fn) => frames.push(fn),
    setTimeout(fn, delay) {
      timers.push(fn);
      fn.delay = delay;
      return timers.length;
    },
    clearTimeout() {},
    confirm: () => true,
    alert(message) {
      throw Error(message);
    },
  };
  box.Math.random = seeded(7);
  vm.createContext(box);
  for (const script of scripts) script.runInContext(box);
  let clock = 0;
  const run = (code) => vm.runInContext(code, box);
  return {
    elem,
    run,
    calls,
    timers,
    events,
    media,
    mobileTabs,
    Math: box.Math,
    town: () => JSON.parse(run("JSON.stringify(s)")),
    // Draw the next frame, this many milliseconds after the last.
    draw(ms = 80) {
      frames.shift()((clock += ms));
    },
  };
}
module.exports = { openPage, read, html };
