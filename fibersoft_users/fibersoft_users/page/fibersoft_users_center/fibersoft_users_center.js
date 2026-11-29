frappe.pages["fibersoft-users-center"].on_page_load = function (wrapper) {
	const page = frappe.ui.make_app_page({ parent: wrapper, title: __("Control Center"), single_column: true });
	page.set_primary_action(__("Refresh"), () => lau_cc_load(wrapper), "refresh");
	page.add_menu_item(__("Health Check details"), () => lau_cc_health(wrapper));
	page.add_menu_item(__("Session Log"), () => frappe.set_route("List", "Active User Log"));
	page.add_menu_item(__("Login Themes"), () => frappe.set_route("List", "Fibersoft Login Theme"));
	wrapper.lau_cc = $(`<div class="lau-cc"></div>`).appendTo(page.main);
	lau_cc_style();
};

frappe.pages["fibersoft-users-center"].on_page_show = function (wrapper) {
	lau_cc_load(wrapper);
};

var LAU_CC_ICONS = {
	users: '<circle cx="9" cy="8" r="4"/><path d="M2 21a7 7 0 0 1 14 0"/><path d="M16 4a4 4 0 0 1 0 8M22 21a7 7 0 0 0-4-6.3"/>',
	lock: '<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
	star: '<path d="M12 2l1.8 5.2L19 9l-5.2 1.8L12 16l-1.8-5.2L5 9l5.2-1.8zM19 14l.9 2.6 2.6.9-2.6.9L19 21l-.9-2.6-2.6-.9 2.6-.9z"/>',
	calculator: '<rect x="4" y="2" width="16" height="20" rx="3"/><path d="M8 6h8M8 11h.01M12 11h.01M16 11h.01M8 15h.01M12 15h.01M16 15h.01M8 19h.01M12 19h4"/>',
};
var LAU_CC_COLORS = { active_users: "#2563eb", login_theme: "#7c3aed", list_effects: "#d97706", calculator: "#db2777" };

function lau_cc_load(wrapper) {
	frappe.xcall("fibersoft_users.control_center.get_status").then((r) => {
		wrapper.lau_cc_data = r;
		lau_cc_render(wrapper, r);
	});
}

function lau_cc_render(wrapper, r) {
	const e = frappe.utils.escape_html;
	const on = r.modules.filter((m) => m.enabled).length;
	const failed = r.health.failed.length;
	const head = `
		<div class="lau-cc-summary">
			<div class="lau-cc-sum-card">
				<div class="v">${on}/${r.modules.length}</div><div class="l">${__("Modules switched on")}</div>
			</div>
			<button class="btn-reset lau-cc-sum-card ${failed ? "bad" : "good"}" data-health>
				<div class="v">${failed ? failed + " " + __("issue(s)") : __("Healthy")}</div>
				<div class="l">${__("Health check")} · ${r.health.total - failed}/${r.health.total} ${__("passed")}</div>
			</button>
			<div class="lau-cc-sum-card">
				<div class="v">v${e(r.version)}</div><div class="l">${__("App version")}</div>
			</div>
		</div>`;
	const cards = r.modules
		.map((m) => {
			const facts = m.facts.map(([k, v]) => `<div class="lau-cc-fact"><span>${e(k)}</span><b>${e(v)}</b></div>`).join("");
			const extra = m.extra_route
				? `<button class="btn btn-xs btn-default" data-route='${JSON.stringify(m.extra_route)}'>${e(m.extra_label)}</button>`
				: m.extra_url
				? `<a class="btn btn-xs btn-default" href="${e(m.extra_url)}" target="_blank">${e(m.extra_label)}</a>`
				: "";
			return `
			<div class="lau-cc-card ${m.enabled ? "is-on" : ""}" style="--k:${LAU_CC_COLORS[m.key] || "#2563eb"}">
				<div class="lau-cc-top">
					<span class="lau-cc-ico"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${LAU_CC_ICONS[m.icon] || ""}</svg></span>
					<div class="lau-cc-title"><b>${e(m.title)}</b><span class="indicator-pill ${m.enabled ? "green" : "gray"}">${m.enabled ? __("On") : __("Off")}</span></div>
					<label class="lau-cc-switch" title="${m.enabled ? __("Switch off") : __("Switch on")}">
						<input type="checkbox" data-module="${m.key}" ${m.enabled ? "checked" : ""}><span></span>
					</label>
				</div>
				<p class="lau-cc-desc">${e(m.desc)}</p>
				<div class="lau-cc-facts">${facts}</div>
				<div class="lau-cc-actions">
					<button class="btn btn-xs btn-primary" data-route='${JSON.stringify(m.route)}'>${__("Open Settings")}</button>
					${extra}
				</div>
			</div>`;
		})
		.join("");
	const $w = wrapper.lau_cc.html(head + `<div class="lau-cc-grid">${cards}</div>`);
	$w.find("[data-route]").on("click", function () {
		frappe.set_route(...JSON.parse($(this).attr("data-route")));
	});
	$w.find("[data-health]").on("click", () => lau_cc_health(wrapper));
	$w.find("input[data-module]").on("change", function () {
		const $c = $(this);
		const module = $c.attr("data-module");
		const enabled = $c.is(":checked") ? 1 : 0;
		$c.prop("disabled", true);
		frappe
			.xcall("fibersoft_users.control_center.set_enabled", { module, enabled })
			.then(() => {
				frappe.show_alert({ message: enabled ? __("Switched on") : __("Switched off"), indicator: enabled ? "green" : "orange" });
				lau_cc_load(wrapper);
			})
			.catch(() => {
				$c.prop("checked", !enabled).prop("disabled", false);
			});
	});
}

