# Fibersoft Users

Live **Active Users** in the navbar, **25 modern Login Page designs** (some with floating images) and **List View Effects** for every DocType in Fibersoft ERP.

## Install

```bash
cd /cloudclusters/erpnext/frappe-bench
bench get-app https://github.com/mna77/fibersoft_users
bench --site default install-app fibersoft_users
bench build --app fibersoft_users
bench --site default clear-cache
bench restart
```

Updating later (no reinstall needed): replace the changed files, then

```bash
bench build --app fibersoft_users && bench --site default migrate && bench --site default clear-cache && bench restart
```

## Where things are

| What | Where |
|---|---|
| All settings | `/app/fibersoft-users-settings` (tabs: **Active Users**, **Login Page**) |
| Navbar icon | Fibersoft icon next to Notifications (click, or `Ctrl + Shift + U`) |
| Full live view | `/app/active-users` |
| Login / logout history | `/app/active-user-log` |
| Login themes (edit / duplicate / create) | `/app/fibersoft-login-theme` |
| Preview any theme without logging out | `/fs-login-preview` |
| List View Effects settings | `/app/list-view-effects-settings` |
| Calculator settings | `/app/calculator-settings` |
| **Control Center (all modules)** | `/app/fibersoft-users-center` |
| Health Check | Settings → Tools → Health Check, or `bench --site default execute fibersoft_users.diagnostics.report` |

## Active Users – how "live" works

* Each open tab sends a tiny heartbeat (default 30 s) – stored in Redis, no database writes.
* Status: **Active** (recent mouse/keyboard), **Idle** (no input for N minutes), **Away** (tab in background), **Editing** (unsaved changes in a form).
* Logged-out users never appear: on logout the entry is removed instantly, and every list is cross-checked against real login sessions.
* Closed tab / laptop asleep → removed after "Remove From List After" seconds.
* After long inactivity (default 60 min) a tab stops reporting, so your normal session-expiry still logs people out.

## Login themes

Aurora Glass · Corporate Split · Minimal Light · Midnight Neon · Sunset Glow · Ocean Breeze · Emerald Split ·
Industrial Steel · Textile Weave · Geometric Flow · Constellation · Photo Spotlight · Royal Gold · Clinical Clean · Soft Pastel ·
Floating Showcase · Bento Grid · Floating Islands · Polaroid Wall · Card Stack · Hero Banner · Gradient Mesh · City Skyline · Paper Layers · Photo Split

Modes: Fixed, Day & Night, Daily Rotation, Random on Every Visit, plus an Occasion Schedule (date ranges, optional yearly repeat) that overrides the mode.

Floating images: upload your own in Settings → Login Page → Floating Images, or use the built-in ERP illustration cards.

## List View Effects

Your original Sales Order "blinking moving stars" script, generalised to every DocType list:
6 effects (Rising Stars, Falling Snow, Confetti, Bubbles, Fireflies, Twinkling Stars), DocType include/exclude,
List / Report / Kanban views, roles & users, colours, shapes, speed, glow, auto-stop, once-per-session,
date schedule, per-user on/off button, live preview. Effects are **off** until you tick *Enable List View Effects*.

## Calculator (all DocTypes)

Your Sales Order floating calculator, on every DocType: form button (or inside a menu group), list/report buttons,
navbar icon, floating round button, keyboard shortcut (default Alt+Shift+C). Safe maths (no eval), percent keys,
memory, +GST / −GST, history, click-to-copy, **Insert result into the last clicked number field** and
**Take value from a field**. 7 themes, width, key size, start position, remembered drag position.

## Control Center

`/app/fibersoft-users-center` shows every module with live status, an on/off switch, key facts, links to each
settings page and the Health Check.

## Moving from the old "Login Active User" app

Install Fibersoft Users **before** removing the old app – settings, roles, schedules, floating images,
login themes, the session log, effects and calculator settings are carried over automatically:

```bash
bench --site default backup
bench get-app https://github.com/mna77/fibersoft_users
bench --site default install-app fibersoft_users
bench --site default execute fibersoft_users.install.migrate_from_login_active_user   # prints what was copied
bench --site default uninstall-app login_active_user --yes
bench remove-app login_active_user
bench build --app fibersoft_users && bench --site default migrate && bench --site default clear-cache && bench restart
```
