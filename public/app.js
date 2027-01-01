const { LOC, PEOPLE, EVENTS, day, hour, mood, relation, pair } = Town,
  $ = (id) => document.getElementById(id);
const liveDeployment = globalThis.EVERMERE_LIVE === true;
const sandboxMode =
  !liveDeployment || /(?:^|[?&])sandbox=1(?:&|$)/.test(window.location?.search || "");
const SESSION_KEY = "evermere.cloud.key";
let accessKey = "",
  s = Town.fresh(),
  selected = 0,
  edition = null,
  expandedEdition = null,
  last = performance.now(),
  hover = -1;
let connected = false,
  loading = false,
  revision = -1,
  generation = 0,
  pollTimer = null,
  queue = Promise.resolve(),
  backlog = 0,
  sandboxStore = null;
if (!sandboxMode)
  try {
    accessKey = sessionStorage.getItem(SESSION_KEY) || "";
  } catch {}
const cues = TownMotion.encounterCues();
function cloudStatus(t) {
  $("saveStatus").textContent = t;
}
function showGate(message = "") {
  cues.clear();
  connected = false;
  document.body.classList.add("locked");
  $("cloudGate").hidden = false;
  $("gateStatus").textContent = message;
}
function hideGate() {
  connected = true;
  document.body.classList.remove("locked");
  $("cloudGate").hidden = true;
  $("gateStatus").textContent = "";
}
function clearKey() {
  generation++;
  accessKey = "";
  revision = -1;
  try {
    sessionStorage.removeItem(SESSION_KEY);
  } catch {}
  if (pollTimer) clearTimeout(pollTimer);
  showGate("");
}
async function request(action = null) {
  const currentGeneration = generation,
    key = accessKey;
  if (sandboxMode || !key) return false;
  try {
    const response = await fetch("/api/town", {
      method: action ? "POST" : "GET",
      headers: {
        Authorization: "Bearer " + key,
        ...(action
          ? { "Content-Type": "application/json" }
          : { "X-Town-Revision": String(revision) }),
      },
      ...(action ? { body: JSON.stringify(action) } : {}),
      cache: "no-store",
    });
    const data = await response.json();
    if (currentGeneration !== generation) return false;
    if (response.status === 401) {
      clearKey();
      showGate("That access key was not accepted.");
      return false;
    }
    if (data.town && typeof data.revision === "number" && data.revision >= revision) {
      const jump = data.town.tick - s.tick;
      if (
        !connected ||
        data.backlog ||
        backlog ||
        document.hidden ||
        ["reset", "import"].includes(action?.type)
      )
        cues.clear();
      else if (jump !== 0 || data.town.paused) cues.observe(data.town, s.tick, s.socialSeq ?? 0);
      if (
        !connected ||
        jump < 0 ||
        jump > 8 ||
        action?.type === "reset" ||
        action?.type === "import" ||
        (data.town.paused && data.town.people.some((a, i) => a.loc !== s.people[i].loc))
      )
        positions = TownMotion.create(data.town.people, LOC);
      s = data.town;
      revision = data.revision;
      backlog = data.backlog || 0;
      hideGate();
      refresh();
      cloudStatus(backlog ? "Cloud catching up…" : "Cloud synced");
    }
    if (data.unchanged && connected) {
      backlog = data.backlog || 0;
      cloudStatus(backlog ? "Cloud catching up…" : "Cloud synced");
    }
    if (!response.ok) {
      if (!connected) showGate(data.error || "Could not connect.");
      else {
        cloudStatus(data.error || "Cloud unavailable");
        if (action) alert(data.error || "Action failed.");
      }
      return false;
    }
    return true;
  } catch (e) {
    if (currentGeneration !== generation) return false;
    if (connected) {
      cloudStatus("Offline · last synced state");
      if (action)
        alert(
          "Cloud connection lost. Your action may not have reached the town. Reload before retrying.",
        );
    } else showGate("Unable to reach the cloud town. Try again.");
    return false;
  }
}
function enqueue(action = null) {
  const task = queue.then(() => request(action));
  queue = task.catch(() => {});
  return task;
}
function action(type, fields = {}) {
  if (!connected) return;
  if (sandboxMode) {
    sandboxAction(type, fields);
    return;
  }
  enqueue({ id: crypto.randomUUID(), type, ...fields });
}
function sandboxSaveStatus(status) {
  cloudStatus(
    status === "saved"
      ? "Sandbox - saved locally"
      : status === "unavailable"
        ? "Sandbox - local only (saving unavailable)"
        : "Sandbox - local save pending",
  );
}
// There is a copy only if there was room for it.
const unreadable = () =>
  "Local save was unreadable. Started a fresh sandbox." +
  (sandboxStore.kept() ? " The old save can be downloaded below." : "");
function adoptSandboxSnapshot(result) {
  if (!result.changed) return;
  cues.clear();
  s = result.town || Town.fresh();
  positions = TownMotion.create(s.people, LOC);
  refresh();
  if (result.status !== "invalid") return;
  // Copy it now, so the download is this one. Leave the save itself to the next
  // half-hour or button: a newer version in another tab may still be using it.
  sandboxStore.keep();
  const kept = !!sandboxStore.kept();
  sandboxSaveStatus(kept ? "pending" : "unavailable");
  $("devKept").hidden = !kept;
  $("devStatus").textContent = unreadable();
}
function syncSandbox() {
  const result = sandboxStore.sync();
  if (result.changed) adoptSandboxSnapshot(result);
  if (result.status === "unavailable") sandboxSaveStatus(result.status);
  return result;
}
function persistSandbox() {
  const result = sandboxStore.save(s);
  if (result.changed) {
    adoptSandboxSnapshot(result);
    if (result.status === "invalid") return false;
    $("devStatus").textContent =
      "Another tab changed the saved town. Refreshed from the latest snapshot.";
  }
  sandboxSaveStatus(result.status);
  $("devKept").hidden = !sandboxStore.kept();
  return !result.changed;
}
function refreshEncounterControl() {
  const catchingUp = TownSandbox.pendingTicks(s, Date.now()) > 0;
  $("devStage").disabled = $("devNextEncounter").disabled = s.paused || catchingUp;
  $("encounterHelp").textContent = catchingUp
    ? "Town catching up… Jump will be available when caught up."
    : "Advances and saves up to one town day. Resume the clock first if paused.";
  if (!catchingUp && $("devStatus").textContent === "Town catching up. Try again when caught up.")
    $("devStatus").textContent = "Catch-up complete. Ready for testing.";
}
function sandboxAction(type, fields = {}) {
  if (!sandboxMode) return;
  try {
    // The town this was meant for is gone. Leave the notice that says so.
    if (syncSandbox().status === "invalid") return;
    const previous = s,
      oldTick = s.tick,
      oldId = s.socialSeq ?? 0,
      oldLoc = s.people.map((a) => a.loc);
    s = TownSandbox.apply(s, { type, ...fields }, Date.now());
    const seeking = type === "nextEncounter";
    const found = seeking && s.social?.find((e) => e.tick === s.tick && Town.isEncounter(e));
    const staged = type === "stageEncounter";
    if (staged) {
      positions = TownMotion.create(s.people, LOC);
      cues.observe(s, s.tick - 1, oldId, document.hidden);
    } else if (seeking) {
      // Align to the destination after the explicit jump. Show only its final
      // tick, never the intervening history or a closed-tab catch-up.
      positions = TownMotion.create(s.people, LOC);
      cues.observe(s, s.tick - 1, oldId, !found || document.hidden);
    } else if (type === "step" || s.tick !== oldTick)
      cues.observe(s, oldTick, oldId, type !== "step" || document.hidden);
    if (type === "reset" || s.paused || type === "move" || type === "gather") cues.clear();
    if (
      type === "reset" ||
      s !== previous ||
      s.tick - oldTick > 8 ||
      (s.paused && s.people.some((a, i) => a.loc !== oldLoc[i]))
    )
      positions = TownMotion.create(s.people, LOC);
    if (persistSandbox()) {
      $("devStatus").textContent = seeking
        ? found
          ? TownGuide.account(found, Town) + " · " + LOC[found.loc].name
          : "One town day passed without a pair encounter."
        : "Applied: " + type;
      if (staged) {
        const entry = fields.kind === "chat" ? s.chats.at(-1) : s.social.at(-1);
        $("devStatus").textContent = "Sandbox test · " + TownGuide.account(entry, Town);
        desktopPanels.aroundBody = true;
        refreshDashboardPanels();
      }
      if (found || staged) {
        showLatest();
        if (isResidentMobile()) setMobileView("town");
        else jumpDesktopSection("town");
      }
    }
    refresh();
  } catch (e) {
    $("devStatus").textContent = e.message;
    if (type === "nextEncounter") refreshEncounterControl();
  }
}
function advanceSandbox(forceSync = false) {
  if (!sandboxMode) return;
  const now = Date.now();
  // Read the store before a due tick or returning to the tab, not every animation frame.
  if (!forceSync && (s.paused || now - s.lastReal < 300000 / s.speed)) return;
  syncSandbox();
  const oldTick = s.tick,
    oldId = s.socialSeq ?? 0;
  if (TownSandbox.advanceClock(s, now)) {
    cues.observe(s, oldTick, oldId, forceSync || document.hidden);
    if (s.tick - oldTick > 8) positions = TownMotion.create(s.people, LOC);
    persistSandbox();
    refresh();
  }
}
function sandboxClock() {
  advanceSandbox();
  setTimeout(sandboxClock, 1000);
}
function schedulePoll() {
  if (pollTimer) clearTimeout(pollTimer);
  if (sandboxMode || !accessKey) return;
  pollTimer = setTimeout(
    async () => {
      await enqueue();
      schedulePoll();
    },
    backlog ? 500 : document.hidden ? 90000 : s.speed === 12 ? 10000 : 30000,
  );
}
$("accessForm").onsubmit = async (e) => {
  e.preventDefault();
  if (sandboxMode || loading) return;
  loading = true;
  $("connect").disabled = true;
  $("gateStatus").textContent = "Connecting…";
  accessKey = $("accessKey").value;
  generation++;
  revision = -1;
  if (await enqueue()) {
    try {
      sessionStorage.setItem(SESSION_KEY, accessKey);
    } catch {}
    $("accessKey").value = "";
    schedulePoll();
  }
  $("connect").disabled = false;
  loading = false;
};
$("signOut").onclick = () => {
  if (!sandboxMode) clearKey();
};
const escape = (t) =>
  String(t).replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );
const time = (h) => {
  let n = Math.floor(h);
  return (n % 12 || 12) + ":" + (h % 1 ? "30" : "00") + (n < 12 ? " AM" : " PM");
};
// The announcement is derived from the authoritative active event, not the button click.
let lastEventNotice = null,
  eventPulseTimer = null,
  eventPulseGeneration = 0;
const reducedMotionMedia = window.matchMedia?.("(prefers-reduced-motion: reduce)");
function stopEventPulse() {
  eventPulseGeneration++;
  if (eventPulseTimer !== null) {
    clearTimeout(eventPulseTimer);
    eventPulseTimer = null;
  }
  $("mapEvent").classList.remove("event-arrival");
}
function startEventPulse() {
  stopEventPulse();
  // The same banner is visible across mobile views; never replay on navigation.
  if (document.hidden || reducedMotionMedia?.matches) return;
  const banner = $("mapEvent"),
    generation = eventPulseGeneration;
  void banner.offsetWidth;
  banner.classList.add("event-arrival");
  // Fallback when animationend is not delivered (hidden or interrupted animation).
  eventPulseTimer = setTimeout(() => {
    if (generation === eventPulseGeneration) stopEventPulse();
  }, 1000);
}
function initEventPulse() {
  const banner = $("mapEvent");
  const finish = (e) => {
    if (e.target !== banner || e.animationName !== "event-arrival") return;
    // Ignore a delayed cancellation/completion belonging to an older pulse if
    // another accepted occurrence already started a new animation.
    if (
      banner
        .getAnimations?.()
        .some((a) => a.animationName === "event-arrival" && a.playState === "running")
    )
      return;
    stopEventPulse();
  };
  banner.addEventListener("animationend", finish);
  banner.addEventListener("animationcancel", finish);
  reducedMotionMedia?.addEventListener?.("change", () => {
    if (reducedMotionMedia.matches) stopEventPulse();
  });
}

