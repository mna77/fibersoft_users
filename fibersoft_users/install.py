import frappe

from fibersoft_users.themes import DEFAULT_THEME_KEY, THEME_MAP, THEMES

THEME_DT = "Fibersoft Login Theme"
SETTINGS = "Fibersoft Users Settings"


def after_install():
	sync_builtin_themes()
	migrate_from_login_active_user(quiet=True)
	setup_defaults()
	setup_effects_defaults()
	setup_calculator_defaults()


def after_migrate():
	sync_builtin_themes()
	setup_defaults()
	setup_effects_defaults()
	setup_calculator_defaults()


def setup_calculator_defaults():
	"""Persist the default Calculator settings once (calculator is ON for all DocType forms)."""
	if not frappe.db.exists("DocType", "Calculator Settings"):
		return
	if frappe.db.get_single_value("Calculator Settings", "calc_theme"):
		return
	s = frappe.get_single("Calculator Settings")
	s.flags.ignore_permissions = True
	s.flags.ignore_mandatory = True
	s.save(ignore_permissions=True)
	frappe.db.commit()


def setup_effects_defaults():
	"""Persist the default List View Effects settings once (effects stay OFF until enabled)."""
	if not frappe.db.exists("DocType", "List View Effects Settings"):
		return
	if frappe.db.get_single_value("List View Effects Settings", "effect_type"):
		return
	s = frappe.get_single("List View Effects Settings")
	s.flags.ignore_permissions = True
	s.flags.ignore_mandatory = True
	s.save(ignore_permissions=True)
	frappe.db.commit()


def theme_values(t):
	return {
		"theme_name": t["name"],
		"base_template": t["key"],
		"enabled": 1,
		"include_in_rotation": 1,
		"is_builtin": 1,
		"description": t["description"],
		"primary_color": t["primary"],
		"accent_color": t["accent"],
		"background_color": t["background"],
	}


def sync_builtin_themes():
	"""Create any missing built-in theme. Never overwrites a user's edits."""
	for t in THEMES:
		if frappe.db.exists(THEME_DT, t["name"]):
			continue
		doc = frappe.get_doc({"doctype": THEME_DT, **theme_values(t)})
		doc.flags.ignore_permissions = True
		doc.insert(ignore_permissions=True)
	frappe.db.commit()


def setup_defaults():
	s = frappe.get_single(SETTINGS)
	changed = False
	if not s.active_theme:
		s.active_theme = THEME_MAP[DEFAULT_THEME_KEY]["name"]
		changed = True
	if not s.manager_roles:
		s.append("manager_roles", {"role": "System Manager"})
		changed = True
	if not s.day_theme:
		s.day_theme = "Ocean Breeze"
		changed = True
	if not s.night_theme:
		s.night_theme = "Constellation"
		changed = True
	if changed or not frappe.db.get_single_value(SETTINGS, "visibility"):
		s.flags.ignore_mandatory = True
		s.flags.ignore_permissions = True
		s.save(ignore_permissions=True)
		frappe.db.commit()


# ---------------------------------------------------------------------------
# One-time move from the old "Login Active User" app (renamed to Fibersoft Users)
# ---------------------------------------------------------------------------
OLD_SETTINGS = "Login Active User Settings"
OLD_CHILD = {"Fibersoft Users Role": "Login Active User Role", "Fibersoft Users Member": "Login Active User Member"}


def migrate_from_login_active_user(quiet=False):
	"""Copy settings, roles, users, schedules and floating images from the old app.

	Safe to run more than once: tables that already have rows are left alone.
	Run manually with:
	    bench --site default execute fibersoft_users.install.migrate_from_login_active_user
	"""
	report = []
	try:
		targets = [
			("Fibersoft Users Settings", OLD_SETTINGS, True),
			("List View Effects Settings", "List View Effects Settings", False),
			("Calculator Settings", "Calculator Settings", False),
		]
		for new_dt, old_parent, copy_values in targets:
			if not frappe.db.exists("DocType", new_dt):
				continue
			doc = frappe.get_single(new_dt)
			changed = False
			if copy_values and _has_singles(old_parent):
				old_vals = frappe.db.get_singles_dict(old_parent)
				table_fields = {df.fieldname for df in doc.meta.get_table_fields()}
				for key, val in old_vals.items():
					if key in table_fields or key in ("name", "doctype") or not doc.meta.has_field(key):
						continue
					doc.set(key, val)
					changed = True
				if changed:
					report.append(f"{new_dt}: copied {len(old_vals)} values")
			for df in doc.meta.get_table_fields():
				if doc.get(df.fieldname):
					continue
				old_child = OLD_CHILD.get(df.options, df.options)
				if not frappe.db.table_exists(old_child):
					continue
				rows = frappe.db.sql(
					f"select * from `tab{old_child}` where parent=%s and parentfield=%s order by idx",
					(old_parent, df.fieldname),
					as_dict=True,
				)
				if not rows:
					continue
				fields = [f.fieldname for f in frappe.get_meta(df.options).fields if f.fieldname]
				for r in rows:
					doc.append(df.fieldname, {f: r.get(f) for f in fields if f in r})
				changed = True
				report.append(f"{new_dt}.{df.fieldname}: copied {len(rows)} rows")
			if changed:
				doc.flags.ignore_permissions = True
				doc.flags.ignore_mandatory = True
				doc.save(ignore_permissions=True)
		frappe.db.commit()
	except Exception:
		frappe.log_error(title="Fibersoft Users: migrate from Login Active User")
		if not quiet:
			raise
	if not quiet:
		print("\n".join(report) or "Nothing to copy (old app data not found or already copied).")
	return report


def _has_singles(doctype):
	try:
		return bool(frappe.db.sql("select 1 from `tabSingles` where doctype=%s limit 1", doctype))
	except Exception:
		return False
