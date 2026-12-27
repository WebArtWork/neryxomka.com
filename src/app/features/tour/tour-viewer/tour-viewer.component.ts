import {
	Component,
	DestroyRef,
	ElementRef,
	afterNextRender,
	computed,
	effect,
	inject,
	input,
	model,
	signal,
	untracked,
	viewChild,
} from '@angular/core';
import { ButtonModule } from '@wawjs/ngx-prime/button';
import { TranslateDirective } from '@wawjs/ngx-translate';
import {
	CircleGeometry,
	DoubleSide,
	Group,
	Mesh,
	MeshBasicMaterial,
	PerspectiveCamera,
	Raycaster,
	SRGBColorSpace,
	Scene,
	Shape,
	ShapeGeometry,
	SphereGeometry,
	TextureLoader,
	Vector2,
	Vector3,
	WebGLRenderer,
	type Material,
} from 'three';
import { TourLink, TourScene, normalizeYaw } from '../tour.interface';

const MIN_FOV = 30;
const MAX_FOV = 90;
const DEFAULT_FOV = 75;
const MAX_LAT = 85;
/** arrows lie on the "floor": distance from the camera and depth below it */
const ARROW_DISTANCE = 3.2;
const ARROW_DEPTH = 1.2;
/** pointer travel after which a press is a drag, not a click */
const CLICK_TOLERANCE = 6;

/**
 * A 360° panorama viewer (equirectangular photos on the inside of a sphere), ported from the virtual
 * tour of demchukdenys.com: drag to look around with inertia, pinch or Ctrl+wheel to zoom, arrows on the
 * floor lead to other scenes, thumbnails below. `editing` shows a crosshair; `yaw` is where the centre of
 * the view points, for placing arrows.
 */
@Component({
	selector: 'app-tour-viewer',
	imports: [ButtonModule, TranslateDirective],
	templateUrl: './tour-viewer.component.html',
	styleUrl: './tour-viewer.component.scss',
})
export class TourViewerComponent {
	readonly scenes = input<TourScene[]>([]);
	/** id of the scene on screen (two-way) */
	readonly active = model<string | null>(null);
	readonly editing = input(false);

	/** where the centre of the view points, degrees 0..359 */
	readonly yaw = signal(0);
	readonly loading = signal(false);
	readonly loadError = signal(false);
	readonly interacted = signal(false);
	readonly ctrlHint = signal(false);
	readonly isFullscreen = signal(false);
	readonly canFullscreen = signal(false);
	readonly hovered = signal<{ title: string; x: number; y: number } | null>(null);

	readonly index = computed(() => {
		const list = this.scenes();
		const i = list.findIndex((scene) => scene.id === this.active());
		return i < 0 ? 0 : i;
	});
	readonly current = computed<TourScene | null>(() => this.scenes()[this.index()] ?? null);

	private readonly _shell = viewChild.required<ElementRef<HTMLDivElement>>('shell');
	private readonly _view = viewChild.required<ElementRef<HTMLDivElement>>('view');

	private _camera?: PerspectiveCamera;
	private _renderer?: WebGLRenderer;
	private _material?: MeshBasicMaterial;
	private _arrows?: Group;
	private _arrowShape?: ShapeGeometry;
	private _arrowHit?: CircleGeometry;
	private _hitMaterial?: MeshBasicMaterial;
	private _resize?: ResizeObserver;
	private _frameId?: number;
	private _hintTimer?: ReturnType<typeof setTimeout>;
	private _loadToken = 0;
	private _loadedSrc = '';
	private _needsRender = true;
	private _hoveredLink?: TourLink;
	private _startLon = 0;

	private _lon = 0;
	private _lat = 0;
	private _fov = DEFAULT_FOV;
	private _velLon = 0;
	private _velLat = 0;
	private readonly _pointers = new Map<number, { x: number; y: number }>();
	private _dragLast?: { x: number; y: number; time: number };
	private _pinch?: { distance: number; fov: number };
	private _press?: { x: number; y: number };

	constructor() {
		const destroy = inject(DestroyRef);

		afterNextRender(() => {
			this.canFullscreen.set(!!document.fullscreenEnabled);
			this._view().nativeElement.addEventListener('wheel', this._onWheel, { passive: false });
			document.addEventListener('fullscreenchange', this._onFullscreen);
			this._init();
			this._load(true);
		});

		// a new scene or new photo: load it; changed arrows: redraw them
		effect(() => {
			const scene = this.current();
			untracked(() => {
				if (!this._renderer) return;
				if ((scene?.src ?? '') !== this._loadedSrc) this._load(false);
				else {
					// back to the photo on screen: another one still loading must not replace it
					this._loadToken++;
					this._startLon = 0;
					this.loading.set(false);
					this.loadError.set(false);
					this._syncArrows();
				}
			});
		});

		destroy.onDestroy(() => {
			if (this._frameId !== undefined) cancelAnimationFrame(this._frameId);
			clearTimeout(this._hintTimer);
			this._view().nativeElement.removeEventListener('wheel', this._onWheel);
			document.removeEventListener('fullscreenchange', this._onFullscreen);
			this._resize?.disconnect();
			this._clearArrows();
			this._arrowShape?.dispose();
			this._arrowHit?.dispose();
			this._hitMaterial?.dispose();
			this._material?.map?.dispose();
			this._material?.dispose();
			this._renderer?.dispose();
		});
	}