function updateEventNotice(activeEvent) {
  const banner = $("mapEvent");
  if (!activeEvent) {
    if (lastEventNotice !== null) {
      stopEventPulse();
      banner.textContent = "";
      banner.title = "";
    }
    banner.hidden = true;
    lastEventNotice = null;
    return;
  }
  // A repeated sandbox intervention can have the same ID and expiration in the very same tick.
  // The newest matching recorded event story distinguishes those accepted occurrences.
  const story = s.news.find(
    (n) =>
      n.title === activeEvent.name &&
      (n.kind === "A little intervention" || n.kind === "Chance encounter"),
  );
  const key = activeEvent.id + ":" + s.event.until;
  const newOccurrence =
    !lastEventNotice ||
    lastEventNotice.key !== key ||
    (story && lastEventNotice.storyId !== story.id);
  banner.hidden = false;
  if (newOccurrence) {
    banner.textContent = "Happening now: " + activeEvent.icon + " " + activeEvent.name;

    if (activeEvent.id === "letter") {
      const read = document.createElement("button");
      read.type = "button";
      read.textContent = "Read";
      read.setAttribute("aria-label", "Read mysterious letter");
      read.setAttribute("aria-haspopup", "dialog");
      read.onclick = () => $("letterDialog").showModal();
      banner.append(read);
    }
    banner.title = activeEvent.desc;
    startEventPulse();
  }
  lastEventNotice = { key, storyId: story?.id ?? lastEventNotice?.storyId };
}
const mobileViews = {
  town: "townTitle",
  residents: "residentsHeading",
  events: "eventsHeading",
  news: "newsHeading",
};
let mobileView = "town",
  openResident = null,
  renderedResident = null,
  interventionsOpen = true;
const traditionOpen = [new Map(), new Map()];
let renderedTraditionLayout = null,
  renderedTraditionMarkup = null;
const residentMobileMedia = window.matchMedia?.("(max-width: 780px)");
function isResidentMobile() {
  return !!residentMobileMedia?.matches;
}
function revealResident(i) {
  const button = $("residentButton" + i),
    wrap = $("map").closest?.(".mapwrap");
  if (wrap)
    button.style.scrollMarginTop =
      Math.ceil(
        wrap.getBoundingClientRect().height +
          $("residentsHeading").parentElement.getBoundingClientRect().height,
      ) +
      24 +
      "px";
  button.scrollIntoView?.({ block: "start" });
}
function revealDesktopResident(i) {
  const body = $("residentsBody"),
    button = $("residentButton" + i);
  if (!body.clientHeight || body.scrollHeight <= body.clientHeight) return;
  const visible = body.getBoundingClientRect(),
    row = button.getBoundingClientRect();
  // Do not scroll the document to reveal an inline profile. Leave space
  // for the start of its details when a card near the bottom is opened.
  if (
    row.top < visible.top ||
    row.bottom > visible.bottom ||
    (openResident === i && visible.bottom - row.bottom < 130)
  ) {
    body.scrollTop += row.top - visible.top;
  }
}
function selectResident(i, toggle = false) {
  if (!Number.isInteger(i) || !PEOPLE[i]) return;
  selected = i;
  openResident = toggle && openResident === i ? null : i;
  refresh();
  if (isResidentMobile() && mobileView === "residents" && openResident === i) revealResident(i);
  else if (!isResidentMobile()) revealDesktopResident(i);
}
// Following from the map leaves the page, the view and the focus alone.
function followOnMap(i) {
  const y = window.scrollY;
  selected = i;
  // An open profile always belongs to the followed neighbor.
  if (openResident !== null) openResident = i;
  refresh();
  // Browsers may scroll to keep a card in place when its profile moves.
  if (window.scrollY !== y) window.scrollTo(0, y);
}
function initResidentCards() {
  $("people").innerHTML = PEOPLE.map(
    (p, i) =>
      '<button type="button" class="person" id="residentButton' +
      i +
      '" data-person="' +
      i +
      '"><span class="portrait" style="background:' +
      p.color +
      '">' +
      p.icon +
      '</span><span class="person-copy"><b>' +
      escape(p.name) +
      '<span class="resident-role"> &middot; ' +
      escape(p.role) +
      '</span></b><small id="residentActivity' +
      i +
      '"></small></span><span class="mood" id="residentMood' +
      i +
      '"></span><span class="resident-chevron" aria-hidden="true"></span></button><div class="resident-slot" id="residentSlot' +
      i +
      '"></div>',
  ).join("");
  PEOPLE.forEach((p, i) => {
    $("residentButton" + i).onclick = () => selectResident(i, true);
  });
  residentMobileMedia?.addEventListener?.("change", () => {
    refresh();
    refreshDashboardPanels();
  });
}
function refreshResidentCards() {
  const expanded = openResident === selected,
    profile = $("profile");
  PEOPLE.forEach((p, i) => {
    const button = $("residentButton" + i),
      a = s.people[i];
    button.classList.toggle("selected", i === selected);
    if (TownMotion.returningHome(a, positions[i])) returning.add(i);
    else returning.delete(i);
    $("residentMood" + i).innerHTML = TownGuide.chip(mood(a));
    button.setAttribute("aria-controls", "residentSlot" + i);
    button.setAttribute("aria-expanded", String(expanded && i === selected));
  });
  const target = expanded ? $("residentSlot" + selected) : $("residentsBody");
  if (profile.parentElement !== target) target.append(profile);
  profile.hidden = !expanded;
}
function setMobileView(view) {
  if (!Object.hasOwn(mobileViews, view)) return false;
  if (view !== mobileView) stopEventPulse();
  hideTip();
  mobileView = view;
  document.body.setAttribute("data-mobile-view", view);
  document.querySelectorAll("[data-mobile-tab]").forEach((button) => {
    if (button.dataset.mobileTab === view) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  });
  document.body.classList.toggle("reading-post", view === "news");
  placeNotices();
  window.scrollTo?.(0, 0);
  if (view === "news") newspaper();
  // Keep the selected tab focused if the Town heading is visually hidden on mobile.
  if (view !== "town") $(mobileViews[view]).focus?.({ preventScroll: true });
  return true;
}
const desktopPanels = {
  aroundBody: true,
  residentsBody: true,
  traditionsBody: true,
  newsBody: true,
};
function refreshDashboardPanels() {
  document.querySelectorAll("[data-panel-toggle]").forEach((button) => {
    const id = button.dataset.panelToggle,
      open = (id !== "aroundBody" && isResidentMobile()) || desktopPanels[id];
    $(id).hidden = !open;
    button.textContent = open ? "Hide" : "Show";
    button.setAttribute("aria-expanded", String(open));
  });
}
let docked = false,
  toolsHidden = false,
  updateLayout = () => {};
