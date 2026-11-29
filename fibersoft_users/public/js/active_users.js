/* Fibersoft ERP – Active Users (navbar icon, live panel, heartbeat) */
(function () {
	"use strict";
	if (window.fsAccess) return;

	const API = "fibersoft_users.api.";
	const FS = (window.fsAccess = {
		cfg: null,
		tabId: Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4),
		lastInput: Date.now(),
		lastState: null,
		lastRoute: null,
		lastBeat: 0,
		timer: null,
		watcher: null,
		tracking: false,
		started: false,
		stopped: false,
		paused: false,
		count: 0,
		active: 0,
		seen: new Set(),
		panel: null,
		panelTimer: null,
		data: null,
		filter: "all",
		query: "",
		expanded: null,
		skew: 0,
	});

	const LABEL = { active: __("Active"), idle: __("Idle"), away: __("Away") };
	const e = (s) => frappe.utils.escape_html(s == null ? "" : String(s));

	/* -------------------------------------------------------------- transport */
	function post(method, args) {
		return fetch("/api/method/" + API + method, {
			method: "POST",
			credentials: "same-origin",
			headers: {
				"Content-Type": "application/json",
				Accept: "application/json",
				"X-Frappe-CSRF-Token": frappe.csrf_token || "",
			},
			body: JSON.stringify(args || {}),
		}).then((r) => {
			if (r.status === 401 || r.status === 403) {
				const err = new Error("forbidden");
				err.status = r.status;
				throw err;
			}
			return r.json().then((d) => (d ? d.message : null));
		});
	}

	/* -------------------------------------------------------------- state */
	function state() {
		if (document.hidden) return "away";
		if (Date.now() - FS.lastInput > FS.cfg.idle_after * 1000) return "idle";
		return "active";
	}

	function routeInfo() {
		let route = [];
		try {
			route = (frappe.get_route() || []).map((x) => (x == null ? "" : String(x)));
		} catch (err) {}
		let doctype = "", docname = "", dirty = 0, title = "";
		const view = route[0];
		if (view === "Form") {
			doctype = route[1];
			docname = route[2];
			try {
				if (window.cur_frm && cur_frm.doctype === doctype) {
					docname = cur_frm.docname;
					dirty = cur_frm.is_dirty() ? 1 : 0;
				}
			} catch (err) {}
		} else if (["List", "Report", "Tree", "Kanban", "Calendar", "Gantt", "Image", "Dashboard"].includes(view)) {
			doctype = route[1];
		}
		title = (document.title || "").replace(/\s*[|–-]\s*[^|–-]*$/, "").trim() || document.title;
		return { route: JSON.stringify(route.slice(0, 4)), title, doctype, docname, dirty };
	}

	/* -------------------------------------------------------------- heartbeat */
	function beat() {
		if (!FS.cfg || !FS.cfg.enabled || FS.stopped) return;
		const idleFor = Date.now() - FS.lastInput;
		if (FS.cfg.pause_after && idleFor > FS.cfg.pause_after * 1000) {
			// long inactivity: stop reporting so normal session expiry can work
			FS.paused = true;
			return;
		}
		FS.paused = false;
		FS.lastBeat = Date.now();
		FS.lastState = state();
		const info = routeInfo();
		FS.lastRoute = info.route + "|" + info.dirty;
		post("heartbeat", Object.assign({ tab_id: FS.tabId, state: FS.lastState, idle_for: Math.round(idleFor / 1000) }, info))
			.then(onBeat)
			.catch((err) => {
				if (err && (err.status === 401 || err.status === 403)) stopTracking(true);
			});
	}

	function onBeat(r) {
		if (!r) return;
		if (!r.enabled) {
			FS.cfg.enabled = 0;
			stopTracking();
			renderIcon();
			return;
		}
		FS.count = r.count || 0;
		FS.active = r.active || 0;
		if (FS.cfg.version && r.version && r.version !== FS.cfg.version) {
			refreshConfig();
		} else if (!!r.show_icon !== !!FS.cfg.show_icon) {
			FS.cfg.show_icon = r.show_icon;
			renderIcon();
		}
		updateBadge();
		(r.messages || []).forEach(showMessage);
	}

	function schedule() {
		clearTimeout(FS.timer);
		if (!FS.tracking) return;
		let ms = FS.cfg.heartbeat * 1000;
		if (FS.cfg.smart_throttle && (document.hidden || state() === "idle")) ms *= 2;
		FS.timer = setTimeout(() => {
			beat();
			schedule();
		}, ms);
	}

	function soon() {
		// immediate beat on meaningful change, but never more than one per 2 seconds
		if (Date.now() - FS.lastBeat < 2000) return;
		beat();
		schedule();
	}

	function onActivity() {
		const was = FS.lastState;
		const wasPaused = FS.paused;
		FS.lastInput = Date.now();
		if (wasPaused || (was && was !== "active" && !document.hidden)) soon();
	}

	function startTracking() {
		if (FS.tracking || !FS.cfg || !FS.cfg.enabled) return;
		FS.tracking = true;
		FS.stopped = false;
		if (!FS._bound) {
			FS._bound = true;
			let last = 0;
			const throttled = () => {
				const now = Date.now();
				if (now - last > 1000) {
					last = now;
					onActivity();
				}
			};
			["mousemove", "mousedown", "keydown", "wheel", "touchstart", "scroll"].forEach((ev) =>
				window.addEventListener(ev, throttled, { passive: true, capture: true })
			);
			document.addEventListener("visibilitychange", () => {
				if (!document.hidden) FS.lastInput = Date.now();
				soon();
			});
			window.addEventListener("pagehide", leave);
		}
		beat();
		schedule();
		clearInterval(FS.watcher);
		FS.watcher = setInterval(() => {
			if (!FS.tracking || FS.paused) return;
			const info = routeInfo();
			const key = info.route + "|" + info.dirty;
			if (key !== FS.lastRoute || state() !== FS.lastState) soon();
		}, 3000);
	}

	function stopTracking(sessionGone) {
		FS.tracking = false;
		clearTimeout(FS.timer);
		clearInterval(FS.watcher);
		if (sessionGone) FS.stopped = true;
	}

	function leave() {
		if (!FS.tracking || !navigator.sendBeacon) return;
		try {
			const fd = new FormData();
			fd.append("tab_id", FS.tabId);
			fd.append("csrf_token", frappe.csrf_token || "");
			navigator.sendBeacon("/api/method/" + API + "leave", fd);
		} catch (err) {}
	}

	function refreshConfig() {
		frappe
			.xcall(API + "get_client_config")
			.then((cfg) => {
				FS.cfg = cfg || { enabled: 0 };
				if (FS.cfg.enabled) startTracking();
				else stopTracking();
				renderIcon();
				if (FS.panel && FS.panel.classList.contains("open")) loadPanel();
			})
			.catch(() => {});
	}

	/* -------------------------------------------------------------- navbar icon */
	function findNav() {
		const navs = Array.from(document.querySelectorAll("header.navbar .navbar-nav, .navbar .navbar-nav"));
		const withNotif = navs.find((n) => n.querySelector(".dropdown-notifications, .notifications-icon"));
		return withNotif || navs[navs.length - 1] || null;
	}

	function renderIcon(attempt) {
		const cfg = FS.cfg;
		const existing = document.querySelector(".fs-au-nav");
		if (!cfg || !cfg.enabled || !cfg.show_icon) {
			if (existing) existing.remove();
			closePanel();
			return;
		}
		const nav = findNav();
		if (!nav) {
			if ((attempt || 0) < 20) setTimeout(() => renderIcon((attempt || 0) + 1), 500);
			return;
		}
		let li = existing;
		if (!li) {
			li = document.createElement("li");
			li.className = "nav-item fs-au-nav";
			li.innerHTML = `
				<button type="button" class="btn-reset nav-link fs-au-btn" aria-haspopup="true">
					<span class="fs-au-ico"><img alt=""></span>
					<span class="fs-au-badge hidden"></span>
					<span class="fs-au-live"></span>
				</button>`;
			li.querySelector("button").addEventListener("click", (ev) => {
				ev.preventDefault();
				ev.stopPropagation();
				togglePanel();
			});
			const notif = nav.querySelector(".dropdown-notifications");
			const notifLi = notif ? notif.closest("li") || notif : null;
			if (cfg.position === "First in Navbar" || !notifLi || notifLi.parentElement !== nav) {
				nav.insertBefore(li, nav.firstChild);
			} else if (cfg.position === "After Notifications") {
				notifLi.after(li);
			} else {
				nav.insertBefore(li, notifLi);
			}
		}
		const btn = li.querySelector(".fs-au-btn");
		btn.title = cfg.tooltip + (cfg.shortcut ? " (Ctrl+Shift+U)" : "");
		btn.setAttribute("aria-label", cfg.tooltip);
		li.querySelector("img").src = cfg.icon_url;
		li.classList.toggle("fs-au-pulse", !!cfg.pulse);
		updateBadge();
	}

	function updateBadge() {
		const badge = document.querySelector(".fs-au-nav .fs-au-badge");
		if (!badge || !FS.cfg) return;
		const n = FS.cfg.badge_counts === "Active Only" ? FS.active : FS.count;
		badge.textContent = n > 99 ? "99+" : String(n);
		badge.classList.toggle("hidden", !FS.cfg.show_badge || !n);
		const live = document.querySelector(".fs-au-nav .fs-au-live");
		if (live) live.classList.toggle("on", FS.active > 0);
	}

	/* -------------------------------------------------------------- panel */
	function ensurePanel() {
		if (FS.panel) return FS.panel;
		const p = document.createElement("div");
		p.className = "fs-au-panel";
		p.innerHTML = `
			<div class="fs-au-head">
				<div class="fs-au-title">
					<img class="fs-au-head-ico" alt="">
					<div><div class="fs-au-h">${__("Active Users")}</div><div class="fs-au-subtitle">${__("Loading…")}</div></div>
				</div>
				<div class="fs-au-head-actions">
					<button class="btn-reset fs-au-iconbtn" data-act="refresh" title="${__("Refresh")}">${svg("refresh")}</button>
					<button class="btn-reset fs-au-iconbtn" data-act="full" title="${__("Open full view")}">${svg("expand")}</button>
				</div>
			</div>
			<div class="fs-au-stats"></div>
			<div class="fs-au-search"><span>${svg("search")}</span><input type="text" placeholder="${__("Search name or page…")}"></div>
			<div class="fs-au-list"></div>
			<div class="fs-au-foot"><span class="fs-au-updated"></span><a class="fs-au-loglink" data-act="log">${__("Session log")}</a></div>`;
		document.body.appendChild(p);
		p.addEventListener("click", (ev) => ev.stopPropagation());
		p.querySelector('[data-act="refresh"]').addEventListener("click", () => loadPanel(true));
		p.querySelector('[data-act="full"]').addEventListener("click", () => {
			closePanel();
			frappe.set_route("active-users");
		});
		p.querySelector('[data-act="log"]').addEventListener("click", () => {
			closePanel();
			frappe.set_route("List", "Active User Log");
		});
		p.querySelector(".fs-au-search input").addEventListener("input", (ev) => {
			FS.query = ev.target.value.toLowerCase();
			renderList();
		});
		document.addEventListener("click", () => closePanel());
		document.addEventListener("keydown", (ev) => {
			if (ev.key === "Escape") closePanel();
		});
		window.addEventListener("resize", () => FS.panel && FS.panel.classList.contains("open") && positionPanel());
		FS.panel = p;
		return p;
	}

	function positionPanel() {
		const btn = document.querySelector(".fs-au-nav .fs-au-btn");
		const p = FS.panel;
		if (!btn || !p) return;
		const r = btn.getBoundingClientRect();
		const w = Math.min(400, window.innerWidth - 16);
		p.style.width = w + "px";
		p.style.top = r.bottom + 8 + "px";
		p.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, r.right - w + 24)) + "px";
	}

	function togglePanel() {
		const p = ensurePanel();
		if (p.classList.contains("open")) closePanel();
		else openPanel();
	}

	function openPanel() {
		if (!FS.cfg || !FS.cfg.show_icon) return;
		const p = ensurePanel();
		p.querySelector(".fs-au-head-ico").src = FS.cfg.icon_url;
		p.querySelector(".fs-au-loglink").style.display = FS.cfg.is_manager && FS.cfg.keep_session_log ? "" : "none";
		positionPanel();
		p.classList.add("open");
		loadPanel();
		clearInterval(FS.panelTimer);
		FS.panelTimer = setInterval(() => loadPanel(), FS.cfg.panel_refresh * 1000);
		setTimeout(() => p.querySelector(".fs-au-search input").focus({ preventScroll: true }), 50);
	}

	function closePanel() {
		if (!FS.panel) return;
		FS.panel.classList.remove("open");
		clearInterval(FS.panelTimer);
	}

	function loadPanel(spin) {
		const p = ensurePanel();
		if (spin) p.querySelector('[data-act="refresh"]').classList.add("spin");
		post("get_active_users")
			.then((d) => {
				if (!d) return;
				FS.data = d;
				FS.skew = d.server_time - Date.now() / 1000;
				FS.count = d.summary.online;
				FS.active = d.summary.active;
				updateBadge();
				renderStats();
				renderList();
				p.querySelector(".fs-au-updated").textContent = __("Updated {0}", [new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })]);
			})
			.catch(() => {
				p.querySelector(".fs-au-list").innerHTML = `<div class="fs-au-empty">${__("Could not load active users.")}</div>`;
			})
			.finally(() => setTimeout(() => p.querySelector('[data-act="refresh"]').classList.remove("spin"), 400));
	}

	function renderStats() {
		const s = FS.data.summary;
		const p = FS.panel;
		const tile = (key, label, n) =>
			`<button class="btn-reset fs-au-stat s-${key} ${FS.filter === key ? "on" : ""}" data-filter="${key}"><b>${n}</b><span>${label}</span></button>`;
		p.querySelector(".fs-au-stats").innerHTML =
			tile("all", __("Online"), s.online) +
			tile("active", LABEL.active, s.active) +
			tile("idle", LABEL.idle, s.idle) +
			tile("away", LABEL.away, s.away);
		p.querySelectorAll(".fs-au-stat").forEach((b) =>
			b.addEventListener("click", () => {
				FS.filter = FS.filter === b.dataset.filter ? "all" : b.dataset.filter;
				renderStats();
				renderList();
			})
		);
		const peak = FS.data.peak_today ? " · " + __("peak {0}", [FS.data.peak_today]) : "";
		p.querySelector(".fs-au-subtitle").textContent = __("{0} online · {1} active", [s.online, s.active]) + peak;
	}

	function rowsFiltered() {
		const q = FS.query;
		return (FS.data ? FS.data.users : []).filter((u) => {
			if (FS.filter !== "all" && u.state !== FS.filter) return false;
			if (!q) return true;
			return (u.full_name || "").toLowerCase().includes(q) || (u.user || "").toLowerCase().includes(q) || (u.page || "").toLowerCase().includes(q);
		});
	}

	function renderList() {
		const list = FS.panel.querySelector(".fs-au-list");
		const rows = rowsFiltered();
		if (!rows.length) {
			list.innerHTML = `<div class="fs-au-empty">${svg("users")}<div>${FS.query || FS.filter !== "all" ? __("No users match.") : __("Nobody else is online right now.")}</div></div>`;
			return;
		}
		list.innerHTML = rows.map(rowHtml).join("");
		list.querySelectorAll(".fs-au-row").forEach((row) => {
			row.addEventListener("click", (ev) => {
				if (ev.target.closest("[data-a]")) return;
				FS.expanded = FS.expanded === row.dataset.user ? null : row.dataset.user;
				renderList();
			});
		});
		list.querySelectorAll("[data-a]").forEach((b) => b.addEventListener("click", (ev) => action(ev, b)));
	}

	function rowHtml(u) {
		const now = Date.now() / 1000 + FS.skew;
		const st = u.editing ? "editing" : u.state;
		const stLabel = u.editing ? __("Editing") : LABEL[u.state];
		const meta = [];
		if (u.online_since) meta.push(__("Online {0}", [dur(now - u.online_since)]));
		if (u.state !== "active" && u.last_input) meta.push(__("inactive {0}", [dur(now - u.last_input)]));
		if (u.tabs > 1) meta.push(__("{0} tabs", [u.tabs]));
		let devices = "";
		if (u.sessions && u.sessions.length) {
			devices = u.sessions
				.map((s) => `<span class="fs-au-dev" title="${e(s.ip || "")}">${svg(s.device === "Mobile" ? "phone" : s.device === "Tablet" ? "tablet" : "desktop")}${e(s.browser)} · ${e(s.os)}${s.ip ? ` · ${e(s.ip)}` : ""}</span>`)
				.join("");
		}
		const open = FS.expanded === u.user;
		const canGo = u.route && u.route.length && !u.is_self;
		const actions = open
			? `<div class="fs-au-actions">
				${canGo ? `<button class="btn btn-xs btn-default" data-a="go" data-user="${e(u.user)}">${svg("arrow")} ${__("Open their page")}</button>` : ""}
				<button class="btn btn-xs btn-default" data-a="profile" data-user="${e(u.user)}">${svg("user")} ${__("Profile")}</button>
				${FS.cfg.allow_messaging && !u.is_self ? `<button class="btn btn-xs btn-default" data-a="msg" data-user="${e(u.user)}">${svg("chat")} ${__("Message")}</button>` : ""}
				${FS.cfg.allow_force_logout && !u.is_self ? `<button class="btn btn-xs btn-danger" data-a="logout" data-user="${e(u.user)}">${svg("logout")} ${__("Force logout")}</button>` : ""}
			</div>`
			: "";
		return `
			<div class="fs-au-row ${open ? "open" : ""}" data-user="${e(u.user)}">
				<div class="fs-au-av">${frappe.avatar(u.user, "avatar-medium", u.full_name, u.image || null)}<i class="fs-au-dot s-${u.state}"></i></div>
				<div class="fs-au-info">
					<div class="fs-au-name">${e(u.full_name || u.user)}${u.is_self ? ` <span class="fs-au-you">${__("You")}</span>` : ""}</div>
					${u.page ? `<div class="fs-au-page">${svg(u.editing ? "pencil" : "doc")}<span>${e(u.page)}</span></div>` : ""}
					${meta.length ? `<div class="fs-au-meta">${meta.join(" · ")}</div>` : ""}
					${devices ? `<div class="fs-au-devs">${devices}</div>` : ""}
				</div>
				<span class="fs-au-state s-${st}">${stLabel}</span>
			</div>${actions}`;
	}

	function findUser(user) {
		return (FS.data ? FS.data.users : []).find((u) => u.user === user);
	}

	function action(ev, b) {
		ev.stopPropagation();
		const user = b.dataset.user;
		const u = findUser(user) || { user, full_name: user };
		const a = b.dataset.a;
		if (a === "go") {
			closePanel();
			frappe.set_route(u.route);
		} else if (a === "profile") {
			closePanel();
			frappe.set_route("Form", "User", user);
		} else if (a === "msg") {
			sendMessageDialog(u);
		} else if (a === "logout") {
			frappe.confirm(
				__("Force logout <b>{0}</b> from all devices? Any unsaved work in their open forms will be lost.", [e(u.full_name)]),
				() =>
					frappe.xcall(API + "force_logout", { user }).then(() => {
						frappe.show_alert({ message: __("{0} has been logged out", [u.full_name]), indicator: "orange" });
						loadPanel(true);
					})
			);
		}
	}

	function sendMessageDialog(u) {
		const d = new frappe.ui.Dialog({
			title: __("Message {0}", [u.full_name]),
			fields: [
				{ fieldname: "message", fieldtype: "Small Text", label: __("Message"), reqd: 1 },
				{ fieldtype: "HTML", options: `<div class="text-muted small">${__("Pops up on their screen immediately (or on their next heartbeat).")}</div>` },
			],
			primary_action_label: __("Send"),
			primary_action(v) {
				frappe.xcall(API + "send_message", { user: u.user, message: v.message }).then(() => {
					d.hide();
					frappe.show_alert({ message: __("Message sent"), indicator: "green" });
				});
			},
		});
		d.show();
	}

	function showMessage(m) {
		if (!m || !m.id || FS.seen.has(m.id)) return;
		FS.seen.add(m.id);
		frappe.msgprint({
			title: __("Message from {0}", [e(m.from_name || m.from)]),
			message: e(m.message).replace(/\n/g, "<br>"),
			indicator: "blue",
		});
	}

	/* -------------------------------------------------------------- utils */
	function dur(sec) {
		sec = Math.max(0, Math.round(sec));
		if (sec < 60) return __("<1m");
		const m = Math.floor(sec / 60);
		if (m < 60) return m + "m";
		const h = Math.floor(m / 60);
		if (h < 24) return h + "h " + (m % 60) + "m";
		return Math.floor(h / 24) + "d " + (h % 24) + "h";
	}

	function svg(name) {
		const p = {
			refresh: '<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>',
			expand: '<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>',
			search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
			users: '<circle cx="9" cy="8" r="4"/><path d="M2 21a7 7 0 0 1 14 0"/><path d="M16 4a4 4 0 0 1 0 8M22 21a7 7 0 0 0-4-6.3"/>',
			doc: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/>',
			pencil: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
			desktop: '<rect x="2" y="4" width="20" height="13" rx="2"/><path d="M8 21h8M12 17v4"/>',
			phone: '<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/>',
			tablet: '<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M11 18h2"/>',
			arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
			user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
			chat: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
			logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
		}[name] || "";
		return `<svg class="fs-au-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
	}

	/* -------------------------------------------------------------- realtime */
	function bindRealtime() {
		if (!frappe.realtime || !frappe.realtime.on) return;
		frappe.realtime.on("fs_access_message", showMessage);
		frappe.realtime.on("fs_access_config_changed", () => setTimeout(refreshConfig, 500 + Math.random() * 2000));
		frappe.realtime.on("fs_access_force_logout", (d) => {
			stopTracking(true);
			frappe.msgprint({
				title: __("Signed out"),
				message: __("You have been logged out by {0}.", [e((d && d.by) || __("an administrator"))]),
				indicator: "orange",
			});
			setTimeout(() => (window.location.href = "/login"), 3000);
		});
		frappe.realtime.on("fs_access_presence_event", (d) => {
			if (!FS.cfg || !FS.cfg.notify_login_logout || !d) return;
			frappe.show_alert({
				message: d.event === "login" ? __("{0} logged in", [e(d.full_name)]) : __("{0} logged out", [e(d.full_name)]),
				indicator: d.event === "login" ? "green" : "gray",
			}, 5);
			if (FS.panel && FS.panel.classList.contains("open")) loadPanel();
		});
	}

	function bindShortcut() {
		document.addEventListener("keydown", (ev) => {
			if (!FS.cfg || !FS.cfg.shortcut || !FS.cfg.show_icon) return;
			if ((ev.ctrlKey || ev.metaKey) && ev.shiftKey && (ev.key === "U" || ev.key === "u")) {
				ev.preventDefault();
				togglePanel();
			}
		});
	}

	/* -------------------------------------------------------------- boot */
	function init() {
		if (FS.started) return;
		if (!window.frappe || !frappe.boot || !frappe.session || frappe.session.user === "Guest") return;
		FS.started = true;
		FS.cfg = frappe.boot.fs_access || { enabled: 0 };
		bindRealtime();
		bindShortcut();
		if (FS.cfg.enabled) startTracking();
		renderIcon();
	}

	FS.open = openPanel;
	FS.refreshConfig = refreshConfig;
	FS.dur = dur;
	FS.svg = svg;

	$(document).on("app_ready", init);
	$(document).on("toolbar_setup", () => FS.started && renderIcon());
	$(function () {
		setTimeout(init, 1200);
	});
})();
