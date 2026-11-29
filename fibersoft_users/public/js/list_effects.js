/* Fibersoft ERP – List View Effects
 * Generalised from the original Sales Order "blinking moving stars" client script:
 * works on every DocType list (and optionally Report / Kanban views), fully driven by
 * "List View Effects Settings". Particles are removed when you leave the list. */
(function () {
	"use strict";
	if (window.lauEffects) return;

	const FX = (window.lauEffects = {
		cfg: null,
		key: null,
		container: null,
		anims: [],
		stopTimer: null,
		previewing: false,
		toggleBtn: null,
	});

	const PALETTES = {
		"Festive (Original)": ["#FFD700", "#FFFFFF", "#FF5733", "#33FF57", "#3357FF", "#FF33A8", "#A833FF", "#C0C0C0"],
		"Gold & Silver": ["#FFD700", "#F5D68A", "#D4A24C", "#C0C0C0", "#E5E7EB", "#FFFFFF"],
		Pastel: ["#F9A8D4", "#C4B5FD", "#93C5FD", "#6EE7B7", "#FCD34D", "#FCA5A5"],
		"Brand Blue": ["#2563EB", "#3B82F6", "#06B6D4", "#60A5FA", "#93C5FD", "#1D4ED8"],
		Rainbow: ["#EF4444", "#F97316", "#EAB308", "#22C55E", "#3B82F6", "#8B5CF6", "#EC4899"],
		Winter: ["#FFFFFF", "#E0F2FE", "#BAE6FD", "#7DD3FC", "#DBEAFE", "#CBD5E1"],
		"Green & White": ["#01411C", "#00843D", "#FFFFFF", "#16A34A", "#86EFAC"],
	};
	const SPEED = { Slow: [9, 16], Normal: [5, 11], Fast: [3, 6] };
	const CLIP = {
		Star: "polygon(50% 0%, 61% 35%, 98% 35%, 68% 57%, 79% 91%, 50% 70%, 21% 91%, 32% 57%, 2% 35%, 39% 35%)",
		Sparkle: "polygon(50% 0%, 61% 39%, 100% 50%, 61% 61%, 50% 100%, 39% 61%, 0% 50%, 39% 39%)",
		Heart: "polygon(50% 100%, 6% 52%, 0% 30%, 6% 12%, 22% 2%, 38% 6%, 50% 20%, 62% 6%, 78% 2%, 94% 12%, 100% 30%, 94% 52%)",
	};
	const OFF_KEY = "lau_fx_off";

	const rand = (a, b) => Math.random() * (b - a) + a;
	const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

	/* ------------------------------------------------------------ eligibility */
	function currentRoute() {
		try {
			return (frappe.get_route() || []).map((x) => (x == null ? "" : String(x)));
		} catch (e) {
			return [];
		}
	}

	function userOff() {
		try {
			return localStorage.getItem(OFF_KEY) === "1";
		} catch (e) {
			return false;
		}
	}

	function eligible(cfg, route) {
		if (!cfg || !cfg.enabled) return { ok: false };
		if (route[0] !== "List" || !route[1]) return { ok: false };
		const view = route[2] || "List";
		if (!(cfg.views || ["List"]).includes(view)) return { ok: false };
		const dt = route[1];
		const listed = (cfg.doctypes || []).includes(dt);
		if (cfg.apply_to === "Selected DocTypes Only" && !listed) return { ok: false };
		if (cfg.apply_to === "All Except Selected" && listed) return { ok: false };
		const now = Date.now() / 1000;
		if (cfg.from_ts && now < cfg.from_ts) return { ok: false };
		if (cfg.until_ts && now > cfg.until_ts) return { ok: false };
		if (cfg.mobile_off && window.innerWidth < 768) return { ok: false };
		if (cfg.reduced_motion && window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
			return { ok: false };
		}
		// listed for the toggle button even when the user switched effects off
		return { ok: true, doctype: dt, view, off: cfg.user_toggle && userOff() };
	}

	/* ------------------------------------------------------------ container */
	function areaRect(cfg) {
		if (cfg.area === "List Area Only") {
			const el = $(".page-container:visible .layout-main-section").get(0);
			if (el) {
				const r = el.getBoundingClientRect();
				return { left: r.left, top: Math.max(r.top, 0), width: r.width, height: window.innerHeight - Math.max(r.top, 0) };
			}
		}
		return { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
	}

	function makeContainer(cfg) {
		const c = document.createElement("div");
		c.id = "star-container"; // same id as the original script, so the old script never doubles up
		c.className = "lau-fx";
		const r = areaRect(cfg);
		Object.assign(c.style, {
			position: "fixed",
			left: r.left + "px",
			top: r.top + "px",
			width: r.width + "px",
			height: r.height + "px",
			pointerEvents: "none",
			overflow: "hidden",
			zIndex: cfg.below_dialogs ? "1015" : "9999",
			transition: "opacity .8s ease",
		});
		document.body.appendChild(c);
		return c;
	}

	/* ------------------------------------------------------------ particles */
	function particle(cfg, colors, opts) {
		opts = opts || {};
		const size = opts.size || rand(cfg.min_size, cfg.max_size);
		const color = pick(colors);
		const wrap = document.createElement("div");
		const inner = document.createElement("div");
		wrap.className = "lau-fx-p";
		Object.assign(wrap.style, { position: "absolute", width: size + "px", height: size + "px", willChange: "transform, opacity" });
		Object.assign(inner.style, { width: "100%", height: "100%" });

		let shape = opts.shape || cfg.shape || "Circle";
		if (shape === "Mixed") shape = pick(["Circle", "Star", "Sparkle", "Square", "Heart"]);
		if (shape === "Circle") inner.style.borderRadius = "50%";
		else if (shape === "Square") inner.style.borderRadius = "2px";
		else inner.style.clipPath = CLIP[shape];

		if (opts.ring) {
			inner.style.borderRadius = "50%";
			inner.style.border = `1.5px solid ${color}`;
			inner.style.background = `radial-gradient(circle at 30% 30%, rgba(255,255,255,.75), ${color}22 60%, transparent 70%)`;
		} else {
			inner.style.backgroundColor = color;
		}
		if (cfg.glow && cfg.glow_size) {
			wrap.style.filter = `drop-shadow(0 0 ${Math.max(2, cfg.glow_size / 2)}px ${color}) drop-shadow(0 0 ${cfg.glow_size / 3}px rgba(255,255,255,.8))`;
		}
		wrap.appendChild(inner);
		return { wrap, inner, size, color };
	}

	function track(anim) {
		FX.anims.push(anim);
		return anim;
	}

	function blink(cfg, el, fast) {
		if (!cfg.blink) return;
		const op = cfg.max_opacity;
		// (fixed from the original: Math.random() * 2 + 1 * 1000 always gave ~1s)
		const d = (fast ? rand(0.8, 1.8) : rand(1, 3)) * 1000;
		track(el.animate([{ opacity: 0.2 * op }, { opacity: op }, { opacity: 0.2 * op }], { duration: d, iterations: Infinity, delay: -rand(0, d) }));
	}

	function travel(cfg, h) {
		if (cfg.travel === "Bottom Half") return h / 2;
		if (cfg.travel === "Original (800px)") return 800;
		return h + 40;
	}

	const EFFECTS = {
		"Rising Stars"(cfg, c, colors) {
			const [a, b] = SPEED[cfg.speed] || SPEED.Normal;
			const dist = travel(cfg, c.clientHeight);
			for (let i = 0; i < cfg.count; i++) {
				const p = particle(cfg, colors);
				p.wrap.style.bottom = -p.size + "px";
				p.wrap.style.left = rand(0, c.clientWidth) + "px";
				c.appendChild(p.wrap);
				const sway = rand(5, 5 + cfg.sway);
				const op = cfg.max_opacity;
				const frames = [];
				for (let k = 0; k <= 8; k++) {
					frames.push({
						transform: `translateX(${k === 0 ? 0 : (k % 2 ? sway : -sway)}px) translateY(${-(dist * k) / 8}px)`,
						opacity: op * (1 - k / 8),
					});
				}
				const d = rand(a, b) * 1000;
				track(p.wrap.animate(frames, { duration: d, iterations: Infinity, delay: -rand(0, d) }));
				blink(cfg, p.inner);
			}
		},

		"Falling Snow"(cfg, c, colors) {
			const [a, b] = SPEED[cfg.speed] || SPEED.Normal;
			const h = c.clientHeight;
			for (let i = 0; i < cfg.count; i++) {
				const p = particle(cfg, colors);
				p.wrap.style.top = -p.size + "px";
				p.wrap.style.left = rand(0, c.clientWidth) + "px";
				c.appendChild(p.wrap);
				const sway = rand(5, 10 + cfg.sway * 2);
				const op = cfg.max_opacity;
				const d = rand(a * 1.3, b * 1.6) * 1000;
				track(
					p.wrap.animate(
						[
							{ transform: "translate(0,0) rotate(0deg)", opacity: op },
							{ transform: `translate(${sway}px, ${h * 0.25}px) rotate(90deg)`, opacity: op },
							{ transform: `translate(${-sway}px, ${h * 0.5}px) rotate(180deg)`, opacity: op },
							{ transform: `translate(${sway}px, ${h * 0.75}px) rotate(270deg)`, opacity: op * 0.9 },
							{ transform: `translate(0, ${h + p.size * 2}px) rotate(360deg)`, opacity: 0 },
						],
						{ duration: d, iterations: Infinity, delay: -rand(0, d), easing: "linear" }
					)
				);
				blink(cfg, p.inner);
			}
		},

		Confetti(cfg, c, colors) {
			const [a, b] = SPEED[cfg.speed] || SPEED.Normal;
			const h = c.clientHeight;
			for (let i = 0; i < cfg.count; i++) {
				const shape = cfg.shape === "Circle" ? "Square" : cfg.shape;
				const p = particle(Object.assign({}, cfg, { glow: 0 }), colors, { shape });
				if (shape === "Square") p.wrap.style.height = p.size * 0.45 + "px";
				p.wrap.style.top = -p.size * 2 + "px";
				p.wrap.style.left = rand(0, c.clientWidth) + "px";
				c.appendChild(p.wrap);
				const drift = rand(-60, 60) - cfg.sway;
				const spin = pick([1, -1]) * rand(540, 1080);
				const d = rand(a * 0.8, b) * 1000;
				track(
					p.wrap.animate(
						[
							{ transform: "translate(0,0) rotateZ(0deg) rotateX(0deg)", opacity: cfg.max_opacity },
							{ transform: `translate(${drift / 2}px, ${h * 0.5}px) rotateZ(${spin / 2}deg) rotateX(360deg)`, opacity: cfg.max_opacity },
							{ transform: `translate(${drift}px, ${h + 40}px) rotateZ(${spin}deg) rotateX(720deg)`, opacity: cfg.max_opacity * 0.6 },
						],
						{ duration: d, iterations: Infinity, delay: -rand(0, d), easing: "cubic-bezier(.25,.6,.5,1)" }
					)
				);
			}
		},

		Bubbles(cfg, c, colors) {
			const [a, b] = SPEED[cfg.speed] || SPEED.Normal;
			const dist = travel(cfg, c.clientHeight);
			for (let i = 0; i < cfg.count; i++) {
				const p = particle(Object.assign({}, cfg, { glow: 0 }), colors, { ring: true, size: rand(cfg.min_size * 1.5, cfg.max_size * 2.2) });
				p.wrap.style.bottom = -p.size + "px";
				p.wrap.style.left = rand(0, c.clientWidth) + "px";
				c.appendChild(p.wrap);
				const sway = rand(6, 12 + cfg.sway);
				const op = cfg.max_opacity;
				const d = rand(a * 1.2, b * 1.4) * 1000;
				track(
					p.wrap.animate(
						[
							{ transform: "translate(0,0) scale(.6)", opacity: 0 },
							{ transform: `translate(${sway}px, ${-dist * 0.3}px) scale(.85)`, opacity: op },
							{ transform: `translate(${-sway}px, ${-dist * 0.65}px) scale(1)`, opacity: op * 0.9 },
							{ transform: `translate(${sway / 2}px, ${-dist * 0.95}px) scale(1.1)`, opacity: op * 0.7 },
							{ transform: `translate(0, ${-dist}px) scale(1.5)`, opacity: 0 },
						],
						{ duration: d, iterations: Infinity, delay: -rand(0, d), easing: "ease-in-out" }
					)
				);
			}
		},

		Fireflies(cfg, c, colors) {
			const [a, b] = SPEED[cfg.speed] || SPEED.Normal;
			const range = 60 + cfg.sway * 6;
			for (let i = 0; i < cfg.count; i++) {
				const p = particle(Object.assign({}, cfg, { glow: 1, glow_size: Math.max(cfg.glow_size, 10) }), colors);
				p.wrap.style.left = rand(0, c.clientWidth) + "px";
				p.wrap.style.top = rand(0, c.clientHeight) + "px";
				c.appendChild(p.wrap);
				const pts = [{ transform: "translate(0,0)" }];
				for (let k = 0; k < 4; k++) pts.push({ transform: `translate(${rand(-range, range)}px, ${rand(-range, range)}px)` });
				pts.push({ transform: "translate(0,0)" });
				const d = rand(a * 2, b * 2.5) * 1000;
				track(p.wrap.animate(pts, { duration: d, iterations: Infinity, delay: -rand(0, d), easing: "ease-in-out" }));
				const op = cfg.max_opacity;
				const bd = rand(1.5, 4) * 1000;
				track(p.inner.animate([{ opacity: 0.1 * op }, { opacity: op }, { opacity: 0.1 * op }], { duration: bd, iterations: Infinity, delay: -rand(0, bd) }));
			}
		},

		"Twinkling Stars"(cfg, c, colors) {
			for (let i = 0; i < cfg.count; i++) {
				const shape = cfg.shape === "Circle" ? "Sparkle" : cfg.shape;
				const p = particle(cfg, colors, { shape });
				p.wrap.style.left = rand(0, c.clientWidth) + "px";
				p.wrap.style.top = rand(0, c.clientHeight) + "px";
				c.appendChild(p.wrap);
				const op = cfg.max_opacity;
				const d = rand(1.5, 4.5) * 1000 * ({ Slow: 1.6, Normal: 1, Fast: 0.6 }[cfg.speed] || 1);
				track(
					p.wrap.animate(
						[
							{ transform: "scale(.2) rotate(0deg)", opacity: 0 },
							{ transform: "scale(1) rotate(45deg)", opacity: op },
							{ transform: "scale(.2) rotate(90deg)", opacity: 0 },
						],
						{ duration: d, iterations: Infinity, delay: -rand(0, d), easing: "ease-in-out" }
					)
				);
			}
		},
	};

	/* ------------------------------------------------------------ start / stop */
	function colorsFor(cfg) {
		if (cfg.palette === "Custom" && cfg.custom_colors && cfg.custom_colors.length) return cfg.custom_colors;
		return PALETTES[cfg.palette] || PALETTES["Festive (Original)"];
	}

	function start(cfg) {
		stop(true);
		const c = (FX.container = makeContainer(cfg));
		(EFFECTS[cfg.effect] || EFFECTS["Rising Stars"])(cfg, c, colorsFor(cfg));
		if (cfg.pause_hidden && document.hidden) FX.anims.forEach((a) => a.pause());
		if (cfg.auto_stop) {
			FX.stopTimer = setTimeout(() => stop(false, cfg.fade_out), cfg.auto_stop * 1000);
		}
	}

	function stop(immediate, fade) {
		clearTimeout(FX.stopTimer);
		const c = FX.container;
		const anims = FX.anims;
		FX.container = null;
		FX.anims = [];
		if (!c) return;
		const kill = () => {
			anims.forEach((a) => {
				try { a.cancel(); } catch (e) {}
			});
			c.remove();
		};
		if (!immediate && fade) {
			c.style.opacity = "0";
			setTimeout(kill, 850);
		} else {
			kill();
		}
	}

	/* ------------------------------------------------------------ user toggle */
	function showToggle(show, isOff) {
		if (!show) {
			if (FX.toggleBtn) FX.toggleBtn.style.display = "none";
			return;
		}
		if (!FX.toggleBtn) {
			const b = document.createElement("button");
			b.type = "button";
			b.className = "lau-fx-toggle";
			b.addEventListener("click", () => {
				const nowOff = !userOff();
				try { localStorage.setItem(OFF_KEY, nowOff ? "1" : "0"); } catch (e) {}
				FX.key = null; // force re-evaluate
				check();
				frappe.show_alert({ message: nowOff ? __("Effects switched off on this browser") : __("Effects switched on"), indicator: nowOff ? "gray" : "green" }, 3);
			});
			document.body.appendChild(b);
			FX.toggleBtn = b;
		}
		FX.toggleBtn.style.display = "";
		FX.toggleBtn.classList.toggle("is-off", !!isOff);
		FX.toggleBtn.title = isOff ? __("Turn list effects on") : __("Turn list effects off");
		FX.toggleBtn.innerHTML =
			'<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M12 2l1.8 5.2L19 9l-5.2 1.8L12 16l-1.8-5.2L5 9l5.2-1.8zM19 14l.9 2.6 2.6.9-2.6.9L19 21l-.9-2.6-2.6-.9 2.6-.9zM5 15l.7 1.8 1.8.7-1.8.7L5 20l-.7-1.8-1.8-.7 1.8-.7z"/></svg>';
	}

	/* ------------------------------------------------------------ route watcher */
	function check() {
		if (FX.previewing) return;
		const cfg = FX.cfg;
		const route = currentRoute();
		const res = eligible(cfg, route);
		const key = res.ok ? [route[1], res.view, res.off ? "off" : "on", cfg.version].join("|") : "none|" + (cfg && cfg.version);
		if (key === FX.key) return;
		FX.key = key;

		showToggle(res.ok && cfg.user_toggle, res.off);
		if (!res.ok || res.off) {
			stop(false, true);
			return;
		}
		if (cfg.once) {
			const k = "lau_fx_seen:" + res.doctype;
			try {
				if (sessionStorage.getItem(k)) {
					stop(true);
					return;
				}
				sessionStorage.setItem(k, "1");
			} catch (e) {}
		}
		start(cfg);
	}

	function refreshConfig() {
		frappe
			.xcall("fibersoft_users.effects.get_client_config")
			.then((cfg) => {
				FX.cfg = cfg || { enabled: 0 };
				FX.key = null;
				check();
			})
			.catch(() => {});
	}

	/* ------------------------------------------------------------ public preview (settings page) */
	FX.preview = function (cfg, ms) {
		FX.previewing = true;
		start(Object.assign({ auto_stop: 0 }, cfg));
		clearTimeout(FX.previewTimer);
		FX.previewTimer = setTimeout(() => FX.endPreview(), ms || 8000);
	};
	FX.endPreview = function () {
		clearTimeout(FX.previewTimer);
		stop(false, true);
		FX.previewing = false;
		FX.key = null;
		setTimeout(check, 900);
	};
	FX.palettes = PALETTES;
	FX.refresh = refreshConfig;

	function init() {
		if (FX.started || !window.frappe || !frappe.boot || !frappe.session || frappe.session.user === "Guest") return;
		FX.started = true;
		FX.cfg = frappe.boot.lau_effects || { enabled: 0 };
		setInterval(check, 700);
		document.addEventListener("visibilitychange", () => {
			if (!FX.cfg || !FX.cfg.pause_hidden || FX.previewing) return;
			FX.anims.forEach((a) => {
				try { document.hidden ? a.pause() : a.play(); } catch (e) {}
			});
		});
		let rt;
		window.addEventListener("resize", () => {
			clearTimeout(rt);
			rt = setTimeout(() => {
				if (FX.container && !FX.previewing) {
					FX.key = null;
					check();
				}
			}, 400);
		});
		if (frappe.realtime && frappe.realtime.on) {
			frappe.realtime.on("lau_effects_changed", () => setTimeout(refreshConfig, 300 + Math.random() * 1500));
		}
		check();
	}

	$(document).on("app_ready", init);
	$(function () {
		setTimeout(init, 1200);
	});
})();
