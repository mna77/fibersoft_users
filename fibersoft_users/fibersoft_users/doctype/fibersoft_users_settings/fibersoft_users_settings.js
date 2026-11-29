// Copyright (c) 2026, Fibersoft and contributors

var FSA = "fibersoft_users.";

frappe.ui.form.on("Fibersoft Users Settings", {
	onload(frm) {
		fsa_inject_style();
	},

	refresh(frm) {
		frm.disable_save_on_ctrl_s = false;
		frm.add_custom_button(__("Live Active Users"), () => frappe.set_route("active-users"), __("Open"));
		frm.add_custom_button(__("Session Log"), () => frappe.set_route("List", "Active User Log"), __("Open"));
		frm.add_custom_button(__("Login Themes"), () => frappe.set_route("List", "Fibersoft Login Theme"), __("Open"));
		frm.add_custom_button(__("Control Center"), () => frappe.set_route("fibersoft-users-center"), __("Open"));
		frm.add_custom_button(__("Calculator"), () => frappe.set_route("Form", "Calculator Settings"), __("Open"));
		frm.add_custom_button(__("List View Effects"), () => frappe.set_route("Form", "List View Effects Settings"), __("Open"));
		frm.add_custom_button(__("Preview Login Page"), () => window.open("/fs-login-preview", "_blank"), __("Open"));
		frm.add_custom_button(__("Clear Live Presence"), () => {
			frappe.confirm(__("Clear the live list now? Online users re-appear within one heartbeat."), () =>
				frappe.xcall(FSA + "api.clear_presence").then(() => {
					frappe.show_alert({ message: __("Live presence cleared"), indicator: "green" });
					fsa_live_status(frm);
				})
			);
		}, __("Tools"));

		frm.add_custom_button(__("Health Check"), () => fsa_health_check(), __("Tools"));

		fsa_live_status(frm);
		fsa_gallery(frm);
		fsa_handle_apply_param(frm);

		if (frm._fsa_timer) clearInterval(frm._fsa_timer);
		frm._fsa_timer = setInterval(() => {
			const r = frappe.get_route() || [];
			if (r[0] === "Form" && r[1] === "Fibersoft Users Settings" && !document.hidden) fsa_live_status(frm);
			else clearInterval(frm._fsa_timer);
		}, 20000);
	},

	navbar_icon_mode(frm) {
		if (frm.doc.navbar_icon_mode === "Hide Until" && !frm.doc.hide_until) {
			frm.set_value("hide_until", frappe.datetime.add_days(frappe.datetime.now_datetime(), 1));
		}
	},

	heartbeat_interval(frm) {
		const min = Math.round((frm.doc.heartbeat_interval || 30) * 2.5) + 15;
		if ((frm.doc.offline_after_seconds || 0) < min) frm.set_value("offline_after_seconds", min);
	},

	enable_login_theme(frm) {
		fsa_gallery(frm);
	},
	active_theme(frm) {
		fsa_gallery(frm);
	},
	theme_mode(frm) {
		fsa_gallery(frm);
	},
});

/* --------------------------------------------------------------- health check */
function fsa_health_check() {
	frappe.xcall(FSA + "diagnostics.health_check").then((checks) => {
		const e = frappe.utils.escape_html;
		const failed = checks.filter((c) => !c.ok).length;
		const rows = checks
			.map(
				(c) => `<tr>
					<td style="width:28px">${c.ok ? "✅" : "❌"}</td>
					<td><b>${e(c.check)}</b>${c.detail ? `<div class="text-muted small">${e(c.detail)}</div>` : ""}
						${c.fix ? `<div class="small" style="margin-top:3px">${__("Fix")}: <code>${e(c.fix)}</code></div>` : ""}</td>
				</tr>`
			)
			.join("");
		frappe.msgprint({
			title: failed ? __("{0} problem(s) found", [failed]) : __("Everything is working"),
			indicator: failed ? "red" : "green",
			wide: true,
			message: `<table class="table table-sm" style="margin:0">${rows}</table>`,
		});
	});
}

