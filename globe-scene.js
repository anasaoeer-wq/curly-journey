/**
 * globe-scene.js
 * إعداد مشهد Three.js، الكرة الأرضية، أدوات التحكم والتفاعل مع سطح الكرة.
 */
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { CONFIG } from "./config.js";

export class GlobeScene {
  constructor(container) {
    this.container = container;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(CONFIG.COLORS.background);

    const width = Math.max(container.clientWidth, 1);
    const height = Math.max(container.clientHeight, 1);
    this.camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 1000);
    this.camera.position.set(
      CONFIG.CAMERA_INITIAL_POS.x,
      CONFIG.CAMERA_INITIAL_POS.y,
      CONFIG.CAMERA_INITIAL_POS.z
    );

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.domElement.style.display = "block";
    this.renderer.domElement.style.width = "100%";
    this.renderer.domElement.style.height = "100%";
    this.renderer.domElement.style.cursor = "grab";
    this.container.appendChild(this.renderer.domElement);

    this.globeGroup = new THREE.Group();
    this.scene.add(this.globeGroup);

    this._addLights();
    this._createGlobe();
    this._createCloudLayer();

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = CONFIG.DAMPING;
    this.controls.minDistance = CONFIG.CAMERA_MIN_DISTANCE;
    this.controls.maxDistance = CONFIG.CAMERA_MAX_DISTANCE;
    this.controls.autoRotate = true;
    this.controls.autoRotateSpeed = CONFIG.AUTO_ROTATE_SPEED;
    this.controls.enablePan = false;
    this.controls.update();

    this.borderGroup = new THREE.Group();
    this.highlightGroup = new THREE.Group();
    this.globeGroup.add(this.borderGroup, this.highlightGroup);

    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.pointerDown = null;
    this.lastHover = null;

    this._onPointerMove = this._onPointerMove.bind(this);
    this._onPointerDown = this._onPointerDown.bind(this);
    this._onPointerUp = this._onPointerUp.bind(this);
    this._onPointerLeave = this._onPointerLeave.bind(this);
    this._onResize = this._onResize.bind(this);

    this.renderer.domElement.addEventListener("pointermove", this._onPointerMove);
    this.renderer.domElement.addEventListener("pointerdown", this._onPointerDown);
    this.renderer.domElement.addEventListener("pointerup", this._onPointerUp);
    this.renderer.domElement.addEventListener("pointerleave", this._onPointerLeave);
    window.addEventListener("resize", this._onResize);

