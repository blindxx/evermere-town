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
  hover = null;
let connected = false,
  loading = false,
  revision = -1,
  generation = 0,
  pollTimer = null,
  queue = Promise.resolve(),
  backlog = 0,
  sandboxStore = null;
// What the sandbox tools hold neighbors to. This page alone knows it, and it is never saved.
const held = {};
if (!sandboxMode)
  try {
    accessKey = sessionStorage.getItem(SESSION_KEY) || "";
  } catch {}
const cues = TownMotion.encounterCues();
// Nobody walks while the town is paused, so a new choice puts them in place at once.
const sameChoices = (people, before) =>
  people.every((a, i) => a.loc === before[i].loc && a.activity === before[i].activity);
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
        (data.town.paused && !sameChoices(data.town.people, s.people))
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
  TownSandbox.letGo(held);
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
  for (const id of ["devHold", "devFeelings", "devBond"]) $(id).disabled = catchingUp;
  $("encounterHelp").textContent = catchingUp
    ? "Town catching up… Jump will be available when caught up."
    : "Advances and saves up to one town day. Resume the clock first if paused.";
  if (!catchingUp && $("devStatus").textContent === "Town catching up. Try again when caught up.")
    $("devStatus").textContent = "Catch-up complete. Ready for testing.";
}
function sandboxAction(type, fields = {}) {
  if (!sandboxMode) return;
  // What was chosen for a neighbor is answered beside those controls. Let time that is
  // due pass first, so that a refused choice leaves nothing half done.
  const choosing = ["hold", "release", "feelings", "bond"].includes(type),
    status = choosing ? "devChoice" : "devStatus";
  if (choosing) advanceSandbox();
  $("devChoice").textContent = "";
  try {
    // The town this was meant for is gone. Leave the notice that says so.
    if (syncSandbox().status === "invalid") return;
    const previous = s,
      oldTick = s.tick,
      oldId = s.socialSeq ?? 0,
      before = s.people.map(({ loc, activity }) => ({ loc, activity }));
    s = TownSandbox.apply(s, { type, ...fields }, Date.now(), held);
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
      (s.paused && !sameChoices(s.people, before))
    )
      positions = TownMotion.create(s.people, LOC);
    if (persistSandbox()) {
      $(status).textContent = seeking
        ? found
          ? TownGuide.account(found, Town) + " · " + LOC[found.loc].name
          : "One town day passed without a pair encounter."
        : sandboxResult(type, fields);
      // These are set once. Left in place, they would be set again with the next one.
      if (type === "feelings") $("devMood").value = $("devEnergy").value = "";
      if (type === "bond") $("devCloseness").value = "";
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
    $(status).textContent = e.message;
    if (type === "nextEncounter") refreshEncounterControl();
  }
}
function sandboxResult(type, { person, mood, energy, first, second, value }) {
  // The line that names everyone held says it, for as long as it is true.
  if (type === "hold" || type === "release") return "";
  if (type === "feelings")
    return (
      "Set for " +
      PEOPLE[person].name +
      (mood === null ? "" : " · Mood " + mood + ", " + Town.mood(s.people[person])) +
      (energy === null ? "" : " · Energy " + energy)
    );
  if (type === "bond")
    return (
      "Set for " +
      PEOPLE[first].name +
      " and " +
      PEOPLE[second].name +
      " · Bond " +
      value +
      ", " +
      Town.relation(value)
    );
  return "Applied: " + type;
}
function advanceSandbox(forceSync = false) {
  if (!sandboxMode) return;
  const now = Date.now();
  // Read the store before a due tick or returning to the tab, not every animation frame.
  if (!forceSync && (s.paused || now - s.lastReal < 300000 / s.speed)) return;
  syncSandbox();
  const oldTick = s.tick,
    oldId = s.socialSeq ?? 0;
  if (TownSandbox.advanceClock(s, now, held)) {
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
// Whom the activity list was last built for, and everything in it.
let offeredTo = null,
  offered = "";
function refreshHolds(target) {
  const choices = TownSandbox.activities(s, target),
    list = target + ":" + choices.map((c) => c.activity).join();
  // Building it again would close an open list, so do it only when it differs.
  if (list !== offered) {
    const wanted = (target !== offeredTo && held[target]?.[1]) || $("devActivity").value,
      kinds = [...new Set(choices.map((c) => c.kind))];
    $("devActivity").innerHTML = kinds
      .map(
        (kind) =>
          '<optgroup label="' +
          ACTIVITY_GROUPS[kind] +
          '">' +
          choices
            .filter((c) => c.kind === kind)
            .map((c) => "<option>" + escape(c.activity) + "</option>")
            .join("") +
          "</optgroup>",
      )
      .join("");
    $("devActivity").value = (choices.find((c) => c.activity === wanted) || choices[0]).activity;
    // An event also changes the list, and must not change whom a bond is meant for.
    if (target !== offeredTo) {
      $("devWho").textContent = PEOPLE[target].name;
      $("devOther").innerHTML = PEOPLE.flatMap((p, i) =>
        i === target ? [] : ['<option value="' + i + '">' + escape(p.name) + "</option>"],
      ).join("");
    }
    offered = list;
    offeredTo = target;
    refreshSpots(target);
  }
  const names = Object.entries(held).map(
      ([i, [loc, activity]]) => PEOPLE[i].name + " (" + activity + ", " + LOC[loc].name + ")",
    ),
    line = names.length ? "Held: " + names.join(", ") + "." : "No one is held.";
  // It is read out when it changes.
  if ($("devHeld").textContent !== line) $("devHeld").textContent = line;
  $("devRelease").disabled = !held[target];
  $("devReleaseAll").hidden = names.length < 2;
}
const ACTIVITY_GROUPS = {
  work: "Work",
  rest: "Rest",
  late: "Late at night",
  event: "During this event",
  free: "Free time",
  other: "Everyday",
};
function refreshSpots(target) {
  const chosen = $("devSpot").value,
    { activity, places } = TownSandbox.activities(s, target).find(
      (c) => c.activity === $("devActivity").value,
    );
  $("devSpot").innerHTML = places
    .map((loc) => '<option value="' + loc + '">' + escape(LOC[loc].name) + "</option>")
    .join("");
  const [loc, now] = held[target] || [],
    wanted = now === activity ? loc : chosen;
  $("devSpot").value = places.includes(wanted) ? wanted : places[0];
}
const returning = new Set();
// Encounters whose bubbles are on the map right now, as last drawn.
let talking = [],
  // The same for the small bubbles beside one neighbor's head.
  thoughts = [];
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
  return {
    activity: activity.charAt(0).toUpperCase() + activity.slice(1),
    place,
    indoors: !encounter && !!Town.activityInfo(a.activity).inside,
  };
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
    refreshHolds(target);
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
  { W, H } = TownMap,
  drawMap = TownMap.create(ctx);
let positions = TownMotion.create(s.people, LOC),
  displayPos = [],
  visualTime = 0,
  darkness = 0;
const reducedMotion =
  typeof matchMedia === "function"
    ? matchMedia("(prefers-reduced-motion: reduce)")
    : { matches: false };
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
// One compact tip serves residents, buildings and bubbles: {person}, {place} or {cue}, pinned
// after a tap or an opened bubble. The feed keeps the full story.
let tip = null,
  returningFocus = false;
const { BUILDINGS } = TownMotion;
// The one umbrella two neighbors laugh under in a rainstorm, or a neighbor's own.
const sharing = (i) => talking.find((e) => e.trigger === "rain" && e.ids.includes(i));
const underUmbrella = (i) => !!sharing(i) || Town.hasUmbrella(s, i);
function umbrella(i) {
  const shared = sharing(i);
  return shared ? shared.ids[0] === i && "shared" : underUmbrella(i) && "own";
}
// What a neighbor is doing, with the cause of a feeling while it shows. Nobody kneads dough
// under an umbrella, so it goes unsaid on the way to something indoors.
function doing(i) {
  const felt = thoughts.find((n) => n.i === i && n.cause),
    { activity, indoors } = activityAt(i);
  return (
    activity +
    (underUmbrella(i) && !indoors ? " under an umbrella" : "") +
    (felt ? ", " + TownGuide.felt(felt.cause) : "")
  );
}
function tipCopy() {
  if (tip.place) return [LOC[tip.place].name, "", ""];
  if (tip.person !== undefined) {
    const { activity, place } = activityAt(tip.person);
    return [PEOPLE[tip.person].name, doing(tip.person), activity.includes(place) ? "" : place];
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
// Who is at a building, inside and out front. Each name follows that neighbor. Rebuilt only
// when something changes, so that it never drops the focus or a click.
function fillTipPeople() {
  const box = $("tipPeople");
  box.hidden = !tip.place;
  if (!tip.place) return;
  // Only a pinned list can be chosen from, also with the keyboard.
  box.inert = !tip.pinned;
  const { inside, front } = TownMotion.whoIsAt(tip.place, s, positions);
  const list = (title, ids) =>
    ids.length
      ? '<div role="group" aria-label="' +
        title +
        '"><h4>' +
        title +
        "</h4>" +
        ids
          .map(
            (i) =>
              '<button type="button" data-neighbor="' +
              i +
              '"><b>' +
              escape(PEOPLE[i].name) +
              "</b> · " +
              escape(doing(i)) +
              "</button>",
          )
          .join("") +
        "</div>"
      : "";
  const markup =
    list("Inside", inside) + list("Out front", front) || "<p>Nobody is here right now.</p>";
  if (box.dataset.shown === markup) return;
  const focused = document.activeElement?.closest?.("[data-neighbor]")?.dataset.neighbor;
  box.dataset.shown = markup;
  box.innerHTML = markup;
  if (focused === undefined) return;
  (box.querySelector('[data-neighbor="' + focused + '"]') || $("place-" + tip.place)).focus({
    preventScroll: true,
  });
}
function showTip(target) {
  tip = target;
  placeTip();
}
function hideTip() {
  if (!tip) return;
  const box = $("mapTip"),
    focused = box.contains?.(document.activeElement);
  const cue = $(tip.place ? "place-" + tip.place : "cue-" + tip.cue);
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
  fillTipPeople();
  box.classList.toggle("choosing", !!tip.place && !!tip.pinned);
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
  } else if (tip.place || positions[tip.person].inside) {
    // A building's own tip, or the tip of a neighbor inside it.
    const loc = tip.place || positions[tip.person].loc,
      building = BUILDINGS[loc],
      // The name of a followed neighbor inside shows over the roof.
      named = positions[selected].inside && positions[selected].loc === loc ? 17 : 0;
    x = (building.x * w) / W;
    over = ((building.y - 92 * building.size - named) * h) / H - 6;
    under = ((LOC[loc].y + 13) * h) / H + 6;
    // Sleep and feelings show over the roof.
    below = thoughts.some((n) => positions[n.i].inside && positions[n.i].loc === loc);
  } else {
    const p = positions[tip.person];
    x = (p.x * w) / W;
    over = ((p.y - (underUmbrella(tip.person) ? 77 : 60)) * h) / H - 6;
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
  // With no room above or below on a small map, a list goes beside its building, so that the
  // building can still be seen and tapped.
  if (tip.place && !fitsOver && !fitsUnder) {
    const aside = width / 2 + (72 * BUILDINGS[tip.place].size * w) / W;
    x += x - left < right - x ? aside : -aside;
  }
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
  // The buildings again, for the keyboard: one stop, then the arrow keys. A mouse or a finger
  // goes through these to the map.
  const places = $("mapPlaces"),
    order = Object.keys(BUILDINGS).sort((a, b) => BUILDINGS[a].x - BUILDINGS[b].x);
  places.innerHTML = order
    .map((loc, n) => {
      const { x, y, size } = BUILDINGS[loc];
      return (
        '<button type="button" id="place-' +
        loc +
        '" data-place="' +
        loc +
        '" tabindex="' +
        (n ? -1 : 0) +
        '" aria-label="' +
        escape("Who is at " + LOC[loc].name) +
        '" style="left:' +
        x / 10 +
        "%;top:" +
        ((y - 35 * size) * 100) / H +
        '%"></button>'
      );
    })
    .join("");
  const placeAt = (event) => event.target.closest?.("[data-place]")?.dataset.place;
  places.addEventListener("focusin", (event) => {
    const place = placeAt(event);
    if (!place) return;
    for (const loc of order) $("place-" + loc).tabIndex = loc === place ? 0 : -1;
    if (!returningFocus && event.target.matches(":focus-visible"))
      showTip({ place, focused: true });
  });
  places.addEventListener("focusout", () => {
    if (tip?.place && !tip.pinned) hideTip();
  });
  places.addEventListener("keydown", (event) => {
    const way = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!way) return;
    event.preventDefault();
    const next = order.indexOf(placeAt(event)) + way;
    $("place-" + order.at(next % order.length)).focus({ preventScroll: true });
  });
  places.onclick = (event) => {
    const place = placeAt(event);
    if (!place) return;
    showTip({ place, pinned: true });
    // With nobody to choose, the tip itself is read out.
    ($("tipPeople").querySelector("button") || $("mapTip")).focus({ preventScroll: true });
  };
  // A key held down opens a list once. It does not go on to choose from it.
  for (const box of [places, $("tipPeople")])
    box.addEventListener("keydown", (event) => {
      if (event.repeat && event.key === "Enter") event.preventDefault();
    });
  $("tipPeople").onclick = (event) => {
    const button = event.target.closest("[data-neighbor]");
    if (!button) return;
    const person = Number(button.dataset.neighbor),
      keyboard = !event.detail;
    followOnMap(person);
    if (keyboard) hideTip();
    showTip({ person, pinned: true });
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
    const left = "calc(" + center / 10 + "% + " + offset * (smallMap() ? 27 : 6) + "px)";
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
// Small bubbles are drawn on the map itself. The map tip also puts a feeling into words, and
// screen readers hear it once, as it starts. Anywhere else, words that come and go would move
// the page.
function updateThoughts() {
  const before = thoughts;
  thoughts = cues.thoughts(s, positions, performance.now());
  const felt = thoughts.filter((n) => n.cause),
    started = felt.filter((n) => !before.some((b) => b.i === n.i && b.cause === n.cause));
  if (started.length || !felt.length)
    setText(
      "feelingStatus",
      started.map((n) => PEOPLE[n.i].name + ": " + TownGuide.felt(n.cause) + ".").join(" "),
    );
}
const smallMap = () => docked || isResidentMobile() || mobileView === "news";
// Moves the neighbors, then passes map.js everything this frame shows.
function draw(t, dt) {
  const reduced = reducedMotion.matches;
  if (!s.paused && !reduced) visualTime += dt;
  const h = hour(s),
    targetDark = h < 5 || h >= 21 ? 0.32 : h < 6 || h >= 19 ? 0.18 : 0;
  darkness = reduced ? targetDark : darkness + (targetDark - darkness) * Math.min(1, dt / 450);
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
  // Back to front. Taps follow the same order.
  displayPos = positions
    .flatMap((p, i) => (p.inside ? [] : [{ x: p.x, y: p.y, i, umbrella: umbrella(i) }]))
    .sort((a, b) => a.y - b.y);
  if (sandboxMode) {
    const moving = positions.filter((p) => p.moving).length;
    const status = "Tick " + s.tick + " · " + moving + " of " + positions.length + " moving";
    if ($("devInspector").textContent !== status) $("devInspector").textContent = status;
  }
  // The tap ring lasts a second of real time, so it also plays while paused.
  const ringAge = ring ? (performance.now() - ring.start) / 1000 : 0;
  if (ringAge >= 1) ring = null;
  updateThoughts();
  drawMap({
    town: s,
    positions,
    residents: displayPos,
    selected,
    hover: hover?.person ?? -1,
    outlined: tip?.place ? [tip.place] : [],
    thoughts,
    ring: ring && { person: ring.person, age: ringAge },
    time: visualTime,
    darkness,
    reduced,
    small: smallMap(),
    full: !docked && mobileView !== "news" && (!isResidentMobile() || mobileView === "town"),
    routes: sandboxMode && !toolsHidden && $("devRoutes").checked,
  });
  drawEncounters();
  // A mouse left resting on the map does not take a tip away from the keyboard.
  if (!tip?.focused) trackPointer();
  placeTip();
}
// What a tap or the mouse means at this point: a neighbor's drawn figure first, then the
// building there, then the nearest neighbor within reach. A finger may also land just beside a
// small cottage. Nobody inside can be picked.
function hit(e, touch = false) {
  const r = canvas.getBoundingClientRect(),
    x = ((e.clientX - r.left) * W) / r.width,
    y = ((e.clientY - r.top) * H) / r.height,
    reach = Math.max(28, touch ? (22 * W) / r.width : 0);
  const figure = displayPos.findLast((p) => {
    const aside = Math.abs(p.x - x),
      up = p.y - y;
    return (
      (aside <= 12 && up <= 41 && up >= -8) || (p.umbrella && aside <= 23 && up > 38 && up <= 57)
    );
  });
  if (figure) return { person: figure.i };
  let found = null,
    gap = reach;
  for (const p of displayPos) {
    const distance = Math.hypot(p.x - x, p.y - 17 - y);
    if (distance <= gap) {
      gap = distance;
      found = { person: p.i };
    }
  }
  for (const [place, { x: middle, y: floor, size }] of Object.entries(BUILDINGS)) {
    const across = Math.abs(x - middle),
      up = floor + 21 * size - y,
      tall = 112 * size;
    // Walls, then a roof that narrows toward its ridge.
    const half = up > 62 * size ? (62 * (tall - up)) / 50 : 70 * size;
    if (up >= 0 && up <= tall && across <= half) return { place };
    if (touch && !found && across <= reach && Math.abs(up - tall / 2) <= reach) found = { place };
  }
  return found;
}
const same = (a, b) => a?.person === b?.person && a?.place === b?.place;
// Residents can walk under a resting mouse, so check again on each frame.
let pointer = null,
  touched = false,
  ring = null;
function trackPointer() {
  const found = pointer && hit(pointer);
  if (same(found, hover)) return;
  hover = found;
  canvas.style.cursor = found ? "pointer" : "default";
  if (tip?.pinned) return;
  if (found) showTip({ ...found });
  else if (tip && tip.cue === undefined) hideTip();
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
  const found = hit(e, touched);
  if (!found) {
    hideTip();
    return;
  }
  // A second tap on the same neighbor or building puts the tip away.
  const again = tip?.pinned && same(tip, found);
  if (found.place) {
    if (again) hideTip();
    else showTip({ ...found, pinned: true });
    return;
  }
  const close = touched && again;
  followOnMap(found.person);
  if (!close && (touched || isResidentMobile()))
    ring = { person: found.person, start: performance.now() };
  if (close) hideTip();
  else showTip({ ...found, pinned: touched });
});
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
  const target = () => devTarget ?? selected,
    // An empty box leaves that one as it is.
    number = (id) => ($(id).value === "" ? null : Number($(id).value));
  $("devActivity").onchange = () => refreshSpots(target());
  $("devHold").onclick = () =>
    action("hold", {
      person: target(),
      activity: $("devActivity").value,
      loc: $("devSpot").value,
    });
  // Both buttons can go out of use with this. Keep the keyboard's place on the line that
  // names who is held, where Enter does nothing.
  const release = (person) => {
    action("release", { person });
    $("devHeld").focus({ preventScroll: true });
  };
  $("devRelease").onclick = () => release(target());
  $("devReleaseAll").onclick = () => release(null);
  $("devFeelings").onclick = () =>
    action("feelings", {
      person: target(),
      mood: number("devMood"),
      energy: number("devEnergy"),
    });
  $("devBond").onclick = () =>
    action("bond", {
      first: target(),
      second: Number($("devOther").value),
      value: number("devCloseness"),
    });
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
