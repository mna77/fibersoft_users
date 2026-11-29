// Copyright (c) 2026, Fibersoft and contributors

var LAU_CALC_THEMES = {
	"Luxe Dark (Original)": ["#141419", "#ff2d75", "#ff69b4"],
	"Clean Light": ["#ffffff", "#2563eb", "#06b6d4"],
	"Frosted Glass": ["#ede9fe", "#7c3aed", "#22d3ee"],
	"Midnight Blue": ["#0b1328", "#38bdf8", "#6366f1"],
	Emerald: ["#06201a", "#10b981", "#84cc16"],
	Sunset: ["#fff7ed", "#f97316", "#f43f5e"],
	Graphite: ["#1f2023", "#e5e7eb", "#9ca3af"],
};

frappe.ui.form.on("Calculator Settings", {
	refresh(frm) {
		lau_calc_panel(frm);
		frm.add_custom_button(__("Try It Now"), () => lau_calc_try(frm)).addClass("btn-primary");
		frm.add_custom_button(__("Control Center"), () => frappe.set_route("fibersoft-users-center"));
		frm.add_custom_button(__("Reset Saved Window Position"), () => {
			try { localStorage.removeItem("lau_calc_pos"); } catch (e) {}
			frappe.show_alert({ message: __("Position reset on this browser"), indicator: "green" });
		}, __("Tools"));
		frm.add_custom_button(__("Clear My History"), () => {
			try { localStorage.removeItem("lau_calc_history"); } catch (e) {}
			frappe.show_alert({ message: __("History cleared on this browser"), indicator: "green" });
		}, __("Tools"));
		frm.add_custom_button(__("Reset to Original Script Look"), () => {
			frappe.confirm(__("Reset the look to the original Sales Order calculator (dark, pink gradient, 290px, top right)?"), () => {
				Object.entries({
					calc_theme: "Luxe Dark (Original)", accent_color: "", accent_color_2: "", animated_border: 1,
					window_width: 290, key_size: "Normal", start_position: "Top Right", button_style: "Gradient",
					button_color_1: "#ff2d75", button_color_2: "#ff69b4", button_placement: "Toolbar Button",
				}).forEach(([k, v]) => frm.set_value(k, v));
			});
		}, __("Tools"));
	},
	calc_theme: lau_calc_panel,
	accent_color: lau_calc_panel,
	accent_color_2: lau_calc_panel,
});

function lau_calc_cfg_from(doc) {
	const flag = (v, d) => (v == null ? d : v ? 1 : 0);
	return {
		enabled: 1,
		label: doc.button_label || "Calculator",
		theme: doc.calc_theme || "Luxe Dark (Original)",
		accent: doc.accent_color || "",
		accent2: doc.accent_color_2 || "",
		animated_border: flag(doc.animated_border, 1),
		width: Math.max(240, Math.min(420, doc.window_width || 290)),
		key_size: doc.key_size || "Normal",
		start: doc.start_position || "Top Right",
		remember_position: 0,
		on_top: 1,
		decimals: doc.decimal_places == null ? 2 : doc.decimal_places,
		grouping: flag(doc.thousands_separator, 1),
		percent: flag(doc.percent_key, 1),
		memory: flag(doc.memory_keys, 1),
		tax: flag(doc.tax_keys, 1),
		tax_label: doc.tax_label || "Tax",
		tax_rate: doc.tax_rate == null ? 18 : doc.tax_rate,
		insert: flag(doc.insert_into_field, 1),
		pick: flag(doc.pick_from_field, 1),
		copy: flag(doc.copy_on_click, 1),
		history: flag(doc.history, 1),
		history_size: doc.history_size || 20,
		typing: flag(doc.keyboard_typing, 1),
		keep_open: 1,
	};
}

function lau_calc_try(frm) {
	if (!window.lauCalc) {
		frappe.msgprint(__("The calculator script is not loaded. Run: bench build --app fibersoft_users"));
		return;
	}
	lauCalc.close();
	lauCalc.open(lau_calc_cfg_from(frm.doc));
}

function lau_calc_panel(frm) {
	const f = frm.get_field("preview_html");
	if (!f) return;
	const cards = Object.entries(LAU_CALC_THEMES)
		.map(([name, [bg, a1, a2]]) => {
			const c1 = name === frm.doc.calc_theme && frm.doc.accent_color ? frm.doc.accent_color : a1;
			const c2 = name === frm.doc.calc_theme && (frm.doc.accent_color_2 || frm.doc.accent_color) ? frm.doc.accent_color_2 || frm.doc.accent_color : a2;
			return `<button class="btn-reset lau-ct ${frm.doc.calc_theme === name ? "on" : ""}" data-t="${name}" title="${__("Use this theme")}">
				<span class="lau-ct-mini" style="background:linear-gradient(90deg,${c1},${c2})"><i style="background:${bg}"><b style="background:${c1}"></b><b></b><b></b><b style="background:linear-gradient(135deg,${c1},${c2})"></b></i></span>
				<span>${__(name)}</span></button>`;
		})
		.join("");
	f.$wrapper.html(`
		<style>
		.lau-ct-wrap{border:1px solid var(--border-color);border-radius:12px;padding:12px;background:var(--fg-color)}
		.lau-ct-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(96px,1fr));gap:8px}
		.lau-ct{display:flex;flex-direction:column;align-items:center;gap:6px;padding:8px;border-radius:10px;border:1px solid var(--border-color);font-size:11.5px;font-weight:600;transition:.15s}
		.lau-ct:hover{border-color:var(--primary)}.lau-ct.on{border-color:var(--primary);box-shadow:0 0 0 1px var(--primary)}
		.lau-ct-mini{display:block;width:58px;height:72px;border-radius:12px;padding:2px}
		.lau-ct-mini i{display:grid;grid-template-columns:1fr 1fr;gap:4px;align-content:end;height:100%;border-radius:10px;padding:6px}
		.lau-ct-mini b{display:block;height:10px;border-radius:3px;background:rgba(127,127,127,.35)}
		.lau-ct-foot{display:flex;justify-content:space-between;align-items:center;margin-top:10px;gap:8px;flex-wrap:wrap}
		</style>
		<div class="lau-ct-wrap">
			<div class="lau-ct-grid">${cards}</div>
			<div class="lau-ct-foot"><span class="text-muted small">${__("Pick a theme, then press <b>Try It Now</b> to open a live calculator with these settings (before saving).")}</span></div>
		</div>`);
	f.$wrapper.find("[data-t]").on("click", function () {
		frm.set_value("calc_theme", $(this).attr("data-t"));
	});
}