function placeNotices() {
  const mobile = isResidentMobile(),
    header = document.querySelector("body>header");
  const banner = $("mapEvent");
  const away = !mobile && header.getBoundingClientRect().bottom <= 0;
  const below = docked || mobileView === "news" || (mobile && mobileView !== "town") || away;
  const home = $(below ? "mapStatus" : "eventHome");
  // Keep the masthead's original height when its active notice moves.
  // The map's document position and docking threshold must not shift.
  if (
    !mobile &&
    below &&
    mobileView !== "news" &&
    banner.parentElement === $("eventHome") &&
    !banner.hidden
  ) {
    header.style.minHeight = header.getBoundingClientRect().height + "px";
  }
  if (mobile || !below || mobileView === "news") header.style.minHeight = "";
  if (banner.parentElement !== home) home.prepend(banner);
  const dockTools = docked && !isResidentMobile();
  const host = $(dockTools ? "dockTools" : "toolHome");
  if ($("toolStrip").parentElement !== host) host.append($("toolStrip"));
}
function openPost() {
  edition = null;
  expandedEdition = null;
  setMobileView("news");
  $("newsStories").scrollTop = 0;
  updateLayout();
}
function showDesktopResident() {
  desktopPanels.residentsBody = true;
  refreshDashboardPanels();
  jumpToPanel($("residentsPanel"));
  revealDesktopResident(selected);
  $("residentButton" + selected).focus?.({ preventScroll: true });
}
function jumpToPanel(panel) {
  // A transformed panel still reports its old position during a manual
  // dock animation. Settle it before measuring the final scroll target.
  updateLayout(false);
  panel.scrollIntoView({ block: "start", behavior: "instant" });
  updateLayout(false);
  panel.scrollIntoView({ block: "start", behavior: "instant" });
}
function jumpDesktopSection(view) {
  if (view === "news") {
    openPost();
    return;
  }
  if (mobileView === "news" || isResidentMobile()) setMobileView("town");
  if (isResidentMobile() && ["residents", "events"].includes(view)) {
    setMobileView(view);
    return;
  }
  if (view === "town" || view === "chat") {
    window.scrollTo(0, 0);
    updateLayout();
    if (view === "chat") {
      desktopPanels.aroundBody = true;
      refreshDashboardPanels();
      if (isResidentMobile()) $("aroundPanel").scrollIntoView({ block: "start" });
      $("encounters").focus?.({ preventScroll: true });
    } else $("townTitle").focus?.({ preventScroll: true });
    return;
  }
  if (view === "residents") {
    showDesktopResident();
    return;
  }
  if (view === "events") {
    interventionsOpen = true;
    desktopPanels.traditionsBody = true;
    refreshInterventions();
    refreshDashboardPanels();
    jumpToPanel($("eventsPanel"));
    $("eventsHeading").focus?.({ preventScroll: true });
  }
  if (view === "sandbox" && sandboxMode && !toolsHidden) {
    $("sandboxPanel").querySelector("details").open = true;
    jumpToPanel($("sandboxPanel"));
    $("sandboxPanel").querySelector("summary").focus({ preventScroll: true });
  }
}
function initDesktopScroll() {
  if (typeof window.ResizeObserver !== "function") return;
  const canvas = $("map"),
    wrap = canvas.closest(".mapwrap"),
    slot = $("mapSlot"),
    root = document.documentElement;
  let threshold = 0,
    pending = false,
    resizePending = false;
  function undock() {
    if (!docked) return;
    docked = false;
    document.body.classList.remove("desktop-map-docked");
    slot.style.height = "";
    root.style.removeProperty("--desktop-dock-height");
    placeNotices();
  }
  const scene = wrap.querySelector(".map-scene"),
    residents = $("residentsPanel");
  let transitions = [];
  function settle() {
    for (const animation of transitions) animation.cancel();
    transitions = [];
  }
  function update(allowMotion = true) {
    const animate =
      allowMotion &&
      !resizePending &&
      !reducedMotionMedia?.matches &&
      mobileView === "town" &&
      !isResidentMobile() &&
      scene.animate;
    const before = docked;
    if (!animate) settle();
    const oldMap = animate && scene.getBoundingClientRect(),
      oldPanel = animate && residents.getBoundingClientRect();
    layout();
    if (!animate || before === docked) return;
    // Only move pixels. The scroll boundary and the reserved space stay fixed
    // throughout, even if a second crossing interrupts the first transition.
    settle();
    const map = scene.getBoundingClientRect();
    if (!oldMap.width || !map.width) return;
    const timing = { duration: 700, easing: "cubic-bezier(.37,0,.25,1)" };
    const move = (el, transform) =>
      transitions.push(
        el.animate(
          [
            { transformOrigin: "top left", transform },
            { transformOrigin: "top left", transform: "none" },
          ],
          timing,
        ),
      );
    move(
      scene,
      "translate(" +
        (oldMap.left - map.left) +
        "px," +
        (oldMap.top - map.top) +
        "px) scale(" +
        oldMap.width / map.width +
        ")",
    );
    const shift = oldPanel.top - residents.getBoundingClientRect().top;
    for (const panel of [residents, document.querySelector(".lower-dashboard")])
      move(panel, "translateY(" + shift + "px)");
    for (const element of docked
      ? [$("dockSide"), wrap.querySelector(".mobile-map-clock")]
      : [$("aroundPanel")]) {
      transitions.push(element.animate([{ opacity: 0 }, { opacity: 1 }], timing));
    }
  }
  function layout() {
    pending = false;
    const desktop = !isResidentMobile() && !document.body.classList.contains("locked");
    const paper = mobileView === "news";
    if (resizePending || !desktop || paper) {
      if (resizePending && desktop && !paper) {
        const header = document.querySelector("body>header");
        header.style.minHeight = "";
        $("eventHome").append($("mapEvent"));
      }
      resizePending = false;
      undock();
    }
    placeNotices();
    for (const [id, cls] of [
      ["residentsBody", "resident-overflow"],
      ["newsStories", "news-overflow"],
    ]) {
      const el = $(id);
      el.classList.toggle(cls, desktop && el.scrollHeight > el.clientHeight + 1);
    }
    if (!desktop || paper) {
      root.style.removeProperty("--overview-map-width");
      root.style.setProperty(
        "--phone-map-height",
        Math.ceil(wrap.getBoundingClientRect().height) + "px",
      );
      return;
    }
    const box = slot.getBoundingClientRect();
    if (docked && box.top + threshold > 0) undock();
    if (!docked) {
      const top = wrap.getBoundingClientRect().top + scene.offsetTop;
      const available = Math.max(160, innerHeight - top - scrollY - 12);
      root.style.setProperty("--overview-map-width", Math.floor((available * 1000) / 660) + "px");
      const height = scene.offsetHeight;
      threshold = top - box.top + height * 0.28;
      root.style.setProperty("--boundary", Math.ceil(box.top + scrollY + threshold + 4) + "px");
      const inset = $("worldSlot").getBoundingClientRect().bottom - top - height;
      $("aroundPanel").style.setProperty("--feed-inset", Math.max(0, inset) + "px");
      if (box.top + threshold > 0) return;
      docked = true;
      document.body.classList.add("desktop-map-docked");
      placeNotices();
    }
    const height = Math.ceil(wrap.getBoundingClientRect().height);
    root.style.setProperty("--desktop-dock-height", height + "px");
    // Collapse the scrolled-away overview at the same boundary in both directions.
    slot.style.height = Math.ceil(threshold + height) + "px";
  }
  updateLayout = update;
  function schedule() {
    if (!pending) {
      pending = true;
      requestAnimationFrame(() => update());
    }
  }
  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener(
    "resize",
    () => {
      resizePending = true;
      schedule();
    },
    { passive: true },
  );
  const observer = new window.ResizeObserver(() => {
    restoreFeedPosition();
    schedule();
  });
  for (const el of [
    wrap,
    $("encounters"),
    $("worldSlot"),
    $("residentsBody"),
    $("people"),
    $("newsStories"),
    $("headline"),
    $("articles"),
    $("aroundPanel"),
    document.querySelector("body>header"),
    document.querySelector(".maphead"),
  ])
    observer.observe(el);
  new window.MutationObserver(schedule).observe(document.body, {
    attributes: true,
    attributeFilter: ["class"],
  });
  schedule();
}
function refreshInterventions() {
  const expanded = isResidentMobile() || interventionsOpen;
  $("interventionBody").hidden = !expanded;
  $("interventionToggle").setAttribute("aria-expanded", String(expanded));
  $("interventionToggle").textContent = expanded ? "Hide" : "Show";
}
function refreshTraditions(d, h) {
  const container = $("traditions"),
    layout = isResidentMobile() ? 1 : 0;
  if (renderedTraditionLayout !== null) {
    const remembered = traditionOpen[renderedTraditionLayout];
    container
      .querySelectorAll("details[data-trad-key]")
      .forEach((el) => remembered.set(el.dataset.tradKey, el.open));
  }
  const markup = [Town.foundersDay(s), ...s.traditions]
    .map((t) => {
      const key = JSON.stringify([t.loc, t.first, t.name]);
      return TownGuide.traditionCard(
        t,
        Town,
        time,
        d,
        h,
        traditionOpen[layout].get(key) ?? Boolean(layout),
        key,
      );
    })
    .join("");
  // Preserve focused summaries when an ordinary refresh does not change their content.
  const signature = markup.replace(/(<details[^>]+) open>/g, "$1>");
  if (renderedTraditionLayout !== layout || renderedTraditionMarkup !== signature) {
    container.innerHTML = markup;
    renderedTraditionMarkup = signature;
  }
  renderedTraditionLayout = layout;
  // Remove stale UI-only keys after a reset/import, not town history.
  const active = new Set(
    Array.from(container.querySelectorAll("details[data-trad-key]"), (el) => el.dataset.tradKey),
  );
  traditionOpen.forEach((map) => {
    for (const key of map.keys()) if (!active.has(key)) map.delete(key);
  });
}
function initMobileNavigation() {
  initResidentCards();
  const letter = $("letterDialog");
  const outside = (e) => {
    if (e.target !== letter) return false;
    const r = letter.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  let pressedOutside = false;
  letter.onpointerdown = (e) => {
    pressedOutside = e.button === 0 && outside(e);
  };
  letter.onclick = (e) => {
    if (pressedOutside && outside(e)) letter.close();
    pressedOutside = false;
  };
  $("postLink").onclick = $("dockPost").onclick = openPost;
  $("backTown").onclick = $("toTown").onclick = () => jumpDesktopSection("town");
  $("toolStrip").hidden = false;
  $("desktopDevTab").hidden = !sandboxMode;
  const toggleLabel = () => {
    $("toolToggle").textContent =
      (toolsHidden ? "Show " : "Hide ") + (sandboxMode ? "tools" : "shortcuts");
  };
  toggleLabel();
  $("toolToggle").onclick = () => {
    // A shorter dock shifts the content below it. Keep the scroll offset
    // on the same side of the pin threshold when toggling shortcuts.
    const pinnedY = docked ? window.scrollY : null;
    toolsHidden = !toolsHidden;
    document.body.classList.toggle("shortcuts-hidden", toolsHidden);
    document.body.classList.toggle("visitor-view", sandboxMode && toolsHidden);
    $("mobileMode").hidden = !sandboxMode || toolsHidden;
    toggleLabel();
    $("toolToggle").setAttribute("aria-pressed", String(toolsHidden));
    $("sandboxPanel").hidden = !sandboxMode || toolsHidden;
    updateLayout();
    if (pinnedY !== null && window.scrollY !== pinnedY) window.scrollTo(0, pinnedY);
  };
  placeNotices();
  document
    .querySelectorAll("[data-desktop-jump]")
    .forEach((button) => (button.onclick = () => jumpDesktopSection(button.dataset.desktopJump)));
  document.querySelectorAll("[data-panel-toggle]").forEach(
    (button) =>
      (button.onclick = () => {
        const id = button.dataset.panelToggle;
        desktopPanels[id] = !desktopPanels[id];
        refreshDashboardPanels();
      }),
  );
  refreshDashboardPanels();
  initDesktopScroll();
  $("interventionToggle").onclick = () => {
    interventionsOpen = !interventionsOpen;
    refreshInterventions();
  };
  document
    .querySelectorAll("[data-mobile-tab]")
    .forEach(
      (button) =>
        (button.onclick = () =>
          button.dataset.mobileTab === "news"
            ? openPost()
            : setMobileView(button.dataset.mobileTab)),
    );
  $("quickResident").innerHTML = PEOPLE.map(
    (p, i) => '<option value="' + i + '">' + escape(p.name + " - " + p.role) + "</option>",
  ).join("");
  $("quickResident").onchange = () => {
    const i = Number($("quickResident").value);
    if (Number.isInteger(i) && PEOPLE[i]) selectResident(i);
  };
  $("quickProfile").onclick = () => {
    setMobileView("residents");
    selectResident(selected);
    $("residentButton" + selected).focus?.({ preventScroll: true });
  };
  $("mobileMode").hidden = !sandboxMode;
}
let devTarget = null;
const returning = new Set();
// Encounters whose bubbles are on the map right now, as last drawn.
let talking = [];
// Every view describes a resident through this one function. It only reads.
function activityAt(i) {
  const a = s.people[i],
    place = LOC[a.loc].name;
  if (TownMotion.returningHome(a, positions[i]))
    return { activity: "Heading home", place: "On the way to " + place };
  // The town can move on before the next frame retires a bubble.
  const encounter = s.paused
    ? null
    : talking.find(
        (e) =>
          e.ids.includes(i) && e.tick === s.tick && e.ids.every((id) => s.people[id].loc === e.loc),
      );
  const activity = encounter ? TownGuide.interaction(encounter, i, Town) : a.activity;
  return { activity: activity.charAt(0).toUpperCase() + activity.slice(1), place };
}
function setText(id, value) {
  if ($(id).textContent !== value) $(id).textContent = value;
}
function updateActivity(i) {
  const { activity, place } = activityAt(i);
  $("residentActivity" + i).textContent = activity;
  if (i !== selected) return;
  $("currentActivity").textContent = activity;
  $("currentPlace").textContent = place;
  // Keep the same button so a refresh never drops its focus or a click.
  setText("followedName", PEOPLE[i].name);
  $("followedName").setAttribute("aria-label", PEOPLE[i].name + ", open profile");
  setText("followedActivity", " · " + (activity.includes(place) ? "" : place + " · ") + activity);
}
function refreshQuickResident(p, a) {
  $("quickPortrait").textContent = p.icon;
  $("quickPortrait").style.background = p.color;
  $("quickResident").value = String(selected);
  $("quickMood").innerHTML = TownGuide.chip(mood(a));
  $("quickEnergy").innerHTML = "Energy: " + TownGuide.energyChip(a.energy);
  $("quickGoal").textContent = p.goal;
  $("quickProgress").textContent = "Chapter " + (a.accomplished + 1);
  $("quickMeter").innerHTML = TownGuide.track(a.progress, "Ambition progress");
}
let memoryLimit = 3;
function memories(a) {
  const items = a.mem
    .slice(0, memoryLimit)
    .map((m) => {
      const row = m.socialId && s.social?.find((e) => e.id === m.socialId);
      const when = row ? stamp(row) : "Day " + m.day + (m.shift ? " · " + time(hour(m.shift)) : "");
      const reason = m.shift ? Town.shiftReason(m.shift, selected) + "." : "";
      const copy = row && Town.isEncounter(row) ? TownGuide.account(row, Town) : m.text;
      const change = m.shift
        ? '<div class="memory-shift">Became ' + TownGuide.chip(m.shift.to) + "</div>"
        : "";
      // Historical copies can outlive their encounter. Keep the original story.
      const description =
        m.shift?.kind === "settling" && copy === "The earlier mood gradually faded."
          ? reason
          : copy;
      return (
        '<li><span class="memory-day">' +
        escape(when) +
        "</span>" +
        escape(description) +
        " " +
        TownGuide.linkedHistory(s, Town, time, m) +
        change +
        "</li>"
      );
    })
    .join("");
  const more =
    a.mem.length > 3
      ? '<button type="button" class="history-more" id="moreMemories">' +
        (memoryLimit === 3 ? "Show older memories" : "Show fewer memories") +
        "</button>"
      : "";
  return (
    '<div class="profile-detail-head"><b>Personal memories</b></div>' +
    (items
      ? '<ul class="memory-list">' + items + "</ul>" + more
      : "<p>Memories will appear here.</p>")
  );
}
function refresh() {
  let d = day(s),
    h = hour(s),
    season = ["Spring", "Summer", "Autumn", "Winter"][Math.floor((d - 1) / 20) % 4];
  $("date").textContent = "Day " + d;
  $("time").textContent = time(h);
  $("mapClockDay").textContent = $("date").textContent;
  $("mapClockTime").textContent = $("time").textContent;
  $("weatherIcon").textContent =
    h < 6 || h >= 20 ? "☾" : { Rain: "☂", Mist: "☁", Cloudy: "☁", Clear: "☀" }[s.weather] || "☀";
  $("season").textContent = season + " · " + s.weather;
  $("play").textContent = s.paused ? "▶" : "Ⅱ";
  $("play").title = s.paused ? "Resume time" : "Pause time";
  $("play").setAttribute("aria-label", $("play").title);
  $("live").textContent = s.paused ? "● Paused" : "● Living";
  document
    .querySelectorAll(".speed")
    .forEach((b) => b.classList.toggle("active", Number(b.dataset.speed) === s.speed));
  $("tradcount").textContent =
    1 + s.traditions.length + " tradition" + (s.traditions.length === 0 ? "" : "s");
  $("historyCount").textContent = s.news.length + (s.news.length === 1 ? " story" : " stories");
  refreshResidentCards();

  let p = PEOPLE[selected],
    a = s.people[selected];
  const reason = TownGuide.feeling(s, Town, selected);
  refreshQuickResident(p, a);
  const sameProfile = renderedResident === selected;
  if (!sameProfile) memoryLimit = 3;
  const activeControl = document.activeElement;
  const oldHistory = activeControl?.dataset?.history;
  const selectedPair = sameProfile
    ? $("profile").querySelector?.("[data-history][aria-expanded=true]")?.dataset.history
    : null;
  renderedResident = selected;
  const info = TownGuide.help;
  $("profile").innerHTML =
    '<div class="profile"><div class="overview-detail"><div class="profile-heading"><span class="profile-portrait" style="background:' +
    p.color +
    '">' +
    p.icon +
    "</span><div><h4>" +
    p.name +
    '</h4><div class="tag">' +
    p.role +
    " · " +
    p.trait +
    '</div></div></div><p class="profile-bio">' +
    p.bio +
    '</p><div class="profile-current"><div class="tag">CURRENT ACTIVITY</div><strong id="currentActivity"></strong><div class="tag" id="currentPlace"></div></div><div class="profile-metrics"><div class="metric-row"><b>Mood ' +
    info("wellbeing", "What mood means") +
    "</b>" +
    TownGuide.chip(mood(a)) +
    "</div>" +
    TownGuide.track(a.mood, mood(a)) +
    (reason ? '<p class="mood-reason">' + escape(reason) + "</p>" : "") +
    '<div class="metric-row"><b>Energy ' +
    info("wellbeing", "What energy means") +
    "</b>" +
    TownGuide.energyChip(a.energy) +
    "</div>" +
    TownGuide.energyTrack(a.energy) +
    '<div class="metric-row"><b>Personal journey ' +
    info("wellbeing", "How ambition chapters and achievements work") +
    "</b></div>" +
    TownGuide.chapter(a, p) +
    '</div></div><div class="social-detail"><div class="profile-detail-head"><b>Relationships</b>' +
    info("relationships", "How relationships change") +
    "</div>" +
    PEOPLE.map((x, j) => {
      if (j === selected) return "";
      const key = pair(j, selected),
        score = s.rel[key],
        label = relation(score),
        open = key === selectedPair;
      const history = TownGuide.pairHistory(s, Town, time, selected, j);
      return (
        '<div class="rel-card"><button type="button" class="rel pair-toggle" data-history="' +
        key +
        '" aria-controls="history-' +
        key +
        '" aria-expanded="' +
        open +
        '"><span>' +
        x.icon +
        " " +
        x.name +
        "</span>" +
        TownGuide.chip(label) +
        '<span class="history-label">Shared history</span></button>' +
        TownGuide.track(score, label, -100, 100) +
        '<div id="history-' +
        key +
        '" ' +
        (open ? "" : "hidden") +
        ">" +
        history +
        "</div></div>"
      );
    }).join("") +
    memories(a) +
    "</div></div>";
  for (const b of $("profile").querySelectorAll("[data-history]")) {
    b.onclick = () => {
      const expand = b.getAttribute("aria-expanded") !== "true";
      for (const other of $("profile").querySelectorAll("[data-history]")) {
        other.setAttribute("aria-expanded", String(other === b && expand));
        $("history-" + other.dataset.history).hidden = other !== b || !expand;
      }
    };
    if (oldHistory === b.dataset.history && sameProfile) b.focus({ preventScroll: true });
  }
  if ($("moreMemories")) {
    $("moreMemories").onclick = () => {
      memoryLimit = memoryLimit === 3 ? 35 : 3;
      refresh();
    };
    if (activeControl?.id === "moreMemories") $("moreMemories").focus({ preventScroll: true });
  }
  updateFeed();
  $("eventOptions").innerHTML = EVENTS.map(
    (e) =>
      '<button class="event" data-event="' +
      e.id +
      '" ' +
      (!sandboxMode && s.lastEvent === d ? "disabled" : "") +
      "><span>" +
      e.icon +
      '</span><span class="event-copy"><b>' +
      escape(e.name) +
      "</b><small>" +
      escape(e.desc) +
      "</small></span></button>",
  ).join("");
  document.querySelectorAll("[data-event]").forEach(
    (b) =>
      (b.onclick = () => {
        edition = null;
        action("event", { event: b.dataset.event });
      }),
  );
  const activeEvent = Town.eventById(s.event?.id);
  updateEventNotice(activeEvent);
  $("eventStatus").textContent = sandboxMode
    ? "Sandbox: introduce another event anytime. It replaces the current one."
    : s.lastEvent === d
      ? "Today’s intervention has been used. Come back tomorrow."
      : "You may introduce one event per town day.";
  refreshInterventions();
  refreshTraditions(d, h);
  if (sandboxMode) {
    refreshEncounterControl();
    const chat = s.chats?.at(-1);
    $("devChat").textContent = chat
      ? "Latest chat · Day " +
        day(chat) +
        " · " +
        time(hour(chat)) +
        " · " +
        LOC[chat.loc].name +
        " — " +
        TownGuide.account(chat, Town)
      : "";
    $("devChat").hidden = !chat;
    const target = devTarget ?? selected,
      resident = s.people[target];
    $("devScores").textContent =
      PEOPLE[target].name +
      " · Mood " +
      Math.round(resident.mood) +
      " · Energy " +
      Math.round(resident.energy) +
      " · Ambition " +
      Math.round(resident.progress) +
      "% · Bonds: " +
      PEOPLE.flatMap((other, j) =>
        j === target ? [] : [other.name + " " + s.rel[pair(j, target)]],
      ).join(", ");
    $("devResident").value = devTarget === null ? "follow" : String(target);
    $("devWeather").value = s.weather;
  }
  newspaper();
  for (let i = 0; i < s.people.length; i++) updateActivity(i);
}
// Read status belongs to the browser and the current town, never to the shared simulation.
let readStory = null;
function updatePostLink(onLatest) {
  const latest = s.news[0];
  const marker = latest ? JSON.stringify([latest.day, latest.id, latest.title]) : null;
  const key = "evermere.post.read:" + (sandboxMode ? sandboxStore?.key || "local" : "live");
  if (readStory === null)
    try {
      readStory = window.localStorage?.getItem(key);
    } catch {}
  if (onLatest && marker && connected && readStory !== marker && !document.hidden) {
    readStory = marker;
    try {
      window.localStorage?.setItem(key, marker);
    } catch {}
  }
  const unread = !!marker && marker !== readStory;
  const major = unread && ["Milestones", "Town traditions"].includes(latest.kind);
  $("postLabel").textContent = major ? "Breaking news · Evermere Post" : "Evermere Post";
  $("unread").hidden = !unread;
  $("postHeadline").textContent = latest?.title || "Browse editions";
  $("dockPost").textContent = unread ? "The Post · New" : "The Post";
  $("postLink").title = latest?.title || "Evermere Post";
  document
    .querySelectorAll('[data-mobile-tab="news"]')
    .forEach((b) => b.classList.toggle("has-news", unread));
}
function newspaper() {
  const days = [...new Set(s.news.map((n) => n.day))].sort((a, b) => b - a);
  let current = edition === null ? days[0] : edition;
  if (!days.includes(current)) current = days[0];
  const index = days.indexOf(current),
    stories = s.news.filter((n) => n.day === current),
    expanded = expandedEdition === current && stories.length > 8;
  updatePostLink(mobileView === "news" && index === 0);
  $("edition").textContent = "VOL. I · DAY " + (current || 1);
  $("pageCount").textContent = !days.length
    ? "No editions"
    : (index === 0 ? "Latest" : "Day " + current) + " · " + (index + 1) + "/" + days.length;
  $("older").disabled = index < 0 || index >= days.length - 1;
  $("newer").disabled = index <= 0;
  $("older").onclick = () => {
    if (index >= 0 && index < days.length - 1) {
      edition = days[index + 1];
      newspaper();
      $("newsStories").scrollTop = 0;
    }
  };
  $("newer").onclick = () => {
    if (index > 0) {
      edition = index === 1 ? null : days[index - 1];
      newspaper();
      $("newsStories").scrollTop = 0;
    }
  };
  const article = (n, heading) =>
    '<div class="' +
    (heading ? "headline" : "article") +
    '"><div class="kicker">' +
    escape(n.kind).toUpperCase() +
    " · " +
    time(n.hour) +
    "</div><" +
    (heading ? "h3" : "h4") +
    ">" +
    escape(n.title) +
    "</" +
    (heading ? "h3" : "h4") +
    "><p>" +
    escape(n.body) +
    " " +
    TownGuide.linkedHistory(s, Town, time, n) +
    "</p></div>";
  $("headline").innerHTML = stories[0] ? article(stories[0], true) : "No news yet.";
  $("articles").innerHTML = stories
    .slice(1, expanded ? undefined : 8)
    .map((n) => article(n, false))
    .join("");
  if (stories.length > 8) {
    const b = document.createElement("button");
    b.textContent = expanded
      ? "Show fewer stories"
      : "Read " + (stories.length - 8) + " more stories";
    b.className = "event";
    b.style.marginTop = "12px";
    b.onclick = () => {
      expandedEdition = expanded ? null : current;
      newspaper();
    };
    $("articles").append(b);
  }
}
$("play").onclick = () => action("pause", { paused: !s.paused });
document
  .querySelectorAll(".speed")
  .forEach((b) => (b.onclick = () => action("speed", { speed: +b.dataset.speed })));
$("step").onclick = () => action("step");
function download(text, name) {
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" })),
    a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
$("export").onclick = () => {
  if (!connected) return;
  download(
    JSON.stringify(s, null, 2),
    (sandboxMode ? "Evermere-sandbox-day-" : "Evermere-day-") + day(s) + ".json",
  );
};
$("import").onclick = () => {
  if (!sandboxMode) $("file").click();
};
$("file").onchange = async () => {
  try {
    if (sandboxMode) return;
    let f = $("file").files[0];
    if (!f) return;
    let data = JSON.parse(await f.text());
    if (!Town.valid(data)) throw Error("not a town");
    if (confirm("Replace your current town with the imported history?")) {
      selected = 0;
      openResident = null;
      edition = null;
      expandedEdition = null;
      action("import", { town: data, confirm: true });
    }
  } catch {
    alert("This file is not a valid Evermere town save.");
  }
  $("file").value = "";
};
$("reset").onclick = () => {
  if (
    confirm(
      sandboxMode
        ? "Reset this saved sandbox town?"
        : "Start a new Evermere? Your current history will be erased unless you export it first.",
    )
  ) {
    selected = 0;
    openResident = null;
    edition = null;
    expandedEdition = null;
    action("reset", { confirm: true });
  }
};
const canvas = $("map"),
  ctx = canvas.getContext("2d"),
  W = 1000,
  H = 660,
  scenery = document.createElement("canvas");
scenery.width = W;
scenery.height = H;
let g = scenery.getContext("2d");
function path(c, pts, fill, stroke, width = 1) {
  c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  if (fill) {
    c.closePath();
    c.fillStyle = fill;
    c.fill();
  }
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = width;
    c.lineJoin = "round";
    c.lineCap = "round";
    c.stroke();
  }
}
function ellipse(c, x, y, rx, ry, fill, stroke = null, w = 1) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  c.fillStyle = fill;
  c.fill();
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = w;
    c.stroke();
  }
}
function round(c, x, y, w, h, r, fill, stroke = null, lw = 1) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fillStyle = fill;
  c.fill();
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = lw;
    c.stroke();
  }
}
function line(c, pts, color, width = 1) {
  path(c, pts, null, color, width);
}
function text(c, t, x, y, font, fill, align = "center") {
  c.font = font;
  c.fillStyle = fill;
  c.textAlign = align;
  c.textBaseline = "middle";
  c.fillText(t, x, y);
}
let seed = 8913;
function rand() {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
}
function trail(pts, w = 25) {
  line(g, pts, "#89aa72", w + 9);
  line(g, pts, "#d3c39b", w + 4);
  line(g, pts, "#e9d9b2", w);
  for (let i = 0; i < pts.length - 1; i++) {
    let [x, y] = pts[i],
      [u, v] = pts[i + 1],
      len = Math.hypot(x - u, y - v);
    for (let d = 8; d < len; d += 18) {
      let a = d / len;
      ellipse(
        g,
        x + (u - x) * a + (rand() - 0.5) * w * 0.6,
        y + (v - y) * a + (rand() - 0.5) * w * 0.6,
        2.5,
        1.2,
        "#b9a88766",
      );
    }
  }
}
function tree(x, y, k = 1, type = 0) {
  g.save();
  g.translate(x, y);
  g.scale(k, k);
  ellipse(g, 5, 9, 23, 12, "#486b493b");
  round(g, -4, -8, 8, 24, 2, "#7e6146");
  if (type === 1) {
    path(
      g,
      [
        [-25, 2],
        [0, -43],
        [25, 2],
      ],
      "#3f755d",
      "#365c49",
      1.5,
    );
    path(
      g,
      [
        [-19, -10],
        [0, -55],
        [19, -10],
      ],
      "#5c9270",
    );
    path(
      g,
      [
        [-12, -31],
        [0, -64],
        [12, -31],
      ],
      "#89aa75",
    );
  } else {
    ellipse(g, -14, -16, 15, 18, "#527c50");
    ellipse(g, 10, -17, 20, 19, "#659153");
    ellipse(g, 0, -29, 21, 22, "#79a45f");
    ellipse(g, -9, -33, 10, 13, "#9cbb70");
    ellipse(g, 13, -7, 13, 11, "#628f59");
    if (type === 2)
      for (let j = 0; j < 6; j++)
        ellipse(g, (rand() - 0.5) * 32, -10 - rand() * 28, 3, 3, "#dfb5a5");
  }
  g.restore();
}
function bush(x, y, k = 1) {
  for (let i = 0; i < 3; i++)
    ellipse(
      g,
      x + (i - 1) * 9 * k,
      y - (i === 1 ? 6 : 0) * k,
      9 * k,
      7 * k,
      ["#6e9858", "#93b46a", "#7da15a"][i],
    );
}
function flowers(x, y, n = 6) {
  for (let i = 0; i < n; i++) {
    let xx = x + (rand() - 0.5) * 30,
      yy = y + (rand() - 0.5) * 16;
    line(
      g,
      [
        [xx, yy],
        [xx, yy - 5],
      ],
      "#698d4b",
      1.3,
    );
    ellipse(g, xx, yy - 5, 2.8, 2.8, pickColor());
  }
}
function pickColor() {
  return ["#f4e3a6", "#f1bbb6", "#f5f0cb", "#cea4c9"][Math.floor(rand() * 4)];
}
function sign(label, x, y) {
  let w = g.measureText(label).width;
  g.font = "bold 13px Georgia";
  w = g.measureText(label).width + 18;
  round(g, x - w / 2, y - 10, w, 21, 6, "#f6edcf", "#867f62", 1);
  text(g, label, x, y + 1, "bold 13px Georgia", "#464c37");
}
function cottage(x, y, k, wall, roof, kind) {
  g.save();
  g.translate(x, y);
  g.scale(k, k);
  ellipse(g, 7, 9, 60, 26, "#445c3d25");
  let body = "#6b6d4c";
  path(
    g,
    [
      [-44, -48],
      [45, -48],
      [67, -30],
      [67, 9],
      [44, 21],
      [-44, 21],
    ],
    wall,
    "#6d7054",
    1.5,
  );
  path(
    g,
    [
      [45, -48],
      [67, -30],
      [67, 9],
      [45, 21],
    ],
    "#00000016",
  );
  round(g, -45, -45, 90, 65, 3, wall, body, 1.5);
  path(
    g,
    [
      [-58, -42],
      [0, -87],
      [59, -42],
      [79, -29],
      [22, -78],
      [0, -91],
    ],
    roof,
    "#6b5e43",
    2,
  );
  path(
    g,
    [
      [-58, -42],
      [0, -89],
      [57, -42],
    ],
    roof,
    "#655d48",
    2,
  );
  path(
    g,
    [
      [0, -89],
      [22, -78],
      [78, -29],
      [57, -42],
    ],
    "#00000024",
  );
  for (let yy = -45; yy < 17; yy += 10)
    line(
      g,
      [
        [-44, yy],
        [44, yy],
      ],
      "#624d3d14",
      1,
    );
  round(g, -9, -15, 20, 35, 3, "#8c6d49", "#5b5944", 1.2);
  ellipse(g, 6, 3, 2, 2, "#e4c17d");
  for (let wx of [-32, 21]) {
    round(g, wx, -23, 14, 17, 2, "#f5d995", "#735e49", 1.8);
    line(
      g,
      [
        [wx + 7, -22],
        [wx + 7, -7],
      ],
      "#9d8154",
      1.5,
    );
    line(
      g,
      [
        [wx, -15],
        [wx + 14, -15],
      ],
      "#9d8154",
      1.5,
    );
  }
  round(g, -29, -78, 12, 24, 1, "#977d5d", "#6c6751");
  round(g, -32, -80, 18, 5, 1, "#a28a64");
  if (kind) {
    round(g, -22, -37, 44, 11, 2, "#f7eed1", "#6e7358");
    text(g, kind, 0, -31, "bold 9px Georgia", "#555c43");
  }
  g.restore();
}
function scene() {
  g.fillStyle = "#a8c48a";
  g.fillRect(0, 0, W, H);
  let grad = g.createLinearGradient(0, 0, 1000, 660);
  grad.addColorStop(0, "#bfd29a");
  grad.addColorStop(1, "#92b279");
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);
  for (let i = 0; i < 1300; i++) {
    let x = rand() * W,
      y = rand() * H;
    ellipse(g, x, y, rand() * 3 + 1, rand() * 1.8 + 0.5, rand() > 0.5 ? "#e1e6af55" : "#759d5d40");
  }
  // The river loops around the southern edge.
  g.beginPath();
  g.moveTo(-30, 575);
  g.bezierCurveTo(170, 515, 232, 640, 395, 580);
  g.bezierCurveTo(515, 533, 657, 625, 784, 566);
  g.bezierCurveTo(903, 511, 955, 551, 1040, 483);
  g.strokeStyle = "#749e78";
  g.lineWidth = 89;
  g.stroke();
  g.strokeStyle = "#d6d1a8";
  g.lineWidth = 77;
  g.stroke();
  g.strokeStyle = "#75aab0";
  g.lineWidth = 66;
  g.stroke();
  g.strokeStyle = "#91c2c3";
  g.lineWidth = 50;
  g.stroke();
  for (let i = 0; i < 115; i++) {
    let x = rand() * 1000,
      y = 575 + Math.sin(x / 100) * 18;
    if (x > 770) y -= (x - 770) * 0.32;
    line(
      g,
      [
        [x, y],
        [x + 5 + rand() * 12, y],
      ],
      "#d9ebd66c",
      1.5,
    );
  }
  // patterned paths are a connected little street network.
  for (const road of TownMotion.ROADS) trail(road.points, road.width);
  // square and fountain
  ellipse(g, 498, 320, 80, 48, "#bcac81", "#9c9d72", 2);
  ellipse(g, 498, 320, 73, 43, "#e4d7b2");
  for (let i = 0; i < 12; i++) {
    let a = (i * Math.PI) / 6;
    line(
      g,
      [
        [498 + Math.cos(a) * 26, 320 + Math.sin(a) * 15],
        [498 + Math.cos(a) * 70, 320 + Math.sin(a) * 40],
      ],
      "#bdad8b99",
      1.3,
    );
  }
  ellipse(g, 498, 308, 28, 17, "#8c9b91", "#736b57", 2);
  ellipse(g, 498, 304, 23, 13, "#80b6c1", "#d8e8d7", 2);
  round(g, 494, 282, 8, 21, 2, "#bbbca7");
  ellipse(g, 498, 283, 11, 5, "#e5dfc7");
  line(
    g,
    [
      [498, 280],
      [498, 266],
    ],
    "#f1f7e6",
    2,
  );
  for (let x of [435, 555]) {
    round(g, x - 13, 338, 26, 7, 2, "#8f7950");
    line(
      g,
      [
        [x - 10, 345],
        [x - 10, 352],
      ],
      "#665a42",
      3,
    );
    line(
      g,
      [
        [x + 10, 345],
        [x + 10, 352],
      ],
      "#665a42",
      3,
    );
  }
  // cottage neighborhoods and shop fronts
  cottage(103, 147, 0.64, "#f1d4af", "#ad7656");
  cottage(94, 440, 0.67, "#e8e1bc", "#71938d");
  cottage(862, 111, 0.65, "#f4e1b2", "#a87855");
  cottage(113, 289, 0.62, "#e3d2af", "#77917b");
  cottage(881, 400, 0.65, "#ecd4c7", "#987a94");
  cottage(863, 280, 0.62, "#efd3a0", "#b99052");
  cottage(292, 182, 1.02, "#f5d9af", "#bc7759", "BAKERY");
  cottage(498, 100, 0.91, "#ede4be", "#7d9c73", "FIRE FLY");
  cottage(228, 375, 0.95, "#dfd0b1", "#7b8d8a", "TINKERY");
  cottage(708, 361, 1, "#e9d5b7", "#8a799a", "BOOKS");
  // garden plots
  round(g, 671, 123, 120, 71, 9, "#d7c19a", "#9e966e", 2);
  for (let r = 0; r < 2; r++)
    for (let c = 0; c < 3; c++) {
      let x = 683 + c * 33,
        y = 135 + r * 26;
      round(g, x, y, 27, 18, 3, "#906f46");
      for (let j = 0; j < 3; j++) {
        let xx = x + 5 + j * 8;
        ellipse(g, xx, y + 8, 4, 5, "#7da154");
        ellipse(g, xx, y + 5, 3, 3, ["#e2ac56", "#e6a4a2", "#eae2a4"][c]);
      }
    }
  line(
    g,
    [
      [666, 125],
      [666, 194],
      [797, 194],
      [797, 125],
    ],
    "#c5b17f",
    3,
  );
  for (let x = 666; x <= 800; x += 13)
    line(
      g,
      [
        [x, 191],
        [x, 199],
      ],
      "#876c50",
      3,
    );
  // river pier and boat
  round(g, 485, 540, 39, 47, 3, "#a2875e", "#746749", 2);
  for (let y = 544; y < 585; y += 7)
    line(
      g,
      [
        [485, y],
        [523, y],
      ],
      "#d6b88b",
      1.5,
    );
  ellipse(g, 558, 585, 24, 9, "#916846", "#5e6250", 2);
  ellipse(g, 558, 585, 17, 5, "#b7a480");
  line(
    g,
    [
      [548, 570],
      [566, 593],
    ],
    "#d9bd8e",
    3,
  );
  // lush landscape clusters and scattered little flowers
  let woods = [
    [34, 85],
    [65, 92],
    [28, 145],
    [164, 112],
    [205, 137],
    [345, 88],
    [371, 116],
    [413, 62],
    [590, 61],
    [620, 87],
    [795, 55],
    [927, 76],
    [967, 108],
    [964, 181],
    [916, 230],
    [954, 327],
    [928, 478],
    [780, 474],
    [812, 518],
    [695, 532],
    [642, 551],
    [395, 543],
    [351, 555],
    [270, 510],
    [195, 525],
    [45, 509],
    [49, 395],
    [41, 261],
    [166, 294],
    [363, 311],
    [618, 314],
    [614, 424],
    [385, 427],
    [315, 367],
    [794, 365],
    [749, 289],
  ];
  woods.forEach(([x, y], i) =>
    tree(x, y, 0.65 + rand() * 0.45, i % 5 === 0 ? 1 : i % 4 === 0 ? 2 : 0),
  );
  for (let [x, y] of [
    [158, 190],
    [57, 345],
    [327, 224],
    [392, 203],
    [553, 159],
    [595, 229],
    [786, 239],
    [822, 401],
    [655, 430],
    [278, 441],
    [458, 445],
    [551, 503],
    [145, 463],
    [333, 484],
    [91, 100],
  ]) {
    bush(x, y, 0.9);
    flowers(x + 12, y + 10);
  }
  sign("Crumb & Clover", 292, 236);
  sign("Firefly Inn", 498, 151);
  sign("Sunpatch Garden", 731, 215);
  sign("Bellflower Square", 498, 363);
  sign("The Tinkery", 228, 428);
  sign("The Book Nook", 708, 416);
  sign("Whisperbank", 505, 514);

  g.strokeStyle = "#f5efd1a0";
  g.lineWidth = 1;
  g.strokeRect(7, 7, 986, 646);
}
scene();
let positions = TownMotion.create(s.people, LOC),
  displayPos = [],
  visualTime = 0,
  darkness = 0;
