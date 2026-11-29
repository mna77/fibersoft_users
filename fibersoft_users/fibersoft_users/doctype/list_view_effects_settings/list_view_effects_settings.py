# Copyright (c) 2026, Fibersoft and contributors
# For license information, please see license.txt

import frappe
from frappe import _
from frappe.model.document import Document
from frappe.utils import cint, flt, get_datetime

from fibersoft_users.effects import parse_colors


class ListViewEffectsSettings(Document):
	def validate(self):
		self.particle_count = max(1, min(150, cint(self.particle_count) or 25))
		self.min_size = max(1, min(80, cint(self.min_size) or 5))
		self.max_size = max(self.min_size, min(120, cint(self.max_size) or 15))
		self.glow_size = max(0, min(60, cint(self.glow_size)))
		self.sway_distance = max(0, min(200, cint(self.sway_distance)))
		self.auto_stop_after = max(0, cint(self.auto_stop_after))
		if self.max_opacity is not None:
			self.max_opacity = max(5, min(100, flt(self.max_opacity)))

		if self.color_palette == "Custom":
			colors = parse_colors(self.custom_colors)
			if not colors:
				frappe.throw(_("Please enter at least one hex colour (e.g. #FFD700) for the Custom palette."))
			self.custom_colors = ", ".join(colors)

		if self.active_from and self.active_until and get_datetime(self.active_from) >= get_datetime(self.active_until):
			frappe.throw(_("'Stop Showing After' must be later than 'Start Showing From'."))

		if self.apply_to != "All DocTypes" and not any(d.document_type for d in self.doctypes or []):
			frappe.msgprint(
				_("No DocTypes selected – with '{0}' the effect will show {1}.").format(
					_(self.apply_to),
					_("nowhere") if self.apply_to == "Selected DocTypes Only" else _("on every list"),
				),
				indicator="orange",
			)

		if not (cint(self.show_on_list) or cint(self.show_on_report) or cint(self.show_on_kanban)):
			self.show_on_list = 1

		if cint(self.particle_count) > 80 and self.effect_type in ("Fireflies", "Confetti"):
			frappe.msgprint(_("Tip: more than 80 particles can feel heavy on older computers."), indicator="blue", alert=True)

	def on_update(self):
		from fibersoft_users.effects import bump_version

		bump_version()
		frappe.publish_realtime("lau_effects_changed", {}, after_commit=True)
