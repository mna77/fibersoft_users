from . import __version__ as app_version  # noqa: F401

app_name = "fibersoft_users"
app_title = "Fibersoft Users"
app_publisher = "Fibersoft"
app_description = "Live Active Users in the navbar and modern Login Page themes for Fibersoft ERP"
app_email = "info@fibersoft.online"
app_license = "MIT"
app_icon = "users"
app_color = "blue"

# ---------------------------------------------------------------------------
# Desk (logged-in) assets – Active Users icon, heartbeat and live panel
# ---------------------------------------------------------------------------
app_include_js = [
    "/assets/fibersoft_users/js/active_users.js",
    "/assets/fibersoft_users/js/list_effects.js",
    "/assets/fibersoft_users/js/calculator.js",
]
app_include_css = [
    "/assets/fibersoft_users/css/active_users.css",
    "/assets/fibersoft_users/css/calculator.css",
]

# ---------------------------------------------------------------------------
# Website assets – the login theme loader (exits instantly on non-login pages)
# ---------------------------------------------------------------------------
web_include_js = ["/assets/fibersoft_users/js/login_theme.js"]

# Injects the selected theme (CSS variables, body classes, config) into the
# login page server-side, so there is no flash of the default design.
update_website_context = ["fibersoft_users.login_theme.update_website_context"]

# ---------------------------------------------------------------------------
# Boot + session lifecycle
# ---------------------------------------------------------------------------
boot_session = "fibersoft_users.api.boot_session"
on_session_creation = "fibersoft_users.events.on_session_creation"
on_logout = "fibersoft_users.events.on_logout"

# ---------------------------------------------------------------------------
# Install / migrate – creates the 15 built-in login themes and defaults
# ---------------------------------------------------------------------------
after_install = "fibersoft_users.install.after_install"
after_migrate = "fibersoft_users.install.after_migrate"

# ---------------------------------------------------------------------------
# Scheduler
# ---------------------------------------------------------------------------
scheduler_events = {
    "hourly": ["fibersoft_users.tasks.mark_expired_sessions"],
    "daily": ["fibersoft_users.tasks.purge_old_logs"],
}
