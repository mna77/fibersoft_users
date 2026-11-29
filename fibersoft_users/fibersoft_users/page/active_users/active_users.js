frappe.pages["active-users"].on_page_load = function (wrapper) {
	const page = frappe.ui.make_app_page({ parent: wrapper, title: __("Active Users"), single_column: true });
	wrapper.fsPage = new FSActiveUsersPage(page, wrapper);
};

frappe.pages["active-users"].on_page_show = function (wrapper) {
	wrapper.fsPage && wrapper.fsPage.start();
};

frappe.pages["active-users"].on_page_hide = function (wrapper) {
	wrapper.fsPage && wrapper.fsPage.stop();
};

var FSActiveUsersPage = class FSActiveUsersPage {
	constructor(page, wrapper) {
		this.page = page;
		this.wrapper = wrapper;
		this.filter = "all";
		this.query = "";
		this.sort = { key: "state", dir: 1 };
		this.live = true;
		this.data = null;
		this.e = (s) => frappe.utils.escape_html(s == null ? "" : String(s));

		page.set_primary_action(__("Refresh"), () => this.load(), "refresh");
		this.liveBtn = page.add_inner_button(__("Pause Live"), () => this.toggleLive());
		page.add_menu_item(__("Session Log"), () => frappe.set_route("List", "Active User Log"));
		page.add_menu_item(__("Settings"), () => frappe.set_route("Form", "Fibersoft Users Settings"));

		this.$body = $(`
			<div class="fs-aup">
				<div class="fs-aup-kpis"></div>
				<div class="fs-aup-grid">
					<div class="fs-aup-card fs-aup-online">
						<div class="fs-aup-card-h">
							<span>${__("Online now")}</span>
							<span class="fs-aup-live"><i></i><span>${__("Live")}</span></span>
							<span class="spacer"></span>
							<input type="text" class="form-control input-xs fs-aup-q" placeholder="${__("Search user or page…")}">
							<select class="form-control input-xs fs-aup-f">
								<option value="all">${__("All statuses")}</option>
								<option value="active">${__("Active")}</option>
								<option value="idle">${__("Idle")}</option>
								<option value="away">${__("Away")}</option>
							</select>
						</div>
						<div class="fs-aup-online-body"></div>
					</div>
					<div class="fs-aup-side">
						<div class="fs-aup-card fs-aup-hourly" style="margin-bottom:16px">
							<div class="fs-aup-card-h">${__("Logins by hour (today)")}</div>
							<div class="fs-aup-chart"></div>
						</div>
						<div class="fs-aup-card fs-aup-sessions">
							<div class="fs-aup-card-h"><span>${__("Today's sessions")}</span><span class="spacer"></span>
								<a class="small" href="/app/active-user-log">${__("View all")} →</a></div>
							<div class="fs-aup-sessions-body"></div>
						</div>
					</div>
				</div>
			</div>`).appendTo(page.main);

		this.$body.find(".fs-aup-q").on("input", (ev) => {
			this.query = ev.target.value.toLowerCase();
			this.renderOnline();
		});
		this.$body.find(".fs-aup-f").on("change", (ev) => {
			this.filter = ev.target.value;
			this.renderKpis();
			this.renderOnline();
		});
	}

	cfg() {
		return (window.fsAccess && window.fsAccess.cfg) || frappe.boot.fs_access || {};
	}

	start() {
		this.load();
		this.stop();
		const every = (this.cfg().panel_refresh || 15) * 1000;
		this.timer = setInterval(() => this.live && !document.hidden && this.load(), every);
		this.tick = setInterval(() => this.data && this.renderOnline(), 30000);
	}

	stop() {
		clearInterval(this.timer);
		clearInterval(this.tick);
	}

	toggleLive() {
		this.live = !this.live;
		this.liveBtn.text(this.live ? __("Pause Live") : __("Resume Live"));
		this.$body.find(".fs-aup-live").toggleClass("off", !this.live).find("span").text(this.live ? __("Live") : __("Paused"));
		if (this.live) this.load();
	}

	load() {
		frappe
			.xcall("fibersoft_users.api.get_dashboard")
			.then((d) => {
				this.data = d;
				this.skew = d.server_time - Date.now() / 1000;
				this.renderKpis();
				this.renderOnline();
				this.renderToday();
			})
			.catch(() => {
				this.$body.find(".fs-aup-online-body").html(
					`<div class="fs-aup-empty">${__("You do not have access to Active Users, or the feature is turned off.")}</div>`
				);
			});
	}

	dur(sec) {
		return window.fsAccess ? window.fsAccess.dur(sec) : Math.round(sec / 60) + "m";
	}

	renderKpis() {
		const s = this.data.summary;
		const t = this.data.today;
		const k = (key, label, value, color, hint, filter) => `
			<button class="btn-reset fs-aup-kpi ${filter && this.filter === filter ? "on" : ""}" style="--k:${color}" data-k="${key}" ${filter ? `data-filter="${filter}"` : ""}>
				<div class="v">${value}</div><div class="l">${label}</div>${hint ? `<div class="h">${hint}</div>` : ""}
			</button>`;
		const pct = (n) => (s.online ? Math.round((n / s.online) * 100) + "%" : "–");
		let html =
			k("online", __("Online now"), s.online, "#2563eb", __("click to show all"), "all") +
			k("active", __("Active"), s.active, "#16a34a", pct(s.active) + " " + __("of online"), "active") +
			k("idle", __("Idle"), s.idle, "#d97706", pct(s.idle) + " " + __("of online"), "idle") +
			k("away", __("Away"), s.away, "#64748b", __("tab in background"), "away") +
			k("peak", __("Peak today"), this.data.peak_today || s.online, "#7c3aed", __("most online at once"));
		if (t) {
			html +=
				k("logins", __("Logins today"), t.logins, "#0891b2", __("{0} unique users", [t.unique_users])) +
				k("avg", __("Avg session"), t.avg_minutes ? this.dur(t.avg_minutes * 60) : "–", "#db2777", __("closed sessions today"));
		}
		const $k = this.$body.find(".fs-aup-kpis").html(html);
		$k.find("[data-filter]").on("click", (ev) => {
			this.filter = $(ev.currentTarget).attr("data-filter");
			this.$body.find(".fs-aup-f").val(this.filter);
			this.renderKpis();
			this.renderOnline();
		});
		$k.find('[data-k="logins"],[data-k="avg"]').on("click", () => frappe.set_route("List", "Active User Log"));
	}

	rows() {
		const rank = { active: 3, idle: 2, away: 1 };
		const q = this.query;
		let rows = this.data.users.filter((u) => {
			if (this.filter !== "all" && u.state !== this.filter) return false;
			return !q || [u.full_name, u.user, u.page].some((x) => (x || "").toLowerCase().includes(q));
		});
		const { key, dir } = this.sort;
		rows.sort((a, b) => {
			let x, y;
			if (key === "state") { x = rank[a.state]; y = rank[b.state]; return (y - x) * dir || (a.full_name || "").localeCompare(b.full_name || ""); }
			if (key === "name") { x = a.full_name || ""; y = b.full_name || ""; return x.localeCompare(y) * dir; }
			if (key === "online") { x = a.online_since || 0; y = b.online_since || 0; return (x - y) * dir; }
			if (key === "activity") { x = a.last_input || 0; y = b.last_input || 0; return (y - x) * dir; }
			return 0;
		});
		return rows;
	}

	renderOnline() {
		const e = this.e;
		const cfg = this.cfg();
		const full = this.data.level === "Full";
		const std = this.data.level !== "Basic";
		const now = Date.now() / 1000 + (this.skew || 0);
		const rows = this.rows();
		const svg = (n) => (window.fsAccess ? window.fsAccess.svg(n) : "");
		const pill = (u) => {
			const st = u.editing ? "editing" : u.state;
			const label = u.editing ? __("Editing") : { active: __("Active"), idle: __("Idle"), away: __("Away") }[u.state];
			return `<span class="fs-au-state s-${st}">${label}</span>`;
		};
		const th = (key, label) => `<th data-sort="${key}">${label}${this.sort.key === key ? (this.sort.dir > 0 ? " ↓" : " ↑") : ""}</th>`;
		if (!rows.length) {
			this.$body.find(".fs-aup-online-body").html(`<div class="fs-aup-empty">${__("No users match.")}</div>`);
			return;
		}
		const body = rows
			.map((u) => {
				const devs = (u.sessions || [])
					.map((s) => `<span class="fs-au-dev">${svg(s.device === "Mobile" ? "phone" : s.device === "Tablet" ? "tablet" : "desktop")}${e(s.browser)} · ${e(s.os)}</span>`)
					.join(" ");
				const ips = [...new Set((u.sessions || []).map((s) => s.ip).filter(Boolean))].join(", ");
				const acts = [];
				if (u.route && u.route.length && !u.is_self) acts.push(`<button class="btn btn-xs btn-default" data-a="go" data-u="${e(u.user)}" title="${__("Open their page")}">${svg("arrow")}</button>`);
				if (cfg.allow_messaging && !u.is_self) acts.push(`<button class="btn btn-xs btn-default" data-a="msg" data-u="${e(u.user)}" title="${__("Message")}">${svg("chat")}</button>`);
				if (cfg.allow_force_logout && !u.is_self) acts.push(`<button class="btn btn-xs btn-default text-danger" data-a="out" data-u="${e(u.user)}" title="${__("Force logout")}">${svg("logout")}</button>`);
				return `<tr>
					<td><div class="fs-aup-user"><span class="fs-au-av">${frappe.avatar(u.user, "avatar-small", u.full_name, u.image || null)}<i class="fs-au-dot s-${u.state}"></i></span>
						<div><b>${e(u.full_name)}${u.is_self ? ` <span class="fs-au-you">${__("You")}</span>` : ""}</b><small>${e(u.user)}</small></div></div></td>
					<td>${pill(u)}</td>
					${std ? `<td>${e(u.page || "")}</td><td>${u.online_since ? this.dur(now - u.online_since) : ""}</td>
						<td>${u.last_input ? (now - u.last_input < 60 ? __("just now") : __("{0} ago", [this.dur(now - u.last_input)])) : ""}</td>
						<td>${u.tabs || 1}</td>` : ""}
					${full ? `<td>${devs}</td><td>${e(ips)}</td>` : ""}
					<td><div class="fs-aup-actions">${acts.join("")}</div></td>
				</tr>`;
			})
			.join("");
		const $t = this.$body.find(".fs-aup-online-body").html(`
			<div style="overflow-x:auto"><table class="fs-aup-table">
				<thead><tr>${th("name", __("User"))}${th("state", __("Status"))}
				${std ? `<th>${__("Current page")}</th>${th("online", __("Online for"))}${th("activity", __("Last activity"))}<th>${__("Tabs")}</th>` : ""}
				${full ? `<th>${__("Devices")}</th><th>${__("IP")}</th>` : ""}<th></th></tr></thead>
				<tbody>${body}</tbody></table></div>`);
		$t.find("th[data-sort]").on("click", (ev) => {
			const key = $(ev.currentTarget).attr("data-sort");
			this.sort = { key, dir: this.sort.key === key ? -this.sort.dir : 1 };
			this.renderOnline();
		});
		$t.find("[data-a]").on("click", (ev) => this.act($(ev.currentTarget).attr("data-a"), $(ev.currentTarget).attr("data-u")));
	}

	act(a, user) {
		const u = this.data.users.find((x) => x.user === user) || { user, full_name: user };
		if (a === "go") return frappe.set_route(u.route);
		if (a === "msg") {
			return frappe.prompt(
				{ fieldname: "message", fieldtype: "Small Text", label: __("Message"), reqd: 1 },
				(v) => frappe.xcall("fibersoft_users.api.send_message", { user, message: v.message }).then(() =>
					frappe.show_alert({ message: __("Message sent"), indicator: "green" })
				),
				__("Message {0}", [u.full_name]),
				__("Send")
			);
		}
		if (a === "out") {
			frappe.confirm(__("Force logout <b>{0}</b> from all devices?", [this.e(u.full_name)]), () =>
				frappe.xcall("fibersoft_users.api.force_logout", { user }).then(() => {
					frappe.show_alert({ message: __("{0} has been logged out", [u.full_name]), indicator: "orange" });
					this.load();
				})
			);
		}
	}

	renderToday() {
		const t = this.data.today;
		const $side = this.$body.find(".fs-aup-side");
		if (!t) {
			$side.hide();
			this.$body.find(".fs-aup-grid").css("grid-template-columns", "1fr");
			return;
		}
		$side.show();
		const labels = [...Array(24).keys()].map((h) => (h < 10 ? "0" : "") + h);
		const $chart = this.$body.find(".fs-aup-chart");
		const sig = t.hourly.join(",");
		if (this._sig !== sig) {
			this._sig = sig;
			$chart.empty();
			try {
				new frappe.Chart($chart[0], {
					type: "bar",
					height: 180,
					colors: ["#2563eb"],
					data: { labels, datasets: [{ name: __("Logins"), values: t.hourly }] },
					axisOptions: { xIsSeries: 1 },
					barOptions: { spaceRatio: 0.35 },
				});
			} catch (err) {
				$chart.html(`<div class="fs-aup-empty">${t.logins} ${__("logins today")}</div>`);
			}
		}
		const e = this.e;
		const ind = { Active: "green", "Logged Out": "gray", Expired: "orange", "Forced Logout": "red" };
		const rows = (t.sessions || []).slice(0, 25).map((r) => `
			<tr>
				<td><b>${e(r.full_name || r.user)}</b><br><small class="text-muted">${e(r.device || "")} · ${e(r.browser || "")}</small></td>
				<td>${frappe.datetime.str_to_user(r.login_time).split(" ").slice(1).join(" ")}</td>
				<td>${this.dur((r.duration_minutes || 0) * 60)}</td>
				<td><span class="indicator-pill ${ind[r.status] || "gray"}">${__(r.status)}</span></td>
			</tr>`).join("");
		this.$body.find(".fs-aup-sessions-body").html(rows
			? `<div style="overflow-x:auto"><table class="fs-aup-table"><thead><tr><th>${__("User")}</th><th>${__("Login")}</th><th>${__("Duration")}</th><th>${__("Status")}</th></tr></thead><tbody>${rows}</tbody></table></div>`
			: `<div class="fs-aup-empty">${__("No logins yet today")}</div>`);
	}
};