const reducedMotion =
  typeof matchMedia === "function"
    ? matchMedia("(prefers-reduced-motion: reduce)")
    : { matches: false };
function bezierPoint(p, t) {
  let u = 1 - t;
  return [
    u * u * u * p[0][0] + 3 * u * u * t * p[1][0] + 3 * u * t * t * p[2][0] + t * t * t * p[3][0],
    u * u * u * p[0][1] + 3 * u * u * t * p[1][1] + 3 * u * t * t * p[2][1] + t * t * t * p[3][1],
  ];
}
const riverCurves = [
  [
    [-30, 575],
    [170, 515],
    [232, 640],
    [395, 580],
  ],
  [
    [395, 580],
    [515, 533],
    [657, 625],
    [784, 566],
  ],
  [
    [784, 566],
    [903, 511],
    [955, 551],
    [1040, 483],
  ],
];
const houses = [
  [103, 147, 0.64],
  [94, 440, 0.67],
  [862, 111, 0.65],
  [113, 289, 0.62],
  [881, 400, 0.65],
  [863, 280, 0.62],
  [292, 182, 1.02],
  [498, 100, 0.91],
  [228, 375, 0.95],
  [708, 361, 1],
];
function atmosphere(c, t, h, night) {
  // Flowing short highlights remain on the river centerline and drift with its bends.
  riverCurves.forEach((curve, j) => {
    for (let i = 0; i < 9; i++) {
      const f = (i / 9 + t * 0.000022 + j * 0.07) % 1,
        [x, y] = bezierPoint(curve, f),
        offset = Math.sin(i * 3.2 + j) * 15;
      line(
        c,
        [
          [x - 5, y + offset],
          [x + 5 + Math.sin(t * 0.002 + i) * 3, y + offset],
        ],
        "#e3f5e57c",
        1.8,
      );
    }
  });
  if (h >= 6 && h < 20 && s.weather !== "Rain") {
    // Smoke wanders from real chimneys; tiny butterflies orbit the planted beds.
    for (const [x, y, k] of [houses[6], houses[7]])
      for (let i = 0; i < 5; i++) {
        let f = (t * 0.00022 + i / 5) % 1;
        ellipse(
          c,
          x - 23 * k + f * 18 + Math.sin(f * 5 + i) * 5,
          y - 78 * k - f * 28,
          3 + f * 5,
          2 + f * 3,
          "rgba(243,239,218," + 0.24 * (1 - f) + ")",
        );
      }
    [
      [655, 211],
      [343, 244],
      [565, 160],
      [760, 222],
    ].forEach(([x, y], i) => {
      let px = x + Math.sin(t * 0.0008 + i * 2) * 12,
        py = y + Math.cos(t * 0.0011 + i) * 7,
        wing = 1 + Math.abs(Math.sin(t * 0.015 + i)) * 2.5;
      ellipse(c, px - wing, py, wing, 2.2, "#f3d18b");
      ellipse(c, px + wing, py, wing, 2.2, "#e9b9a2");
    });
  }
  // Fountain droplets.
  for (let i = 0; i < 5; i++) {
    const f = (t * 0.001 + i / 5) % 1;
    ellipse(
      c,
      498 + Math.sin(f * Math.PI) * Math.cos(i * 2) * 14,
      280 - Math.sin(f * Math.PI) * 8 + f * 20,
      1.2,
      1.7,
      "#f0f9e6b0",
    );
  }
}
function nightLights(c, t, night) {
  if (night <= 0.025) return;
  c.save();
  c.globalAlpha = Math.min(0.8, night * 2.4);
  for (const [x, y, k] of houses) {
    for (const wx of [-25, 28]) {
      ellipse(c, x + wx * k, y - 15 * k, 11 * k, 10 * k, "#f9d67632");
      round(c, x + (wx - 5) * k, y - 21 * k, 10 * k, 12 * k, 2, "#f9d889");
    }
  }
  c.restore();
  for (let i = 0; i < 18; i++) {
    let x = ((i * 151 + 55) % W) + Math.sin(t * 0.001 + i) * 6,
      y = 350 + ((i * 79) % 230) + Math.cos(t * 0.0013 + i) * 4;
    ellipse(c, x, y, 1.2 + Math.sin(t * 0.004 + i) * 0.65, 1.3, "#fff0a2aa");
  }
}
function activityProp(c, x, y, i, t) {
  const a = s.people[i],
    p = positions[i];
  if (p.moving || a.loc.startsWith("home")) return;
  const swing = Math.sin(t * 0.006 + i) * 3;
  if (i === 1 && a.loc === "river") {
    line(
      c,
      [
        [x + 10, y - 10],
        [x + 27, y - 23],
        [x + 32, y + 8],
      ],
      "#7a6348",
      1.5,
    );
    ellipse(c, x + 32, y + 10, 3, 1.7, "#e2a36d");
  }
  if (i === 2 && a.loc === "garden") {
    round(c, x + 8, y - 7 + swing, 9, 7, 2, "#719ba3", "#526b68");
    line(
      c,
      [
        [x + 17, y - 6 + swing],
        [x + 22, y - 3 + swing],
      ],
      "#719ba3",
      2,
    );
    ellipse(c, x + 24, y + 1 + swing, 1, 2, "#d6eef0");
  }
  if (i === 0 && a.loc === "bakery") {
    ellipse(c, x + 11, y - 8 + swing, 6, 3, "#e5ba70", "#96724b");
    line(
      c,
      [
        [x + 9, y - 10 + swing],
        [x + 13, y - 7 + swing],
      ],
      "#f6e0a8",
    );
  }
  if (i === 4 && a.loc === "library") {
    round(c, x + 8, y - 12, 8, 7, 1, "#f4deb7", "#7d6956");
    line(
      c,
      [
        [x + 12, y - 11],
        [x + 12, y - 6],
      ],
      "#7d6956",
    );
  }
  if (i === 3 && a.loc === "workshop") {
    line(
      c,
      [
        [x + 10, y - 11],
        [x + 14 + swing, y - 19],
      ],
      "#735c46",
      2.5,
    );
    line(
      c,
      [
        [x + 11 + swing, y - 20],
        [x + 17 + swing, y - 18],
      ],
      "#819291",
      3,
    );
  }
}
function drawResident(c, x, y, i, t) {
  let p = PEOPLE[i],
    a = s.people[i],
    moving = positions[i].moving;
  let bob = moving ? Math.sin(t * 0.016 + i) * 2 : Math.sin(t * 0.003 + i) * 0.6;
  const meeting = !moving && positions[i].meeting;
  const facing = meeting ? -meeting.side : 0,
    angry = meeting?.kind === "dispute";
  const turn = meeting && !reducedMotion.matches && Math.sin(t * 0.003) * facing > 0;
  if (turn) bob += meeting.kind === "moment" ? -3 : angry ? -1 : 1;
  let yy = y + bob;
  ellipse(c, x, y + 5, 12, 5, "#29483150");
  if (i === selected) {
    ellipse(c, x, y + 2, 18, 10, "#fff4bd60", "#fff5bc", 2.5);
  }
  if (ring?.person === i) drawRing(c, x, y);
  let leg = moving ? Math.sin(t * 0.024 + i) * 3 : 0;
  line(
    c,
    [
      [x - 4, yy - 3],
      [x - 5 + leg, yy + 5],
    ],
    "#4b4c47",
    4,
  );
  line(
    c,
    [
      [x + 4, yy - 3],
      [x + 5 - leg, yy + 5],
    ],
    "#4b4c47",
    4,
  );
  round(c, x - 8, yy - 18, 16, 16, 5, p.color, "#424a3d", 1.2);
  line(
    c,
    [
      [x - 7, yy - 15],
      [x - 11, yy - (turn && facing < 0 ? 16 : 7)],
    ],
    p.color,
    4,
  );
  line(
    c,
    [
      [x + 7, yy - 15],
      [x + 11, yy - (turn && facing > 0 ? 16 : 8)],
    ],
    p.color,
    4,
  );
  ellipse(c, x, yy - 23, 9, 10, "#f5cba6", "#554a3f", 1.1);
  ellipse(c, x, yy - 29, 9, 5, p.hair);
  ellipse(c, x - 3 + facing, yy - 23, 1.2, 1.3, "#493a31");
  ellipse(c, x + 3 + facing, yy - 23, 1.2, 1.3, "#493a31");
  line(
    c,
    [
      [x - 2, yy - 19],
      [x + facing, angry ? yy - 21 : yy - 18],
      [x + 3 + facing, yy - 19],
    ],
    "#a67558",
    0.8,
  );
  if (i === 0) {
    round(c, x - 9, yy - 35, 18, 8, 3, "#f9eee1", "#9d947e");
  }
  if (i === 1) {
    round(c, x - 11, yy - 33, 22, 4, 2, "#b7a16e");
  }
  if (i === 2) {
    ellipse(c, x + 7, yy - 30, 5, 5, "#efc65d");
  }
  if (i === 3) {
    ellipse(c, x - 3, yy - 23, 3.2, 3.2, "#f4d4ad66", "#55584f", 1);
    ellipse(c, x + 3, yy - 23, 3.2, 3.2, "#f4d4ad66", "#55584f", 1);
  }
  if (i === 4) {
    round(c, x - 9, yy - 14, 6, 9, 1, "#766184");
  }
  if (i === 5) {
    path(
      c,
      [
        [x - 10, yy - 30],
        [x + 2, yy - 40],
        [x + 12, yy - 30],
      ],
      "#eac569",
      "#8f7750",
    );
  }
  if (!meeting) activityProp(c, x, y, i, t);
  if (i === selected || i === hover) {
    let w = 42;
    round(c, x - w / 2, yy - 59, w, 17, 6, "#2f4839", "#f8f0d3");
    text(c, p.name, x, yy - 50, "bold 11px Arial", "#fff6df");
  }
}
// Share the same expression and accessible name between map and feed.
const chatIcon =
  '<svg aria-hidden="true" viewBox="0 0 44 38" stroke="currentColor" stroke-width="2.1" stroke-linejoin="round"><path fill="#d6e7cc" d="M21 10h13q8 0 8 8v5q0 6-6 7v6l-8-6h-7q-8 0-8-8v-4q0-8 8-8Z"/><path fill="#fffbe8" d="M12 2h11q10 0 10 10v3q0 9-10 9h-7l-8 6v-7q-6-2-6-9v-2Q2 2 12 2Z"/><g stroke="none" fill="currentColor"><circle cx="10" cy="13" r="2"/><circle cx="17.5" cy="13" r="2"/><circle cx="25" cy="13" r="2"/></g></svg>';
