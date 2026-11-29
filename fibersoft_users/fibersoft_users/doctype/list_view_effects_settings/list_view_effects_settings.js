// Copyright (c) 2026, Fibersoft and contributors

var LAU_EFFECTS = ["Rising Stars", "Falling Snow", "Confetti", "Bubbles", "Fireflies", "Twinkling Stars"];
var LAU_ICONS = { "Rising Stars": "✨", "Falling Snow": "❄️", Confetti: "🎉", Bubbles: "🫧", Fireflies: "🌟", "Twinkling Stars": "⭐" };

frappe.ui.form.on("List View Effects Settings", {
	refresh(frm) {
		lau_fx_style();
		lau_fx_preview_panel(frm);
		frm.add_custom_button(__("Preview Now (8s)"), () => lau_fx_preview(frm)).addClass("btn-primary");
		frm.add_custom_button(__("Control Center"), () => frappe.set_route("fibersoft-users-center"));
		frm.add_custom_button(__("Stop Preview"), () => window.lauEffects && lauEffects.endPreview());
		frm.add_custom_button(__("Open a List to Test"), () => {
			const dt = (frm.doc.doctypes || []).map((d) => d.document_type).find(Boolean) || "Sales Order";
			frappe.set_route("List", dt);
		});
		frm.add_custom_button(__("Reset to Original Script Look"), () => {
			frappe.confirm(__("Reset appearance to the original Sales Order stars (25 rising circles, festive colours)?"), () => {
				Object.entries({
					effect_type: "Rising Stars", particle_count: 25, min_size: 5, max_size: 15, shape: "Circle",
					color_palette: "Festive (Original)", glow: 1, glow_size: 8, max_opacity: 100, speed: "Normal",
					sway_distance: 10, blink: 1, travel: "Original (800px)", stay_below_dialogs: 0,
				}).forEach(([k, v]) => frm.set_value(k, v));
			});
		}, __("Tools"));
		if (!frm.doc.enable_effects) {
			frm.dashboard.set_headline_alert(
				`<div class="text-muted">${__("Effects are currently <b>off</b>. Tick <b>Enable List View Effects</b> and save to show them.")}</div>`
			);
		} else {
			frm.dashboard.clear_headline();
		}
	},
	effect_type: lau_fx_preview_panel,
	color_palette: lau_fx_preview_panel,
	custom_colors: lau_fx_preview_panel,
	min_size(frm) {
		if ((frm.doc.max_size || 0) < (frm.doc.min_size || 0)) frm.set_value("max_size", frm.doc.min_size);
	},
});

function lau_fx_cfg_from(doc, effect) {
	const colors = String(doc.custom_colors || "")
		.split(/[,\s;]+/)
		.filter((c) => /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(c));
	const min = Math.max(1, doc.min_size || 5);
	return {
		enabled: 1,
		effect: effect || doc.effect_type || "Rising Stars",
		area: "Full Screen",
		count: Math.min(150, Math.max(1, doc.particle_count || 25)),
		min_size: min,
		max_size: Math.max(min, doc.max_size || 15),
		shape: doc.shape || "Circle",
		palette: doc.color_palette || "Festive (Original)",
		custom_colors: colors,
		glow: doc.glow ? 1 : 0,
		glow_size: doc.glow_size || 0,
		max_opacity: Math.max(0.05, Math.min(1, (doc.max_opacity == null ? 100 : doc.max_opacity) / 100)),
		speed: doc.speed || "Normal",
		sway: doc.sway_distance || 0,
		blink: doc.blink ? 1 : 0,
		travel: doc.travel || "Full Height",
		below_dialogs: 0,
		fade_out: 1,
	};
}

function lau_fx_preview(frm, effect) {
	if (!window.lauEffects) {
		frappe.msgprint(__("The effects script is not loaded. Run: bench build --app fibersoft_users"));
		return;
	}
	lauEffects.preview(lau_fx_cfg_from(frm.doc, effect), 8000);
}

function lau_fx_preview_panel(frm) {
	const f = frm.get_field("preview_html");
	if (!f) return;
	const pal =
		frm.doc.color_palette === "Custom"
			? String(frm.doc.custom_colors || "").split(/[,\s;]+/).filter(Boolean)
			: (window.lauEffects && lauEffects.palettes[frm.doc.color_palette]) || [];
	const swatches = pal.map((c) => `<span class="lau-sw" style="background:${frappe.utils.escape_html(c)}"></span>`).join("");
	const cards = LAU_EFFECTS.map(
		(e) => `<button class="btn-reset lau-fx-card ${frm.doc.effect_type === e ? "on" : ""}" data-fx="${e}">
				<span class="lau-fx-ico">${LAU_ICONS[e]}</span><span>${__(e)}</span>
				<small>${__("Preview")}</small></button>`
	).join("");
	f.$wrapper.html(`
		<div class="lau-fx-panel">
			<div class="lau-fx-grid">${cards}</div>
			<div class="lau-fx-foot">
				<span class="text-muted small">${__("Click a card to preview it on this page with your current settings. Double-click to select it.")}</span>
				<span class="lau-sws">${swatches}</span>
			</div>
		</div>`);
	f.$wrapper.find("[data-fx]").on("click", function () {
		lau_fx_preview(frm, $(this).attr("data-fx"));
	});
	f.$wrapper.find("[data-fx]").on("dblclick", function () {
		frm.set_value("effect_type", $(this).attr("data-fx"));
	});
}

function lau_fx_style() {
	if (document.getElementById("lau-fx-settings-style")) return;
	const s = document.createElement("style");
	s.id = "lau-fx-settings-style";
	s.textContent = `
	.lau-fx-panel{border:1px solid var(--border-color);border-radius:12px;padding:12px;background:var(--fg-color)}
	.lau-fx-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
	.lau-fx-card{display:flex;flex-direction:column;align-items:center;gap:2px;padding:10px 6px;border-radius:10px;
		border:1px solid var(--border-color);background:var(--subtle-fg);font-size:12.5px;font-weight:600;transition:.15s}
	.lau-fx-card:hover{border-color:var(--primary);transform:translateY(-1px)}
	.lau-fx-card.on{border-color:var(--primary);box-shadow:0 0 0 1px var(--primary);background:var(--fg-color)}
	.lau-fx-card small{font-weight:500;color:var(--text-muted);font-size:11px}
	.lau-fx-ico{font-size:20px;line-height:1.2}
	.lau-fx-foot{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:10px;flex-wrap:wrap}
	.lau-sws{display:flex;gap:4px}.lau-sw{width:16px;height:16px;border-radius:5px;border:1px solid rgba(0,0,0,.1)}`;
	document.head.appendChild(s);
}
