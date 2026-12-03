import type {
	SpineModelConfig,
	SpineModelOption,
	SpinePoseConfig,
} from "@/types/pioConfig";

type Model = SpineModelOption & { atlasPath: string };

type TrackEntry = {
	listener?: { start?: () => void };
};

type Player = {
	animationState: {
		data: { defaultMix: number };
		setAnimation(track: number, animation: string, loop: boolean): TrackEntry;
		addAnimation(
			track: number,
			animation: string,
			loop: boolean,
			delay: number,
		): TrackEntry;
	};
	skeleton: { data: { animations: { name: string; duration: number }[] } };
	play(): void;
	pause(): void;
	dispose(): void;
};

type Downloader = {
	downloadText(path: string, success: (text: string) => void): void;
	downloadJson(path: string, success: (json: unknown) => void): void;
};

type Runtime = {
	Downloader: new () => Downloader;
	SpinePlayer: new (
		host: HTMLElement,
		config: {
			skeleton: string;
			atlas: string;
			animation?: string;
			viewport?: Model["viewport"];
			alpha: boolean;
			backgroundColor: string;
			premultipliedAlpha: boolean;
			showControls: boolean;
			downloader: Downloader;
			success: (player: Player) => void;
			error: (player: Player, reason: string) => void;
		},
	) => Player;
};

type WidgetConfig = {
	models: Model[];
	defaultModelId: string;
	interactive: NonNullable<SpineModelConfig["interactive"]>;
	responsive: NonNullable<SpineModelConfig["responsive"]>;
	cssPath: string;
	jsPath: string;
};

type Load = {
	model: Model;
	host: HTMLDivElement;
	downloads: AbortController;
	player?: Player;
};
type Action = {
	type: "expression" | "pose";
	targetPose?: SpinePoseConfig;
	timer?: number;
};
type Session = Load & {
	player: Player;
	animations: Map<string, number>;
	idles: string[];
	poses: SpinePoseConfig[];
	pose?: SpinePoseConfig;
	action?: Action;
};

const browser = window as Window & {
	spine?: Runtime;
	showModelMessage?: (
		message: string,
		options: { containerId: string; displayTime: number },
	) => void;
	clearModelMessage?: () => void;
};
const modelPreference = "firefly:spine-model";
let runtimePromise: Promise<Runtime> | undefined;

function loadRuntime({ cssPath, jsPath }: WidgetConfig): Promise<Runtime> {
	if (!document.head.querySelector("[data-spine-player-style]")) {
		const css = document.createElement("link");
		css.rel = "stylesheet";
		css.href = cssPath;
		css.dataset.spinePlayerStyle = "";
		document.head.append(css);
	}
	if (browser.spine?.SpinePlayer) return Promise.resolve(browser.spine);

	runtimePromise ??= new Promise<Runtime>((resolve, reject) => {
		const script = document.createElement("script");
		script.src = jsPath;
		script.onload = () => {
			if (browser.spine?.SpinePlayer) resolve(browser.spine);
			else reject(new Error("Spine player is unavailable"));
		};
		script.onerror = () => {
			script.remove();
			reject(new Error("Failed to load Spine player"));
		};
		document.head.append(script);
	}).catch((error: unknown) => {
		runtimePromise = undefined;
		throw error;
	});
	return runtimePromise;
}

function dispose(load?: Load): void {
	if (!load) return;
	load.downloads.abort();
	try {
		load.player?.dispose();
	} catch (error) {
		console.warn("Failed to dispose Spine player", error);
	} finally {
		load.host.remove();
	}
}

function createDownloader(
	runtime: Runtime,
	signal: AbortSignal,
	onError: (error: unknown) => void,
): Downloader {
	const downloader = new runtime.Downloader();
	// The bundled runtime treats XHR status 0 as successful. Fetch distinguishes
	// canceled or failed requests before the runtime attempts to parse a body.
	function read<T>(
		path: string,
		decode: (response: Response) => Promise<T>,
		success: (value: T) => void,
	) {
		void fetch(path, { signal })
			.then((response) => {
				if (!response.ok) throw new Error(`${response.status}: ${path}`);
				return decode(response);
			})
			.then((value) => {
				if (!signal.aborted) success(value);
			})
			.catch((error: unknown) => {
				if (!signal.aborted) onError(error);
			});
	}
	downloader.downloadText = (path, success) =>
		read(path, (response) => response.text(), success);
	downloader.downloadJson = (path, success) =>
		read<unknown>(path, (response) => response.json(), success);
	return downloader;
}