const symbols = {
  outing: ["☾", "Out and about", "#e7e8f2", "#565977"],
  chat: [chatIcon, "Conversation", "#fff9de", "#37583f"],
  moment: ["😊", "Friendly moment", "#fff0bd", "#775011"],
  dispute: ["😠", "Argument", "#ffe1d2", "#913b30"],
  repair: ["♥", "Reconciliation", "#ffe6e7", "#973957"],
  apology: ["♥", "Apology", "#ffe6e7", "#973957"],
  gathering: ["✿", "Gathering", "#e1efd9", "#426348"],
  space: ["↝", "Giving space", "#e7e8f2", "#565977"],
};
function speaker(i) {
  return (
    '<button type="button" class="speaker" data-speaker="' +
    i +
    '">' +
    escape(PEOPLE[i].name) +
    "</button>"
  );
}
function stamp(e) {
  return "Day " + day(e) + " · " + time(hour(e)) + " · " + LOC[e.loc].name;
}
const residentNames = new RegExp("\\b(" + PEOPLE.map((p) => p.name).join("|") + ")\\b", "g");
function entryMarkup(e) {
  const [mark, label, paper, ink] =
    e.kind === "outing" && e.progress
      ? ["☀", "Morning progress", "#fff5cf", "#765627"]
      : symbols[e.kind];
  const test = sandboxMode && Array.isArray(s.sandboxTests) && s.sandboxTests.includes(e.id);
  const heading =
    '<div class="stamp"><span class="symbol" title="' +
    label +
    '" aria-label="' +
    label +
    '" style="--cue-paper:' +
    paper +
    ";--cue-ink:" +
    ink +
    '">' +
    mark +
    "</span>" +
    "<span>" +
    escape(stamp(e)) +
    "</span>" +
    (test ? '<b class="test-label">Sandbox test</b>' : "") +
    '<span class="now" hidden>Now</span></div>';
  let body;
  if (e.kind === "chat") {
    body = Town.dialogue(e)
      .map((line) => "<p>" + speaker(line.id) + " “" + escape(line.text) + "”</p>")
      .join("");
  } else {
    // Only resident names from the record become links, never imported HTML.
    const copy = TownGuide.account(e, Town),
      linked = escape(copy).replace(residentNames, (name) => {
        const i = e.ids.find((id) => PEOPLE[id].name === name);
        return i === undefined ? name : speaker(i);
      });
    body =
      "<p>" +
      (e.kind === "gathering" ? e.ids.map(speaker).join(", ") + " · " : "") +
      linked +
      "</p>";
    if (e.script === 1)
      body += Town.dialogue(e)
        .map((line) => '<p class="spoken">' + speaker(line.id) + " “" + escape(line.text) + "”</p>")
        .join("");
    const effects = TownGuide.effects(e, Town);
    if (effects) body += '<p class="outcome">' + escape(effects) + "</p>";
  }
  return heading + body;
}
let feedSignature = "",
  reading = null,
  highlighted = null,
  highlightTimer;