	// ------------------------------------------------------------------ public

	select(index: number, startLon = 0): void {
		const list = this.scenes();
		if (!list.length) return;
		const next = ((index % list.length) + list.length) % list.length;
		this._startLon = startLon;
		this.active.set(list[next].id);
	}

	/** Turns the view to a direction (the editor uses it to show an arrow). */
	lookAt(yaw: number): void {
		this._lon = yaw;
		this._lat = -15;
		this._velLon = this._velLat = 0;
		this._needsRender = true;
	}

	zoom(delta: number): void {
		this._setFov(this._fov + delta);
	}

	retry(): void {
		this._loadedSrc = '';
		this._load(false);
	}

	toggleFullscreen(): void {
		if (document.fullscreenElement) void document.exitFullscreen();
		else void this._shell().nativeElement.requestFullscreen();
	}

	title(id: string): string {
		return this.scenes().find((scene) => scene.id === id)?.title ?? id;
	}

	// ------------------------------------------------------------------ pointer and keys

	onPointerDown(event: PointerEvent): void {
		if (event.pointerType === 'mouse' && event.button !== 0) return;
		(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
		this._pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
		this._press = this._pointers.size === 1 ? { x: event.clientX, y: event.clientY } : undefined;
		this._velLon = this._velLat = 0;
		this.interacted.set(true);
		this._resetGesture();
	}

	onPointerMove(event: PointerEvent): void {
		if (!this._pointers.has(event.pointerId)) {
			if (event.pointerType === 'mouse') this._updateHover(event);
			return;
		}
		this._pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

		if (this._pinch) {
			const distance = this._pinchDistance();
			if (distance > 0) this._setFov((this._pinch.fov * this._pinch.distance) / distance);
			return;
		}
		if (!this._dragLast) return;
		if (this._press && Math.hypot(event.clientX - this._press.x, event.clientY - this._press.y) > CLICK_TOLERANCE) {
			this._press = undefined;
			this._setHovered(undefined);
		}

		// the point under the pointer moves with it
		const perPixel = this._fov / (this._view().nativeElement.clientHeight || 1);
		const dx = (event.clientX - this._dragLast.x) * perPixel;
		const dy = (event.clientY - this._dragLast.y) * perPixel;
		const now = performance.now();
		const dt = Math.max(now - this._dragLast.time, 1);
		this._lon -= dx;
		this._lat = this._clampLat(this._lat + dy);
		this._velLon = (-dx / dt) * 16;
		this._velLat = (dy / dt) * 16;
		this._dragLast = { x: event.clientX, y: event.clientY, time: now };
		this._needsRender = true;
	}

	onPointerUp(event: PointerEvent): void {
		if (!this._pointers.delete(event.pointerId)) return;
		if (this._dragLast && performance.now() - this._dragLast.time > 80) this._velLon = this._velLat = 0;
		if (event.type === 'pointerup' && this._press && !this._pointers.size) {
			const link = this._linkAt(event.clientX, event.clientY);
			if (link) this._follow(link);
		}
		this._press = undefined;
		this._resetGesture();
	}

	onPointerLeave(): void {
		if (!this._pointers.size) this._setHovered(undefined);
	}

	onKeydown(event: KeyboardEvent): void {
		const step = 5;
		switch (event.key) {
			case 'ArrowLeft':
				this._lon -= step;
				break;
			case 'ArrowRight':
				this._lon += step;
				break;
			case 'ArrowUp':
				this._lat = this._clampLat(this._lat + step);
				break;
			case 'ArrowDown':
				this._lat = this._clampLat(this._lat - step);
				break;
			case '+':
			case '=':
				this.zoom(-10);
				break;
			case '-':
				this.zoom(10);
				break;
			case 'PageUp':
				this.select(this.index() - 1);
				break;
			case 'PageDown':
				this.select(this.index() + 1);
				break;
			default:
				return;
		}
		event.preventDefault();
		this.interacted.set(true);
		this._needsRender = true;
	}

	/** The wheel zooms only with Ctrl or in fullscreen, so the page still scrolls. */
	private readonly _onWheel = (event: WheelEvent) => {
		if (!event.ctrlKey && !this.isFullscreen()) {
			this.ctrlHint.set(true);
			clearTimeout(this._hintTimer);
			this._hintTimer = setTimeout(() => this.ctrlHint.set(false), 1500);
			return;
		}
		event.preventDefault();
		this.ctrlHint.set(false);
		this._setFov(this._fov + event.deltaY * 0.05);
	};

	private readonly _onFullscreen = () =>
		this.isFullscreen.set(document.fullscreenElement === this._shell().nativeElement);

	// ------------------------------------------------------------------ internals

	private _follow(link: TourLink): void {
		const list = this.scenes();
		const index = list.findIndex((scene) => scene.id === link.to);
		if (index < 0) return;
		// face the way we walked: opposite the arrow that leads back, else the same direction
		const from = this.current()?.id;
		const back = list[index].links.find((l) => l.to === from);
		this._setHovered(undefined);
		this.select(index, back ? back.yaw + 180 : link.yaw);
	}

	private _resetGesture(): void {
		const points = [...this._pointers.values()];
		this._pinch = points.length >= 2 ? { distance: this._pinchDistance(), fov: this._fov } : undefined;
		this._dragLast = points.length === 1 ? { ...points[0], time: performance.now() } : undefined;
	}

	private _pinchDistance(): number {
		const [a, b] = [...this._pointers.values()];
		return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
	}

	private _clampLat(lat: number): number {
		return Math.max(-MAX_LAT, Math.min(MAX_LAT, lat));
	}

	private _setFov(fov: number): void {
		this._fov = Math.max(MIN_FOV, Math.min(MAX_FOV, fov));
		if (this._camera) {
			this._camera.fov = this._fov;
			this._camera.updateProjectionMatrix();
		}
		this._needsRender = true;
	}

	/** lon 0 looks at the centre of the equirectangular photo, a positive lon turns right */
	private _theta(lon: number): number {
		return ((-90 - lon) * Math.PI) / 180;
	}

	private _linkAt(clientX: number, clientY: number): TourLink | undefined {
		if (!this._camera || !this._arrows) return undefined;
		const rect = this._view().nativeElement.getBoundingClientRect();
		const pointer = new Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
		const raycaster = new Raycaster();
		raycaster.setFromCamera(pointer, this._camera);
		const hit = raycaster.intersectObjects(this._arrows.children, true)[0];
		return hit?.object.userData['link'] as TourLink | undefined;
	}

	private _updateHover(event: PointerEvent): void {
		const link = this._linkAt(event.clientX, event.clientY);
		this._setHovered(link);
		if (link) {
			const rect = this._view().nativeElement.getBoundingClientRect();
			this.hovered.set({ title: this.title(link.to), x: event.clientX - rect.left, y: event.clientY - rect.top });
		}
	}

	private _setHovered(link: TourLink | undefined): void {
		if (link === this._hoveredLink) return;
		this._hoveredLink = link;
		if (!link) this.hovered.set(null);
		this._view().nativeElement.style.cursor = link ? 'pointer' : '';
		for (const arrow of this._arrows?.children ?? []) {
			const on = arrow.userData['link'] === link;
			arrow.scale.setScalar(on ? 1.15 : 1);
			const fill = arrow.getObjectByName('fill') as Mesh | undefined;
			if (fill) (fill.material as MeshBasicMaterial).opacity = on ? 1 : 0.85;
		}
		this._needsRender = true;
	}

	private _clearArrows(): void {
		if (!this._arrows) return;
		for (const arrow of [...this._arrows.children]) {
			arrow.traverse((child) => {
				const material = (child as Mesh).material as Material | undefined;
				if (material && material !== this._hitMaterial) material.dispose();
			});
			this._arrows.remove(arrow);
		}
		this._hoveredLink = undefined;
		this.hovered.set(null);
	}

	/** Chevrons on the "floor" of the current panorama, one per link. */
	private _syncArrows(): void {
		if (!this._arrows || !this._arrowShape || !this._arrowHit || !this._hitMaterial) return;
		this._clearArrows();
		const ids = new Set(this.scenes().map((scene) => scene.id));

		for (const link of this.current()?.links ?? []) {
			if (!ids.has(link.to)) continue;
			const arrow = new Group();
			arrow.userData['link'] = link;
			arrow.rotation.y = this._theta(link.yaw) + Math.PI;

			const pivot = new Group();
			pivot.position.set(0, -ARROW_DEPTH, -ARROW_DISTANCE);
			arrow.add(pivot);

			const shadow = new Mesh(
				this._arrowShape,
				new MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthTest: false, side: DoubleSide }),
			);
			shadow.position.set(0, -0.01, 0.04);
			shadow.scale.setScalar(1.12);
			shadow.renderOrder = 1;

			const fill = new Mesh(
				this._arrowShape,
				new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthTest: false, side: DoubleSide }),
			);
			fill.name = 'fill';
			fill.renderOrder = 2;

			const hit = new Mesh(this._arrowHit, this._hitMaterial);
			for (const mesh of [shadow, fill, hit]) {
				mesh.userData['link'] = link;
				pivot.add(mesh);
			}
			this._arrows.add(arrow);
		}
		this._needsRender = true;
	}

	private _init(): void {
		const host = this._view().nativeElement;
		const scene = new Scene();
		const camera = new PerspectiveCamera(this._fov, Math.max(1, host.clientWidth) / Math.max(1, host.clientHeight), 0.1, 1100);
		const renderer = new WebGLRenderer({ antialias: true });
		renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
		renderer.setSize(Math.max(1, host.clientWidth), Math.max(1, host.clientHeight));
		renderer.outputColorSpace = SRGBColorSpace;
		renderer.domElement.style.display = 'block';
		host.appendChild(renderer.domElement);

		// the camera sits in the centre of the sphere, the photo is mirrored onto its inside
		const sphere = new SphereGeometry(500, 60, 40);
		sphere.scale(-1, 1, 1);
		const material = new MeshBasicMaterial({ color: 0x1a1a1a });
		scene.add(new Mesh(sphere, material));

		// a chevron in the XY plane pointing to +Y; turned flat it lies on the floor pointing to -Z
		const chevron = new Shape();
		chevron.moveTo(0, 0.35);
		chevron.lineTo(0.45, -0.1);
		chevron.lineTo(0.45, -0.3);
		chevron.lineTo(0, 0.1);
		chevron.lineTo(-0.45, -0.3);
		chevron.lineTo(-0.45, -0.1);
		chevron.closePath();
		this._arrowShape = new ShapeGeometry(chevron);
		this._arrowShape.rotateX(-Math.PI / 2);
		this._arrowHit = new CircleGeometry(0.6, 24);
		this._arrowHit.rotateX(-Math.PI / 2);
		this._hitMaterial = new MeshBasicMaterial({ transparent: true, opacity: 0, depthTest: false, depthWrite: false, side: DoubleSide });

		this._arrows = new Group();
		scene.add(this._arrows);
		this._camera = camera;
		this._renderer = renderer;
		this._material = material;

		this._resize = new ResizeObserver(() => {
			const w = host.clientWidth;
			const h = host.clientHeight;
			if (!w || !h) return;
			camera.aspect = w / h;
			camera.updateProjectionMatrix();
			renderer.setSize(w, h);
			this._needsRender = true;
		});
		this._resize.observe(host);

		const target = new Vector3();
		const animate = () => {
			this._frameId = requestAnimationFrame(animate);
			if (!this._dragLast && !this._pinch && (Math.abs(this._velLon) > 0.01 || Math.abs(this._velLat) > 0.01)) {
				this._lon += this._velLon;
				this._lat = this._clampLat(this._lat + this._velLat);
				this._velLon *= 0.92;
				this._velLat *= 0.92;
				this._needsRender = true;
			}
			if (!this._needsRender) return;
			this._needsRender = false;
			const yaw = normalizeYaw(this._lon);
			if (yaw !== this.yaw()) this.yaw.set(yaw);
			target.setFromSphericalCoords(1, ((90 - this._lat) * Math.PI) / 180, this._theta(this._lon));
			camera.lookAt(target);
			renderer.render(scene, camera);
		};
		animate();
	}

	private async _load(first: boolean): Promise<void> {
		const scene = this.current();
		if (!this._material || !this._renderer) return;
		const token = ++this._loadToken;
		const startLon = first ? 0 : this._startLon;
		this._startLon = 0;

		if (!scene) {
			this._material.map?.dispose();
			this._material.map = null;
			this._material.color.set(0x1a1a1a);
			this._material.needsUpdate = true;
			this._loadedSrc = '';
			this._clearArrows();
			this._needsRender = true;
			return;
		}

		this.loading.set(true);
		this.loadError.set(false);
		try {
			const loader = new TextureLoader();
			loader.setCrossOrigin('anonymous');
			const texture = await loader.loadAsync(scene.src);
			if (token !== this._loadToken) {
				texture.dispose();
				return;
			}
			texture.colorSpace = SRGBColorSpace;
			texture.anisotropy = this._renderer.capabilities.getMaxAnisotropy();
			// big panoramas take a lot of video memory: never keep the previous one
			this._material.map?.dispose();
			this._material.map = texture;
			this._material.color.set(0xffffff);
			this._material.needsUpdate = true;
			this._loadedSrc = scene.src;

			this._lon = startLon;
			this._lat = 0;
			this._velLon = this._velLat = 0;
			this._setFov(DEFAULT_FOV);
			this._syncArrows();
		} catch {
			if (token === this._loadToken) this.loadError.set(true);
		} finally {
			if (token === this._loadToken) this.loading.set(false);
		}
	}
}