function pick(options: string[]): string | undefined {
	return options[Math.floor(Math.random() * options.length)];
}

function connect(root: HTMLElement): (() => void) | undefined {
	const stageElement = root.querySelector<HTMLElement>("[data-spine-stage]");
	const modelSelect =
		root.querySelector<HTMLSelectElement>("[data-spine-model]");
	const poseSelect = root.querySelector<HTMLSelectElement>("[data-spine-pose]");
	const poseField = root.querySelector<HTMLElement>("[data-spine-pose-field]");
	const statusElement = root.querySelector<HTMLElement>("[data-spine-status]");
	const retryButton =
		root.querySelector<HTMLButtonElement>("[data-spine-retry]");
	const options = root.querySelector<HTMLElement>("[data-spine-options]");
	if (
		!root.dataset.spineConfig ||
		!stageElement ||
		!statusElement ||
		!retryButton
	)
		return;
	const stage = stageElement;
	const status = statusElement;
	const retry = retryButton;

	const config: WidgetConfig = JSON.parse(root.dataset.spineConfig);
	const defaultModel =
		config.models.find(({ id }) => id === config.defaultModelId) ??
		config.models[0];
	if (!defaultModel) return;

	const listeners = new AbortController();
	const { signal } = listeners;
	const mobile = config.responsive.hideOnMobile
		? window.matchMedia(
				`(max-width: ${config.responsive.mobileBreakpoint ?? 768}px)`,
			)
		: undefined;
	let current: Session | undefined;
	let pending: Load | undefined;
	let requested: Model | undefined;
	let failed: Model | undefined;
	let request = 0;
	let idleTimer: number | undefined;
	let preferredId: string | null = null;
	try {
		preferredId = localStorage.getItem(modelPreference);
	} catch {
		// The model selector also works when browser storage is unavailable.
	}
	const preferredModel =
		config.models.find(({ id }) => id === preferredId) ?? defaultModel;

	function updatePoseControl(): void {
		if (!poseSelect || !poseField) return;
		poseField.hidden = (current?.poses.length ?? 0) < 2;
		poseSelect.disabled =
			Boolean(requested) || current?.action?.type === "pose";
		const pose = current?.action?.targetPose ?? current?.pose;
		if (pose) poseSelect.value = pose.id;
	}

	function clearAction(session?: Session): void {
		window.clearTimeout(session?.action?.timer);
		if (session) session.action = undefined;
	}

	function scheduleIdle(): void {
		window.clearInterval(idleTimer);
		const session = current;
		if (
			!session ||
			root.hidden ||
			config.interactive.enabled === false ||
			session.idles.length < 2
		)
			return;
		idleTimer = window.setInterval(() => {
			if (session.action || requested) return;
			const idle = pick(session.idles);
			if (idle) session.player.animationState.setAnimation(0, idle, true);
		}, config.interactive.idleInterval ?? 8000);
	}

	function cancelLoad(): void {
		const previous = pending;
		pending = undefined;
		dispose(previous);
	}

	function loadingFailed(model: Model, reason: unknown): void {
		cancelLoad();
		requested = undefined;
		failed = model;
		console.warn("Failed to load Spine model", model.id, reason);
		stage.removeAttribute("aria-busy");
		if (modelSelect) modelSelect.value = (current?.model ?? model).id;
		status.textContent = `无法加载${model.label}。`;
		retry.hidden = false;
		if (options) options.hidden = false;
		updatePoseControl();
	}

	function activate(load: Load, player: Player): void {
		if (pending !== load || signal.aborted) return;
		const animations = new Map(
			player.skeleton.data.animations.map(({ name, duration }) => [
				name,
				duration,
			]),
		);
		const poses =
			load.model.poses?.filter(({ idle }) => animations.has(idle)) ?? [];
		const pose =
			poses.find(({ id }) => id === load.model.defaultPose) ?? poses[0];
		const idles = (load.model.idleAnimations ?? []).filter((name) =>
			animations.has(name),
		);
		const idle =
			pose?.idle ??
			(animations.has("idle")
				? "idle"
				: (idles[0] ?? animations.keys().next().value));
		if (!idle) {
			loadingFailed(load.model, "No animations found");
			return;
		}

		player.animationState.data.defaultMix = 0;
		player.animationState.setAnimation(0, idle, true);
		clearAction(current);
		dispose(current);
		current = { ...load, player, animations, pose, poses, idles };
		pending = undefined;
		requested = undefined;
		if (root.hidden) player.pause();
		else player.play();
		load.host.style.visibility = "";
		if (modelSelect) modelSelect.value = load.model.id;
		poseSelect?.replaceChildren(
			...poses.map(({ label, id }) => new Option(label, id)),
		);
		updatePoseControl();
		stage.removeAttribute("aria-busy");
		status.textContent = "";
		browser.clearModelMessage?.();
		window.spinePlayerInstance = player;
		window.spineModelInitialized = true;
		try {
			localStorage.setItem(modelPreference, load.model.id);
		} catch {
			// The selected model is still active in this page.
		}
		scheduleIdle();
	}

	async function switchModel(model: Model): Promise<void> {
		if (requested?.id === model.id) return;
		const revision = ++request;
		cancelLoad();
		failed = undefined;
		retry.hidden = true;
		if (modelSelect) modelSelect.value = model.id;
		if (current?.model.id === model.id) {
			requested = undefined;
			stage.removeAttribute("aria-busy");
			status.textContent = "";
			updatePoseControl();
			return;
		}

		requested = model;
		stage.setAttribute("aria-busy", "true");
		status.textContent = `正在加载${model.label}…`;
		updatePoseControl();
		try {
			const runtime = await loadRuntime(config);
			if (signal.aborted || revision !== request) return;
			const host = document.createElement("div");
			Object.assign(host.style, {
				position: "absolute",
				inset: "0",
				visibility: "hidden",
				transform: `translate(${model.x ?? 0}px, ${model.y ?? 0}px) scale(${model.scale ?? 1})`,
			});
			stage.append(host);
			const load: Load = { model, host, downloads: new AbortController() };
			pending = load;
			const fail = (reason: unknown) =>
				queueMicrotask(() => {
					if (pending === load) loadingFailed(model, reason);
				});
			const pose =
				model.poses?.find(({ id }) => id === model.defaultPose) ??
				model.poses?.[0];
			load.player = new runtime.SpinePlayer(host, {
				skeleton: model.path,
				atlas: model.atlasPath,
				animation:
					model.viewportAnimation ?? pose?.idle ?? model.idleAnimations?.[0],
				viewport: model.viewport,
				alpha: true,
				backgroundColor: "#00000000",
				premultipliedAlpha: false,
				showControls: false,
				downloader: createDownloader(runtime, load.downloads.signal, fail),
				success: (player) => queueMicrotask(() => activate(load, player)),
				error: (_player, reason) => fail(reason),
			});
		} catch (error) {
			if (!signal.aborted && revision === request) loadingFailed(model, error);
		}
	}

	function playAction(
		session: Session,
		animation: string,
		pose?: SpinePoseConfig,
	): void {
		clearAction(session);
		const idle = (pose ?? session.pose)?.idle ?? pick(session.idles) ?? "idle";
		const state = session.player.animationState;
		const action: Action = {
			type: pose ? "pose" : "expression",
			targetPose: pose,
		};
		session.action = action;
		state.setAnimation(0, animation, false);
		const finish = () => {
			if (current !== session || session.action !== action) return;
			clearAction(session);
			if (pose) session.pose = pose;
			updatePoseControl();
		};
		const duration = session.animations.get(animation) ?? 0;
		const hold = !pose
			? (session.model.clickPlaybackMs ?? (duration === 0 ? 2000 : undefined))
			: undefined;
		const next = session.animations.has(idle)
			? idle
			: session.animations.keys().next().value;
		if (hold !== undefined || !next) {
			action.timer = window.setTimeout(
				() => {
					if (next) state.setAnimation(0, next, true);
					finish();
				},
				hold ?? duration * 1000,
			);
		} else {
			const entry = state.addAnimation(0, next, true, 0);
			entry.listener = { start: finish };
		}
		updatePoseControl();
	}

	modelSelect?.addEventListener(
		"change",
		() => {
			const model = config.models.find(({ id }) => id === modelSelect.value);
			if (model) void switchModel(model);
		},
		{ signal },
	);
	poseSelect?.addEventListener(
		"change",
		() => {
			const session = current;
			const pose = session?.poses.find(({ id }) => id === poseSelect.value);
			if (
				!session ||
				!pose ||
				requested ||
				session.action?.type === "pose" ||
				pose === session.pose
			)
				return;
			const transition = session.model.transitions?.find(
				({ from, to, animation }) =>
					from === session.pose?.id &&
					to === pose.id &&
					session.animations.has(animation),
			);
			if (transition) playAction(session, transition.animation, pose);
			else {
				clearAction(session);
				session.pose = pose;
				session.player.animationState.setAnimation(0, pose.idle, true);
				updatePoseControl();
			}
		},
		{ signal },
	);
	stage.addEventListener(
		"click",
		(event) => {
			const session = current;
			if (
				!(event.target instanceof HTMLCanvasElement) ||
				!session ||
				requested ||
				session.action ||
				config.interactive.enabled === false
			)
				return;
			const expressions =
				session.pose?.expressions ?? session.model.clickAnimations ?? [];
			const animation = pick(
				expressions.filter((name) => session.animations.has(name)),
			);
			if (animation) playAction(session, animation);
			const message = pick(session.model.clickMessages ?? []);
			if (message)
				browser.showModelMessage?.(message, {
					containerId: root.id,
					displayTime: config.interactive.messageDisplayTime ?? 3000,
				});
		},
		{ signal },
	);
	retry.addEventListener(
		"click",
		() => {
			if (failed) void switchModel(failed);
		},
		{ signal },
	);
	if (options) {
		const openOptions = (event: Event) => {
			event.preventDefault();
			options.hidden = false;
			(modelSelect ?? poseSelect)?.focus();
		};
		stage.addEventListener("contextmenu", openOptions, { signal });
		stage.addEventListener(
			"keydown",
			(event) => {
				if (
					event.key === "ContextMenu" ||
					(event.shiftKey && event.key === "F10")
				)
					openOptions(event);
			},
			{ signal },
		);
		options.addEventListener(
			"keydown",
			(event) => {
				if (event.key !== "Escape") return;
				options.hidden = true;
				stage.focus();
			},
			{ signal },
		);
		document.addEventListener(
			"pointerdown",
			(event) => {
				if (event.target instanceof Node && !options.contains(event.target))
					options.hidden = true;
			},
			{ signal },
		);
	}

	function updateVisibility(): void {
		root.hidden = mobile?.matches ?? false;
		if (root.hidden) current?.player.pause();
		else if (current) current.player.play();
		else if (!requested && !failed) void switchModel(preferredModel);
		scheduleIdle();
	}
	mobile?.addEventListener("change", updateVisibility, { signal });
	updateVisibility();

	return () => {
		listeners.abort();
		window.clearInterval(idleTimer);
		clearAction(current);
		cancelLoad();
		if (current && window.spinePlayerInstance === current.player) {
			browser.clearModelMessage?.();
			window.spinePlayerInstance = null;
			window.spineModelInitialized = false;
		}
		dispose(current);
	};
}

class SpineMascot extends HTMLElement {
	#disconnect?: () => void;

	connectedCallback() {
		this.#disconnect ??= connect(this);
	}

	disconnectedCallback() {
		this.#disconnect?.();
		this.#disconnect = undefined;
	}
}

if (!customElements.get("spine-mascot"))
	customElements.define("spine-mascot", SpineMascot);