// Keep an entry and its offset, since the oldest stored rows can fall out
// of either history while the reader is partway through the log.
function rememberFeedPosition() {
  const list = $("encounters");
  if (!list.clientHeight) return;
  if (list.scrollHeight - list.clientHeight - list.scrollTop <= 5) {
    reading = null;
    $("newEntries").hidden = true;
    return;
  }
  const top = list.getBoundingClientRect().top;
  const row = [...list.children].find((el) => el.getBoundingClientRect().bottom > top);
  if (row?.id) reading = { id: row.id, offset: row.getBoundingClientRect().top - top };
}
function restoreFeedPosition() {
  const list = $("encounters");
  if (!list.clientHeight) return;
  list.classList.toggle("has-overflow", list.scrollHeight > list.clientHeight + 1);
  if (reading) {
    const row = $(reading.id);
    if (row)
      list.scrollTop +=
        row.getBoundingClientRect().top - list.getBoundingClientRect().top - reading.offset;
    else list.scrollTop = 0;
  } else list.scrollTop = list.scrollHeight;
  rememberFeedPosition();
}
function showLatest() {
  reading = null;
  $("newEntries").hidden = true;
  restoreFeedPosition();
}
function updateFeed() {
  const list = $("encounters");
  const lastTest = sandboxMode && Array.isArray(s.sandboxTests) ? s.sandboxTests.at(-1) : null;
  const rows = [
    ...(s.outings || []),
    ...(s.chats || []),
    ...(s.social || []).filter((e) => e.kind !== "drift"),
  ].sort((a, b) => a.tick - b.tick || Number(a.id === lastTest) - Number(b.id === lastTest));
  const signature = JSON.stringify([rows, s.sandboxTests]);
  if (signature === feedSignature) return;
  feedSignature = signature;
  rememberFeedPosition();
  const active = document.activeElement?.closest?.(".exchange");
  const focused = active && document.activeElement.dataset.speaker;
  const last = list.lastElementChild?.id;
  list.innerHTML = rows.length
    ? rows
        .map(
          (e) =>
            '<article tabindex="-1" class="exchange" id="exchange-' +
            e.id +
            '">' +
            entryMarkup(e) +
            "</article>",
        )
        .join("")
    : '<p class="quiet-town">Waiting for the first conversation…</p>';
  if (!rows.length) showLatest();
  else if (reading && last !== list.lastElementChild?.id) $("newEntries").hidden = false;
  if (active && $(active.id)) {
    const target = focused
      ? $(active.id).querySelector('[data-speaker="' + focused + '"]')
      : $(active.id);
    target?.focus({ preventScroll: true });
  }
  markLive();
}
function markLive() {
  const live = new Set(spokenCues.split(",").map((id) => "exchange-" + id));
  for (const el of $("encounters").querySelectorAll(".exchange .now")) {
    el.hidden = !live.has(el.closest(".exchange").id);
  }
  restoreFeedPosition();
}
// Point out an exchange inside the feed's own scroll area.
function markExchange(id) {
  const row = $("exchange-" + id),
    list = $("encounters");
  if (!row || !list.clientHeight) return;
  clearTimeout(highlightTimer);
  highlighted?.classList.remove("chosen");
  highlighted = row;
  row.classList.add("chosen");
  highlightTimer = setTimeout(() => {
    row.classList.remove("chosen");
    highlighted = null;
  }, 1800);
  list.scrollTop += row.getBoundingClientRect().top - list.getBoundingClientRect().top;
  rememberFeedPosition();
}
function openExchange(id) {
  const row = $("exchange-" + id);
  if (!row) return;
  if (mobileView !== "town") setMobileView("town");
  window.scrollTo(0, 0);
  updateLayout();
  desktopPanels.aroundBody = true;
  refreshDashboardPanels();
  if (isResidentMobile()) $("aroundPanel").scrollIntoView({ block: "start" });
  else window.scrollTo(0, 0);
  markExchange(id);
  row.focus({ preventScroll: true });
}
function initFeed() {
  $("encounters").addEventListener("scroll", rememberFeedPosition);
  $("newEntries").onclick = () => {
    showLatest();
    $("encounters").focus({ preventScroll: true });
  };
  $("encounters").onclick = (event) => {
    const button = event.target.closest("[data-speaker]");
    if (!button) return;
    followNeighbor(Number(button.dataset.speaker));
  };
}
// One compact tip serves residents and bubbles: {person} or {cue}, pinned
// after a tap or an opened bubble. The feed keeps the full story.
let tip = null,
  returningFocus = false;