/* --------------------------------------------------------------- live status */
function fsa_live_status(frm) {
	const field = frm.get_field("live_status_html");
	if (!field) return;
	frappe.xcall(FSA + "api.get_live_stats").then((r) => {
		const s = r.summary || {};
		const tile = (label, value, cls) =>
			`<div class="fsa-tile ${cls}"><div class="fsa-tile-v">${value ?? "–"}</div><div class="fsa-tile-l">${label}</div></div>`;
		const avatars = (r.users || [])
			.map(
				(u) =>
					`<span class="fsa-av" title="${frappe.utils.escape_html(u.full_name)} – ${u.state}">${frappe.avatar(
						u.user, "avatar-small", u.full_name, u.image
					)}<i class="fsa-dot ${u.state}"></i></span>`
			)
			.join("");
		field.$wrapper.html(`
			<div class="fsa-live">
				<div class="fsa-live-head"><span class="fsa-pulse"></span>${__("Live right now")}
					<a class="fsa-link" href="/app/active-users">${__("Open full view")} →</a></div>
				<div class="fsa-tiles">
					${tile(__("Online"), s.online, "t-blue")}
					${tile(__("Active"), s.active, "t-green")}
					${tile(__("Idle"), s.idle, "t-amber")}
					${tile(__("Away"), s.away, "t-gray")}
					${tile(__("Peak Today"), r.peak_today, "t-violet")}
					${tile(__("Logins Today"), r.logins_today ?? "–", "t-cyan")}
				</div>
				<div class="fsa-avs">${avatars || `<span class="text-muted small">${__("Nobody online yet")}</span>`}</div>
			</div>`);
	});
}

/* --------------------------------------------------------------- gallery */
function fsa_gallery(frm) {
	const field = frm.get_field("theme_gallery");
	if (!field) return;
	frappe.xcall(FSA + "login_theme.get_theme_gallery").then((r) => {
		const cards = (r.themes || []).map((t) => fsa_card(t, r)).join("");
		const status = r.enabled
			? `<span class="indicator-pill green">${__("Theme ON")}</span> ${__("Mode")}: <b>${frappe.utils.escape_html(r.mode)}</b>` +
			  (r.showing_now ? ` · ${__("Showing now")}: <b>${frappe.utils.escape_html(r.showing_now)}</b>` : "")
			: `<span class="indicator-pill gray">${__("Theme OFF")}</span> ${__("The standard login page is shown. Click Apply on any theme to switch it on.")}`;
		field.$wrapper.html(`
			<div class="fsa-gal-head">
				<div>${status}</div>
				<div class="fsa-gal-actions">
					<button class="btn btn-xs btn-default" data-fsa="new">${__("+ New Custom Theme")}</button>
					${r.enabled ? `<button class="btn btn-xs btn-default" data-fsa="off">${__("Turn Theme Off")}</button>` : ""}
				</div>
			</div>
			<div class="fsa-gallery">${cards}</div>`);

		field.$wrapper.find("[data-fsa-apply]").on("click", function () {
			const name = $(this).attr("data-fsa-apply");
			fsa_apply(frm, name);
		});
		field.$wrapper.find("[data-fsa-preview]").on("click", function () {
			window.open("/fs-login-preview?fs_theme=" + encodeURIComponent($(this).attr("data-fsa-preview")), "_blank");
		});
		field.$wrapper.find("[data-fsa-edit]").on("click", function () {
			frappe.set_route("Form", "Fibersoft Login Theme", $(this).attr("data-fsa-edit"));
		});
		field.$wrapper.find('[data-fsa="new"]').on("click", () => frappe.new_doc("Fibersoft Login Theme"));
		field.$wrapper.find('[data-fsa="off"]').on("click", () =>
			frappe.xcall(FSA + "login_theme.disable_theme").then(() => {
				frappe.show_alert({ message: __("Login theme turned off"), indicator: "orange" });
				frm.reload_doc();
			})
		);
	});
}