    this._animate = this._animate.bind(this);
    this.animationFrame = requestAnimationFrame(this._animate);
  }

  _addLights() {
    this.scene.add(new THREE.HemisphereLight(0xdcecff, 0x17243a, 1.25));

    const ambient = new THREE.AmbientLight(0xffffff, 0.55);
    this.scene.add(ambient);

    const sunlight = new THREE.DirectionalLight(0xffffff, 2.0);
    sunlight.position.set(8, 5, 10);
    this.scene.add(sunlight);
  }

  _loadTexture(url, { color = false } = {}) {
    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin("anonymous");
    const texture = loader.load(
      url,
      (loaded) => {
        if (color) loaded.colorSpace = THREE.SRGBColorSpace;
      },
      undefined,
      (error) => console.warn("تعذّر تحميل نسيج الكرة الأرضية:", url, error)
    );
    if (color) texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }

  _createGlobe() {
    const geometry = new THREE.SphereGeometry(
      CONFIG.GLOBE_RADIUS,
      CONFIG.GLOBE_SEGMENTS,
      CONFIG.GLOBE_SEGMENTS
    );

    const material = new THREE.MeshPhongMaterial({
      color: 0x8eaccb,
      shininess: 22,
      specular: new THREE.Color(0x33445c),
      map: this._loadTexture(CONFIG.TEXTURES.day, { color: true }),
      bumpMap: this._loadTexture(CONFIG.TEXTURES.bump),
      bumpScale: 0.075,
      specularMap: this._loadTexture(CONFIG.TEXTURES.specular),
    });

    this.globeMesh = new THREE.Mesh(geometry, material);
    this.globeGroup.add(this.globeMesh);
  }

  _createCloudLayer() {
    const geometry = new THREE.SphereGeometry(
      CONFIG.GLOBE_RADIUS * 1.003,
      CONFIG.GLOBE_SEGMENTS,
      CONFIG.GLOBE_SEGMENTS
    );
    const material = new THREE.MeshPhongMaterial({
      map: this._loadTexture(CONFIG.TEXTURES.clouds, { color: true }),
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
    });
    this.cloudMesh = new THREE.Mesh(geometry, material);
    this.globeGroup.add(this.cloudMesh);
  }

  _animate() {
    this.animationFrame = requestAnimationFrame(this._animate);
    this.controls.update();
    if (this.cloudMesh) this.cloudMesh.rotation.y += 0.000035;
    this.renderer.render(this.scene, this.camera);
  }

  _onResize() {
    const width = Math.max(this.container.clientWidth, 1);
    const height = Math.max(this.container.clientHeight, 1);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height);
  }

  _getLocation(event) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObject(this.globeMesh, false);
    if (!hits.length) return null;

    const localPoint = this.globeGroup.worldToLocal(hits[0].point.clone());
    const radius = localPoint.length();
    if (!radius) return null;

    const lat = (Math.asin(THREE.MathUtils.clamp(localPoint.y / radius, -1, 1)) * 180) / Math.PI;
    let lon = (Math.atan2(localPoint.z, -localPoint.x) * 180) / Math.PI - 180;
    lon = ((lon + 540) % 360) - 180;

    return { lat, lon, screenX: event.clientX, screenY: event.clientY };
  }

  _emit(name, detail = {}) {
    this.container.dispatchEvent(new CustomEvent(name, { detail }));
  }

  _onPointerMove(event) {
    const location = this._getLocation(event);
    if (!location) {
      if (this.lastHover) this._emit("globe:hover-out");
      this.lastHover = null;
      return;
    }
    this.lastHover = location;
    this._emit("globe:hover", location);
  }

  _onPointerDown(event) {
    if (event.button !== 0) return;
    this.pointerDown = { x: event.clientX, y: event.clientY };
  }

  _onPointerUp(event) {
    if (!this.pointerDown || event.button !== 0) return;
    const distance = Math.hypot(
      event.clientX - this.pointerDown.x,
      event.clientY - this.pointerDown.y
    );
    this.pointerDown = null;
    if (distance > 6) return;

    const location = this._getLocation(event);
    if (location) this._emit("globe:click", location);
  }

  _onPointerLeave() {
    this.lastHover = null;
    this.pointerDown = null;
    this._emit("globe:hover-out");
  }

  setAutoRotate(enabled) {
    this.controls.autoRotate = Boolean(enabled);
  }

  _clearGroup(group) {
    for (const child of [...group.children]) {
      group.remove(child);
      child.geometry?.dispose();
      if (Array.isArray(child.material)) {
        child.material.forEach((material) => material.dispose());
      } else {
        child.material?.dispose();
      }
    }
  }

  clearBorders() {
    this._clearGroup(this.borderGroup);
  }

  clearHighlight() {
    this._clearGroup(this.highlightGroup);
  }

  _addLine(group, points, color, opacity) {
    if (!points || points.length < 2) return;
    const geometry = new THREE.BufferGeometry().setFromPoints(points);
    const material = new THREE.LineBasicMaterial({
      color,
      transparent: opacity < 1,
      opacity,
      depthWrite: false,
    });
    const line = new THREE.Line(geometry, material);
    line.frustumCulled = false;
    line.renderOrder = 3;
    group.add(line);
  }

  addBorderLine(points, color, opacity = 1) {
    this._addLine(this.borderGroup, points, color, opacity);
  }

  addHighlightLine(points, color, opacity = 1) {
    this._addLine(this.highlightGroup, points, color, opacity);
  }
}