function tipCopy() {
  if (tip.person !== undefined) {
    const { activity, place } = activityAt(tip.person);
    return [PEOPLE[tip.person].name, activity, activity.includes(place) ? "" : place];
  }
  const e = talking.find((e) => String(e.id) === tip.cue);
  return (
    e && [
      e.ids.map((i) => PEOPLE[i].name).join(" & "),
      TownGuide.cueSummary(e, Town),
      LOC[e.loc].name,
    ]
  );
}
function showTip(target) {
  tip = target;
  placeTip();
}
function hideTip() {
  if (!tip) return;
  const box = $("mapTip"),
    focused = box.contains?.(document.activeElement);
  const cue = $("cue-" + tip.cue);
  tip = null;
  box.hidden = true;
  // Do not strand the keyboard when a bubble ends or its tip is dismissed.
  if (focused) {
    returningFocus = true;
    // The following bar is hidden in the other phone views.
    const visible =
      isResidentMobile() && mobileView !== "town"
        ? document.querySelector('[data-mobile-tab="' + mobileView + '"]')
        : $("followedName");
    (cue || visible).focus({ preventScroll: true });
    returningFocus = false;
  }
}
// Uses the map's own coordinates, so the docking animation carries the tip
// along. Keep it within the part of the map that is on screen.
function placeTip() {
  if (!tip) return;
  const copy = tipCopy(),
    box = $("mapTip"),
    cue = tip.cue !== undefined && $("cue-" + tip.cue);
  if (!copy || (tip.cue !== undefined && !cue)) {
    hideTip();
    return;
  }
  ["tipName", "tipActivity", "tipPlace"].forEach((id, i) => setText(id, copy[i]));
  $("tipRead").hidden = !(cue && tip.pinned);
  box.hidden = false;
  const map = box.parentElement,
    w = map.offsetWidth,
    h = map.offsetHeight,
    r = map.getBoundingClientRect(),
    zoom = r.width / w || 1;
  const nav = document.querySelector(".mobile-nav").getBoundingClientRect();
  const top = Math.max(0, -r.top / zoom),
    bottom = Math.min(h, ((nav.height ? nav.top : innerHeight) - r.top) / zoom);
  const left = Math.max(0, -r.left / zoom),
    right = Math.min(w, (innerWidth - r.left) / zoom);
  let x,
    over,
    under,
    below = false;
  if (cue) {
    const site = LOC[talking.find((e) => String(e.id) === tip.cue).loc];
    x = cue.offsetLeft;
    over = cue.offsetTop - cue.offsetHeight / 2 - 7;
    under = ((site.y + 13) * h) / H + 6;
  } else {
    const p = positions[tip.person];
    x = (p.x * w) / W;
    over = ((p.y - 60) * h) / H - 6;
    under = ((p.y + 13) * h) / H + 6;
    // A speech bubble already sits above a pair that is talking.
    below = talking.some((e) => e.ids.includes(tip.person));
  }
  const width = box.offsetWidth,
    height = box.offsetHeight,
    edge = 5;
  const fitsOver = over - height >= top + edge,
    fitsUnder = under + height <= bottom - edge;
  const y = fitsUnder && (below || !fitsOver) ? under : over - height;
  const within = (n, min, max) => Math.max(min, Math.min(n, max));
  box.style.transform =
    "translate(" +
    Math.round(within(x - width / 2, left + edge, right - width - edge)) +
    "px," +
    Math.round(within(y, top + edge, bottom - height - edge)) +
    "px)";
  box.style.visibility = under < top || over > bottom ? "hidden" : "";
}
function initTips() {
  const layer = $("mapCues"),
    cueAt = (event) => event.target.closest?.("[data-exchange]");
  const hoverCue = (event) => {
    const cue = cueAt(event);
    if (cue && !tip?.pinned) showTip({ cue: cue.dataset.exchange });
  };
  const leaveCue = (event) => {
    if (cueAt(event) && tip?.cue !== undefined && !tip.pinned) hideTip();
  };
  layer.addEventListener("pointerover", (event) => {
    if (event.pointerType !== "touch") hoverCue(event);
  });
  layer.addEventListener("pointerout", leaveCue);
  layer.addEventListener("focusin", (event) => {
    if (!returningFocus && event.target.matches(":focus-visible")) hoverCue(event);
  });
  layer.addEventListener("focusout", leaveCue);
  layer.onclick = (event) => {
    const id = cueAt(event)?.dataset.exchange;
    if (id === undefined) return;
    const keyboard = !event.detail;
    // A second tap puts the tip away.
    if (tip?.pinned && tip.cue === id && !keyboard) {
      hideTip();
      return;
    }
    showTip({ cue: id, pinned: true });
    if (!isResidentMobile()) markExchange(id);
    if (keyboard) $("tipRead").focus({ preventScroll: true });
  };
  $("tipRead").onclick = () => {
    const id = tip?.cue;
    hideTip();
    if (id !== undefined) openExchange(id);
  };
  // Taps on the map choose their own result when the click arrives.
  document.addEventListener("pointerdown", (event) => {
    if (!event.target.closest?.(".map-scene")) hideTip();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") hideTip();
  });
  $("followedName").onclick = () => followNeighbor(selected);
}
function followNeighbor(id) {
  if (mobileView === "news") setMobileView("town");
  if (isResidentMobile()) setMobileView("residents");
  selectResident(id);
  if (!isResidentMobile()) showDesktopResident();
  else $("residentButton" + id).focus?.({ preventScroll: true });
}
let spokenCues = "";
function drawEncounters() {
  const active = cues.visible(s, positions, LOC, performance.now());
  const ids = active.map((e) => e.id).join(",");
  if (ids === spokenCues) return;
  spokenCues = ids;
  // Both the neighbors who started and those who finished get new wording.
  const affected = new Set([...talking, ...active].flatMap((e) => e.ids));
  talking = active;
  for (const i of affected) updateActivity(i);
  $("encounterStatus").textContent = active.map((e) => TownGuide.account(e, Town)).join(" ");
  const bubbles = $("mapCues");
  const seen = new Set();
  for (const e of active) {
    const [mark, label, paper, ink] = symbols[e.kind];
    const site = LOC[e.loc],
      group = active.filter((other) => other.loc === e.loc);
    const offset = group.indexOf(e) - (group.length - 1) / 2;
    const center = site.x + (positions[e.ids[0]].meeting?.offset || 0);
    const left =
      "calc(" +
      center / 10 +
      "% + " +
      offset * (docked || isResidentMobile() || mobileView === "news" ? 27 : 6) +
      "px)";
    const description =
      label + ": " + e.ids.map((i) => PEOPLE[i].name).join(" and ") + ", " + site.name;
    const id = "cue-" + e.id;
    seen.add(id);
    if ($(id)) {
      $(id).style.left = left;
      continue;
    }
    const button = document.createElement("button");
    button.type = "button";
    button.className = "map-cue";
    button.id = id;
    button.setAttribute("data-exchange", e.id);
    button.setAttribute("aria-label", description);
    button.style.cssText =
      "--cue-ink:" +
      ink +
      ";--cue-paper:" +
      paper +
      ";left:" +
      left +
      ";top:" +
      Math.max(11, (site.y - 88) / 6.6) +
      "%";
    if (e.kind === "chat") {
      button.classList.add("chat-cue");
      button.innerHTML = chatIcon;
    } else button.textContent = mark;
    bubbles.append(button);
  }
  for (const button of bubbles.querySelectorAll("button"))
    if (!seen.has(button.id)) button.remove();
  markLive();
}
function draw(t, dt) {
  const reduced = reducedMotion.matches;
  if (!s.paused && !reduced) visualTime += dt;
  const vt = visualTime,
    h = hour(s),
    targetDark = h < 5 || h >= 21 ? 0.32 : h < 6 || h >= 19 ? 0.18 : 0;
  darkness = reduced ? targetDark : darkness + (targetDark - darkness) * Math.min(1, dt / 450);
  ctx.drawImage(scenery, 0, 0);
  if (!docked && mobileView !== "news" && (!isResidentMobile() || mobileView === "town")) {
    ctx.save();
    ctx.translate(943, 56);
    ellipse(ctx, 0, 0, 30, 30, "#f8edd1c9", "#88956c", 1.5);
    path(
      ctx,
      [
        [0, -22],
        [6, 2],
        [0, 0],
        [-6, 2],
      ],
      "#44654c",
    );
    path(
      ctx,
      [
        [0, 21],
        [-5, -1],
        [0, 1],
        [5, -1],
      ],
      "#ab956f",
    );
    text(ctx, "N", 0, -37, "bold 12px Georgia", "#426943");
    ctx.restore();
  }
  atmosphere(ctx, vt, h, darkness);
  if (darkness > 0.005) {
    ctx.fillStyle = "rgba(31,48,88," + darkness + ")";
    ctx.fillRect(0, 0, W, H);
    nightLights(ctx, vt, darkness);
  }
  if (s.weather === "Rain") {
    for (let i = 0; i < 75; i++) {
      let x = (i * 117 + vt * 0.09) % W,
        y = (i * 53 + vt * 0.2) % H;
      line(
        ctx,
        [
          [x, y],
          [x - 4, y + 8],
        ],
        "#f0f6e780",
        1.5,
      );
    }
  } else if (s.weather === "Mist") {
    ctx.fillStyle = "#e8eee42e";
    ctx.fillRect(0, 0, W, H);
  }
  TownMotion.advance(
    positions,
    s.people,
    LOC,
    dt,
    s.speed,
    s.paused,
    reduced,
    cues.participants(s),
  );
  for (const i of returning) {
    if (!TownMotion.returningHome(s.people[i], positions[i])) {
      returning.delete(i);
      updateActivity(i);
    }
  }
  displayPos = positions.map((p, i) => ({ x: p.x, y: p.y, i }));
  if (sandboxMode && !toolsHidden && $("devRoutes").checked) {
    for (const { points: road } of TownMotion.ROADS) line(ctx, road, "#745a9c75", 2);
    positions.forEach((p, i) => {
      if (p.waypoints.length) line(ctx, [[p.x, p.y], ...p.waypoints], PEOPLE[i].color, 3);
    });
  }
  if (sandboxMode) {
    const moving = positions.filter((p) => p.moving).length;
    const status = "Tick " + s.tick + " · " + moving + " of " + positions.length + " moving";
    if ($("devInspector").textContent !== status) $("devInspector").textContent = status;
  }
  displayPos.sort((a, b) => a.y - b.y).forEach((p) => drawResident(ctx, p.x, p.y, p.i, vt));
  drawEncounters();
  trackPointer();
  placeTip();
}
// The nearest resident within reach, drawn in front when two are level.
function hit(e, touch = false) {
  const r = canvas.getBoundingClientRect(),
    x = ((e.clientX - r.left) * W) / r.width,
    y = ((e.clientY - r.top) * H) / r.height;
  let found = -1,
    gap = touch ? Math.max(28, (22 * W) / r.width) : 28;
  for (const p of displayPos) {
    const distance = Math.hypot(p.x - x, p.y - 17 - y);
    if (distance <= gap) {
      gap = distance;
      found = p.i;
    }
  }
  return found;
}
// Residents can walk under a resting mouse, so check again on each frame.
let pointer = null,
  touched = false,
  ring = null;
