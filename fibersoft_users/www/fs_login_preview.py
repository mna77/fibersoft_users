import frappe
from frappe import _

no_cache = 1


def get_context(context):
	if frappe.session.user == "Guest":
		frappe.local.flags.redirect_location = "/login?redirect-to=/fs-login-preview"
		raise frappe.Redirect
	if "System Manager" not in frappe.get_roles():
		frappe.throw(_("Only System Managers can preview login themes."), frappe.PermissionError)

	themes = frappe.get_all(
		"Fibersoft Login Theme", {"enabled": 1}, pluck="name", order_by="is_builtin desc, creation asc"
	)
	current = frappe.form_dict.get("fs_theme") or frappe.db.get_single_value(
		"Fibersoft Users Settings", "active_theme"
	)
	if current not in themes and themes:
		current = themes[0]
	idx = themes.index(current) if current in themes else 0
	context.fs_themes = themes
	context.fs_current = current
	context.fs_prev = themes[idx - 1] if themes else ""
	context.fs_next = themes[(idx + 1) % len(themes)] if themes else ""
	context.fs_index = idx + 1
	from fibersoft_users.icons import DEFAULT_LOGO

	context.fs_logo = DEFAULT_LOGO
	context.title = _("Login Preview")
	context.no_breadcrumbs = 1
	context.show_sidebar = 0
	# make the website context hook resolve this theme
	frappe.form_dict.fs_theme = current
	return context