function fsa_card(t, r) {
	const e = frappe.utils.escape_html;
	const active = t.name === r.active_theme;
	const now = r.enabled && t.name === r.showing_now;
	const split = (t.layout || "").startsWith("split");
	const right = t.layout === "split-right";
	const bg = t.background_image
		? `linear-gradient(rgba(0,0,0,.25),rgba(0,0,0,.5)), url('${encodeURI(t.background_image)}') center/cover`
		: t.preview;
	const cardBg = t.dark ? "rgba(15,23,42,.78)" : "#fff";
	const line = t.dark ? "rgba(255,255,255,.18)" : "#e5e7eb";
	const mini = `
		<div class="fsa-mini" style="background:${bg}">
			${split ? `<div class="fsa-mini-brand" style="${right ? "right:0" : "left:0"};background:linear-gradient(150deg,${t.primary_color},${t.accent_color})"><i></i><i></i><i></i></div>` : ""}
			<div class="fsa-mini-card" style="background:${cardBg};${split ? (right ? "left:13%" : "right:13%") : "left:50%;transform:translateX(-50%)"}">
				<b style="background:${t.primary_color}"></b>
				<span style="background:${line}"></span><span style="background:${line}"></span>
				<em style="background:linear-gradient(90deg,${t.primary_color},${t.accent_color})"></em>
			</div>
		</div>`;
	return `
		<div class="fsa-card ${active ? "is-active" : ""} ${t.enabled ? "" : "is-disabled"}">
			${mini}
			<div class="fsa-card-body">
				<div class="fsa-card-title">${e(t.name)}
					${now ? `<span class="fsa-badge live">${__("Live")}</span>` : active ? `<span class="fsa-badge">${__("Active")}</span>` : ""}
					${t.is_builtin ? "" : `<span class="fsa-badge custom">${__("Custom")}</span>`}
				</div>
				<div class="fsa-card-desc">${e(t.description || "")}</div>
				<div class="fsa-card-meta">
					<span class="fsa-sw" style="background:${t.primary_color}"></span>
					<span class="fsa-sw" style="background:${t.accent_color}"></span>
					<span class="fsa-sw" style="background:${t.background_color}"></span>
					<span class="text-muted">${e(t.layout)}${t.include_in_rotation ? " · ↻" : ""}</span>
				</div>
				<div class="fsa-card-btns">
					<button class="btn btn-xs btn-primary" data-fsa-apply="${e(t.name)}">${active && r.enabled ? __("Re-apply") : __("Apply Now")}</button>
					<button class="btn btn-xs btn-default" data-fsa-preview="${e(t.name)}">${__("Preview")}</button>
					<button class="btn btn-xs btn-default" data-fsa-edit="${e(t.name)}">${__("Customize")}</button>
				</div>
			</div>
		</div>`;
}

function fsa_apply(frm, name) {
	const go = () =>
		frappe.xcall(FSA + "login_theme.apply_theme", { theme: name }).then(() => {
			frappe.show_alert({ message: __("{0} is now live on the login page", [name]), indicator: "green" }, 6);
			frm.reload_doc();
		});
	if (frm.is_dirty()) {
		frappe.confirm(__("You have unsaved changes. Save them first?"), () => frm.save().then(go), go);
	} else {
		go();
	}
}

function fsa_handle_apply_param(frm) {
	const params = new URLSearchParams(window.location.search);
	const opts = frappe.route_options || {};
	const name = params.get("fs_apply") || opts.fs_apply;
	if (opts.fs_apply) delete frappe.route_options.fs_apply;
	if (!name || frm._fsa_applied === name) return;
	frm._fsa_applied = name;
	window.history.replaceState({}, "", window.location.pathname);
	fsa_apply(frm, name);
}