function trackPointer() {
  const i = pointer ? hit(pointer) : -1;
  if (i === hover) return;
  hover = i;
  canvas.style.cursor = i >= 0 ? "pointer" : "default";
  if (tip?.pinned) return;
  if (i >= 0) showTip({ person: i });
  else if (tip?.person !== undefined) hideTip();
}
canvas.addEventListener("pointermove", (e) => {
  if (e.pointerType !== "touch") {
    pointer = { clientX: e.clientX, clientY: e.clientY };
    trackPointer();
  }
});
canvas.addEventListener("pointerleave", () => {
  pointer = null;
  trackPointer();
});
canvas.addEventListener("pointerdown", (e) => {
  touched = e.pointerType === "touch";
});
canvas.addEventListener("click", (e) => {
  const i = hit(e, touched);
  if (i < 0) {
    hideTip();
    return;
  }
  // A second tap on the same neighbor puts the tip away.
  const close = touched && tip?.pinned && tip.person === i;
  followOnMap(i);
  if (!close && (touched || isResidentMobile())) ring = { person: i, start: performance.now() };
  if (close) hideTip();
  else showTip({ person: i, pinned: touched });
});
// A brief golden confirmation on phones. Real time, so it also plays while
// the town is paused. With reduced motion it appears and goes without moving.
function drawRing(c, x, y) {
  const age = (performance.now() - ring.start) / 1000;
  if (age >= 1) {
    ring = null;
    return;
  }
  const grow = reducedMotion.matches ? 0.4 : 1 - (1 - age) ** 2;
  c.save();
  c.globalAlpha = reducedMotion.matches ? 1 : Math.min(1, 2 * (1 - age));
  for (const [width, color] of [
    [10, "#fff6d0"],
    [5, "#e0a01d"],
  ])
    ellipse(c, x, y - 10, 24 + grow * 24, 24 + grow * 24, "#0000", color, width);
  c.restore();
}
function frame(t) {
  const dt = Math.max(0, t - last);
  last = t;
  draw(t, Math.min(dt, 80));
  requestAnimationFrame(frame);
}
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    stopEventPulse();
    cues.clear();
  }
  if (!document.hidden) {
    if (sandboxMode) advanceSandbox(true);
    else if (accessKey) enqueue().then(schedulePoll);
  }
});
function initSandbox() {
  let storage = null;
  try {
    storage = window.localStorage;
  } catch {}
  const scope =
    globalThis.EVERMERE_SANDBOX_SCOPE === undefined
      ? liveDeployment
        ? "production-sandbox"
        : "local:development"
      : globalThis.EVERMERE_SANDBOX_SCOPE;
  sandboxStore = TownSandbox.openLocalStore(storage, scope);
  const loaded = sandboxStore.sync();
  s = loaded.town || Town.fresh();
  TownSandbox.advanceClock(s, Date.now());
  positions = TownMotion.create(s.people, LOC);
  hideGate();
  window.addEventListener?.("storage", (event) => {
    if (event.key === sandboxStore.key || event.key === null) advanceSandbox(true);
  });
  $("sandboxPanel").hidden = false;
  $("sandboxLink").hidden = true;
  $("sandboxExit").hidden = !liveDeployment;
  $("townTitle").textContent = "Evermere";
  $("clockCaption").textContent = "Sandbox clock · no cloud connection";
  $("reset").textContent = "Reset sandbox";
  $("import").hidden = true;
  $("signOut").hidden = true;
  $("devLocation").innerHTML = Object.entries(LOC)
    .map(([id, l]) => '<option value="' + id + '">' + escape(l.name) + "</option>")
    .join("");
  $("devEvent").innerHTML = EVENTS.map(
    (e) => '<option value="' + e.id + '">' + escape(e.name) + "</option>",
  ).join("");
  document
    .querySelectorAll("[data-dev-ticks]")
    .forEach((b) => (b.onclick = () => action("advance", { ticks: +b.dataset.devTicks })));
  document
    .querySelectorAll("[data-dev-hour]")
    .forEach((b) => (b.onclick = () => action("time", { hour: +b.dataset.devHour })));
  $("devWeather").onchange = () => action("weather", { weather: $("devWeather").value });
  $("devMove").onclick = () =>
    action("move", { person: devTarget ?? selected, loc: $("devLocation").value });
  $("devGather").onclick = () => action("gather");
  const peopleOptions = PEOPLE.map(
    (p, i) => '<option value="' + i + '">' + escape(p.name) + "</option>",
  ).join("");
  $("devResident").innerHTML =
    '<option value="follow">Follow map selection</option>' + peopleOptions;
  $("devResident").onchange = () => {
    if ($("devResident").value === "follow") {
      devTarget = null;
      refresh();
      return;
    }
    const id = Number($("devResident").value);
    if (Number.isInteger(id) && PEOPLE[id]) {
      devTarget = id;
      refresh();
    }
  };
  $("devFirst").innerHTML = $("devSecond").innerHTML = peopleOptions;
  $("devSecond").value = "1";
  $("devRandom").onchange = () => {
    $("devPair").hidden = $("devRandom").checked;
  };
  $("devPlace").innerHTML = Object.entries(LOC)
    .filter(([id]) => !id.startsWith("home"))
    .map(([id, l]) => '<option value="' + id + '">' + escape(l.name) + "</option>")
    .join("");
  $("devStage").onclick = () =>
    action("stageEncounter", {
      first: $("devRandom").checked ? null : Number($("devFirst").value),
      second: $("devRandom").checked ? null : Number($("devSecond").value),
      loc: $("devPlace").value,
      kind: $("devKind").value,
    });
  $("devNextEncounter").onclick = () => action("nextEncounter");
  $("devForceEvent").onclick = () => action("forceEvent", { event: $("devEvent").value });
  $("devReset").onclick = () => $("reset").onclick();
  $("devKept").onclick = () => {
    const kept = sandboxStore.kept();
    if (kept) download(kept, "Evermere-sandbox-unreadable.json");
  };
  persistSandbox();
  if (loaded.status === "invalid") $("devStatus").textContent = unreadable();
  sandboxClock();
}
initEventPulse();
initFeed();
initTips();
initMobileNavigation();
if (sandboxMode) initSandbox();
refresh();
requestAnimationFrame(frame);
if (!sandboxMode && accessKey) {
  enqueue().then((ok) => {
    if (ok) schedulePoll();
  });
}