function lau_cc_health(wrapper) {
	frappe.xcall("fibersoft_users.diagnostics.health_check").then((checks) => {
		const e = frappe.utils.escape_html;
		const failed = checks.filter((c) => !c.ok).length;
		const rows = checks
			.map((c) => `<tr><td style="width:28px">${c.ok ? "✅" : "❌"}</td><td><b>${e(c.check)}</b>
				${c.detail ? `<div class="text-muted small">${e(c.detail)}</div>` : ""}
				${c.fix ? `<div class="small">${__("Fix")}: <code>${e(c.fix)}</code></div>` : ""}</td></tr>`)
			.join("");
		frappe.msgprint({
			title: failed ? __("{0} problem(s) found", [failed]) : __("Everything is working"),
			indicator: failed ? "red" : "green",
			wide: true,
			message: `<table class="table table-sm" style="margin:0">${rows}</table>`,
		});
	});
}

function lau_cc_style() {
	if (document.getElementById("lau-cc-style")) return;
	const s = document.createElement("style");
	s.id = "lau-cc-style";
	s.textContent = `
	.lau-cc{padding:4px 0 30px}
	.lau-cc-summary{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:12px;margin-bottom:16px}
	.lau-cc-sum-card{background:var(--fg-color);border:1px solid var(--border-color);border-radius:14px;padding:14px 16px;text-align:left}
	.lau-cc-sum-card .v{font-size:22px;font-weight:700;line-height:1.15}
	.lau-cc-sum-card .l{font-size:12px;color:var(--text-muted);margin-top:3px}
	.lau-cc-sum-card.good .v{color:#16a34a}.lau-cc-sum-card.bad .v{color:#dc2626}
	button.lau-cc-sum-card:hover{box-shadow:0 8px 20px -12px rgba(15,23,42,.35)}
	.lau-cc-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:16px}
	.lau-cc-card{position:relative;background:var(--fg-color);border:1px solid var(--border-color);border-radius:16px;padding:16px 18px;overflow:hidden;transition:box-shadow .15s}
	.lau-cc-card::before{content:"";position:absolute;left:0;top:0;right:0;height:4px;background:var(--k);opacity:.35}
	.lau-cc-card.is-on::before{opacity:1}
	.lau-cc-card:hover{box-shadow:0 12px 30px -18px rgba(15,23,42,.4)}
	.lau-cc-top{display:flex;align-items:center;gap:12px}
	.lau-cc-ico{width:38px;height:38px;border-radius:11px;display:grid;place-items:center;color:var(--k);background:color-mix(in srgb,var(--k) 12%,transparent)}
	.lau-cc-title{flex:1;display:flex;flex-direction:column;gap:3px;align-items:flex-start}
	.lau-cc-title b{font-size:15px}
	.lau-cc-desc{color:var(--text-muted);font-size:12.5px;margin:10px 0 12px;min-height:34px}
	.lau-cc-facts{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:14px}
	.lau-cc-fact{background:var(--subtle-fg);border-radius:10px;padding:7px 10px;min-width:0}
	.lau-cc-fact span{display:block;font-size:10.5px;text-transform:uppercase;letter-spacing:.04em;color:var(--text-muted)}
	.lau-cc-fact b{display:block;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
	.lau-cc-actions{display:flex;gap:6px;flex-wrap:wrap}
	.lau-cc-switch{position:relative;width:42px;height:24px;margin:0;cursor:pointer;flex:0 0 auto}
	.lau-cc-switch input{opacity:0;width:0;height:0;position:absolute}
	.lau-cc-switch span{position:absolute;inset:0;border-radius:24px;background:var(--gray-300,#d1d5db);transition:.2s}
	.lau-cc-switch span::before{content:"";position:absolute;width:18px;height:18px;left:3px;top:3px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.25);transition:.2s}
	.lau-cc-switch input:checked + span{background:var(--k)}
	.lau-cc-switch input:checked + span::before{transform:translateX(18px)}
	.lau-cc-switch input:disabled + span{opacity:.6}`;
	document.head.appendChild(s);
}