/* --------------------------------------------------------------- styles */
function fsa_inject_style() {
	if (document.getElementById("fsa-settings-style")) return;
	const css = `
	.fsa-live{border:1px solid var(--border-color);border-radius:12px;padding:12px 14px;background:var(--fg-color)}
	.fsa-live-head{display:flex;align-items:center;gap:8px;font-weight:600;font-size:13px;margin-bottom:10px}
	.fsa-live-head .fsa-link{margin-left:auto;font-weight:500;font-size:12px}
	.fsa-pulse{width:9px;height:9px;border-radius:50%;background:#22c55e;box-shadow:0 0 0 0 rgba(34,197,94,.6);animation:fsaPulse 1.8s infinite}
	@keyframes fsaPulse{70%{box-shadow:0 0 0 8px rgba(34,197,94,0)}100%{box-shadow:0 0 0 0 rgba(34,197,94,0)}}
	.fsa-tiles{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
	.fsa-tile{border-radius:10px;padding:8px 10px;background:var(--subtle-fg)}
	.fsa-tile-v{font-size:20px;font-weight:700;line-height:1.1}
	.fsa-tile-l{font-size:11px;color:var(--text-muted);text-transform:uppercase;letter-spacing:.04em}
	.t-blue .fsa-tile-v{color:#2563eb}.t-green .fsa-tile-v{color:#16a34a}.t-amber .fsa-tile-v{color:#d97706}
	.t-gray .fsa-tile-v{color:#64748b}.t-violet .fsa-tile-v{color:#7c3aed}.t-cyan .fsa-tile-v{color:#0891b2}
	.fsa-avs{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}
	.fsa-av{position:relative;display:inline-block}
	.fsa-dot{position:absolute;right:-1px;bottom:-1px;width:9px;height:9px;border-radius:50%;border:2px solid var(--fg-color)}
	.fsa-dot.active{background:#22c55e}.fsa-dot.idle{background:#f59e0b}.fsa-dot.away{background:#94a3b8}
	.fsa-gal-head{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px;font-size:13px}
	.fsa-gal-actions{display:flex;gap:6px}
	.fsa-gallery{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:14px}
	.fsa-card{border:1px solid var(--border-color);border-radius:14px;overflow:hidden;background:var(--fg-color);transition:box-shadow .15s,transform .15s}
	.fsa-card:hover{box-shadow:0 10px 30px -14px rgba(15,23,42,.35);transform:translateY(-2px)}
	.fsa-card.is-active{border-color:var(--primary);box-shadow:0 0 0 2px var(--primary)}
	.fsa-card.is-disabled{opacity:.55}
	.fsa-mini{position:relative;height:120px;overflow:hidden}
	.fsa-mini-brand{position:absolute;top:0;bottom:0;width:46%;padding:14px;display:flex;flex-direction:column;gap:6px;justify-content:center}
	.fsa-mini-brand i{display:block;height:5px;border-radius:3px;background:rgba(255,255,255,.55);width:70%}
	.fsa-mini-brand i:first-child{height:8px;width:85%;background:rgba(255,255,255,.85)}
	.fsa-mini-card{position:absolute;top:22px;width:34%;min-width:72px;border-radius:8px;padding:9px;display:flex;flex-direction:column;gap:5px;box-shadow:0 8px 18px -8px rgba(0,0,0,.45)}
	.fsa-mini-card b{display:block;width:16px;height:16px;border-radius:5px;margin:0 auto 2px}
	.fsa-mini-card span{display:block;height:7px;border-radius:3px}
	.fsa-mini-card em{display:block;height:9px;border-radius:3px;margin-top:2px}
	.fsa-card-body{padding:10px 12px 12px}
	.fsa-card-title{font-weight:600;font-size:13.5px;display:flex;align-items:center;gap:6px;flex-wrap:wrap}
	.fsa-badge{font-size:10px;font-weight:700;padding:1px 7px;border-radius:999px;background:var(--blue-100,#dbeafe);color:var(--blue-700,#1d4ed8);text-transform:uppercase;letter-spacing:.03em}
	.fsa-badge.live{background:#dcfce7;color:#15803d}.fsa-badge.custom{background:#f3e8ff;color:#7e22ce}
	.fsa-card-desc{font-size:12px;color:var(--text-muted);margin:4px 0 8px;min-height:32px;line-height:1.35}
	.fsa-card-meta{display:flex;align-items:center;gap:5px;font-size:11px;margin-bottom:10px}
	.fsa-sw{width:14px;height:14px;border-radius:4px;border:1px solid rgba(0,0,0,.08)}
	.fsa-card-btns{display:flex;gap:6px;flex-wrap:wrap}`;
	const style = document.createElement("style");
	style.id = "fsa-settings-style";
	style.textContent = css;
	document.head.appendChild(style);
}
