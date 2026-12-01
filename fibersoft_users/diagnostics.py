"""Health check for the Fibersoft Users app.

Run from the server:
    bench --site default execute fibersoft_users.diagnostics.report
or press  Tools > Health Check  in Fibersoft Users Settings.
"""

import os

import frappe

APP = "fibersoft_users"
ASSETS = [
	"js/active_users.js",
	"js/login_theme.js",
	"css/active_users.css",
	"css/login_themes.css",
	"js/list_effects.js",
	"js/calculator.js",
	"css/calculator.css",
]


def assets_dir():
	return os.path.join(frappe.local.sites_path, "assets", APP)


def assets_ready():
	"""True when the built assets are reachable under /assets/fibersoft_users/ (cached per worker)."""
	key = "_lau_assets_ready"
	cached = getattr(frappe.local, key, None)
	if cached is not None:
		return cached
	ok = all(os.path.exists(os.path.join(assets_dir(), rel)) for rel in ("css/login_themes.css", "js/login_theme.js"))
	setattr(frappe.local, key, ok)
	return ok


def run_checks():
	checks = []

	def add(name, ok, detail="", fix="", path=""):
		# `path` = server location, shown only in the terminal report, never in the browser
		checks.append({"check": name, "ok": int(bool(ok)), "detail": detail, "fix": "" if ok else fix, "path": path})

	add("App installed on this site", APP in frappe.get_installed_apps(), "",
	    "bench --site default install-app fibersoft_users")

	link = assets_dir()
	add("Assets folder /assets/fibersoft_users", os.path.exists(link), "",
	    "bench build --app fibersoft_users   (then: bench restart)", path=link)
	for rel in ASSETS:
		path = os.path.join(link, rel)
		add(f"File /assets/{APP}/{rel}", os.path.exists(path), "",
		    "bench build --app fibersoft_users   (then: bench restart)")

	for dt in ("Fibersoft Users Settings", "Fibersoft Login Theme", "Fibersoft Login Theme Schedule",
	           "Active User Log", "Fibersoft Users Role", "Fibersoft Users Member",
	           "Login Floating Image", "List View Effects Settings", "List View Effect DocType",
	           "Calculator Settings", "Calculator DocType"):
		add(f"DocType {dt}", frappe.db.exists("DocType", dt), "", "bench --site default migrate")

	add("Page /app/active-users", frappe.db.exists("Page", "active-users"), "", "bench --site default migrate")
	add("Page /app/fibersoft-users-center", frappe.db.exists("Page", "fibersoft-users-center"), "", "bench --site default migrate")

	themes = frappe.db.count("Fibersoft Login Theme") if frappe.db.exists("DocType", "Fibersoft Login Theme") else 0
	from fibersoft_users.themes import THEMES

	add("Built-in login themes", themes >= len(THEMES), f"{themes} found",
	    "bench --site default execute fibersoft_users.install.sync_builtin_themes")

	controller = frappe.get_app_path(APP, "www", "fs_login_preview.py")
	add("Preview page controller", os.path.exists(controller), "",
	    "Replace the www folder with the latest version", path=controller)

	try:
		frappe.db.sql("select count(*) from `tabSessions`")
		add("Login sessions table", True, "used to hide logged-out users")
	except Exception as e:
		add("Login sessions table", False, str(e), "Logged-out filtering falls back to heartbeat timeout only")

	try:
		from fibersoft_users.api import rcache

		rcache().set_value("lau_health", 1, expires_in_sec=30)
		add("Redis cache", rcache().get_value("lau_health") == 1)
	except Exception as e:
		add("Redis cache", False, str(e), "Check that redis-cache is running (bench restart)")

	return checks


@frappe.whitelist()
def health_check():
	frappe.only_for("System Manager")
	# strip server paths before sending to the browser
	return [{k: v for k, v in c.items() if k != "path"} for c in run_checks()]


def report():
	"""Printable version for `bench execute`."""
	checks = run_checks()
	for c in checks:
		mark = "OK  " if c["ok"] else "FAIL"
		line = f"[{mark}] {c['check']}"
		if c["detail"]:
			line += f"  ({c['detail']})"
		if c.get("path"):
			line += f"  [{c['path']}]"
		print(line)
		if c["fix"]:
			print(f"        fix -> {c['fix']}")
	failed = [c for c in checks if not c["ok"]]
	print(f"\n{len(checks) - len(failed)}/{len(checks)} checks passed")
