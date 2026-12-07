import * as THREE from '../assets/flight-three.mjs';
import { MINUTE, sunOverEarth } from './solar.mjs';
import { createAircraft } from './flight-aircraft.mjs';

const get = id => document.getElementById('flight-globe-' + id);
const HEIGHT_SCALE = 20 / 6_371_000;

function locationVector({ lat, lon }, height = 0) {
  const latitude = lat * Math.PI / 180;
  const longitude = lon * Math.PI / 180;
  return new THREE.Vector3(Math.cos(latitude) * Math.cos(longitude),
    Math.cos(latitude) * Math.sin(longitude), Math.sin(latitude)).multiplyScalar(1 + height);
}

export async function installFlightGlobe() {
  const dialog = get('dialog');
  const canvas = get('canvas');
  const slider = get('slider');
  const times = get('times');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.002, 40);
  const controls = new THREE.MapControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.12;
  controls.zoomToCursor = true;
  controls.minPolarAngle = 0.05;
  controls.maxPolarAngle = Math.PI * 0.46;
  controls.rotateSpeed = 0.65;
  controls.zoomSpeed = 0.7;
  controls.listenToKeyEvents(canvas);
  const loader = new THREE.TextureLoader();
  const lowMap = await loader.loadAsync(new URL('../assets/sky/earth.webp', import.meta.url).href);
  lowMap.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshPhongMaterial({ map: lowMap, shininess: 2 });
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(1, 192, 128), material));
  // NASA maps use north at the top. Align the texture sphere with the existing lat/lon convention.
  const earth = scene.children[0];
  earth.rotation.x = Math.PI / 2;
  scene.add(new THREE.AmbientLight(0xffffff, 0.22));
  const sunlight = new THREE.DirectionalLight(0xffffff, 1.65);
  scene.add(sunlight);
  const routeGroup = new THREE.Group();
  scene.add(routeGroup);
  const aircraft = createAircraft(THREE);
  scene.add(aircraft);
  const heightLine = new THREE.Line(new THREE.BufferGeometry(),
    new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.65 }));
  scene.add(heightLine);
  let model, points, instant, overview, fitDistance, frame, detailPromise;
  let markers = [];
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const tooltip = get('tooltip');
  const heightFormat = new Intl.NumberFormat('he-IL');

  function line(vectors, color, opacity = 1) {
    const mesh = new THREE.Line(new THREE.BufferGeometry().setFromPoints(vectors),
      new THREE.LineBasicMaterial({ color, transparent: opacity < 1, opacity }));
    routeGroup.add(mesh);
    return mesh;
  }

  function label(code, position) {
    const labelCanvas = document.createElement('canvas');
    labelCanvas.width = 160;
    labelCanvas.height = 64;
    const context = labelCanvas.getContext('2d');
    context.font = '700 32px Arial';
    context.textAlign = 'center';
    context.fillStyle = '#102a43';
    context.fillRect(0, 0, 160, 64);
    context.fillStyle = '#ffffff';
    context.fillText(code, 80, 44);
    const map = new THREE.CanvasTexture(labelCanvas);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map }));
    sprite.position.copy(position).multiplyScalar(1.016);
    const size = Math.max(0.045, fitDistance * 0.06);
    sprite.scale.set(size, size * 0.4, 1);
    routeGroup.add(sprite);
  }

  function clearRoute() {
    markers = [];
    tooltip.hidden = true;
    for (const object of [...routeGroup.children]) {
      object.geometry?.dispose();
      object.material?.map?.dispose();
      object.material?.dispose();
      routeGroup.remove(object);
    }
  }

  function positionCamera(target, distance) {
    const normal = target.clone().normalize();
    const north = new THREE.Vector3(0, 0, 1).addScaledVector(normal, -normal.z).normalize();
    if (north.lengthSq() < 0.1) north.set(1, 0, 0);
    
    controls.target.copy(target);
    camera.position.copy(target).addScaledVector(normal, distance * Math.cos(Math.PI / 4))
      .addScaledVector(north, distance * Math.sin(Math.PI / 4));
    controls.update();
  }

  function fitRoute() {
    positionCamera(overview, fitDistance);
  }

  function setInstant(time, selected = '') {
    instant = time;
    slider.value = String(Math.round((time - model.departure) / MINUTE));
    times.value = selected;
    clearRoute();
    const split = points.findIndex(point => point.time >= time);
    line(points.slice(0, Math.max(1, split) + 1).map(point => point.air), 0xffd586);
    line(points.slice(Math.max(0, split)).map(point => point.air), 0x76ddff);
    line(points.map(point => point.ground), 0xe2ebf5, 0.35);
    label(model.from, points[0].ground);
    label(model.to, points.at(-1).ground);
    for (const event of model.events.slice(1, -1)) {
      const point = model.path(event.time);
      const marker = new THREE.Mesh(new THREE.SphereGeometry(0.0035, 12, 8),
        new THREE.MeshPhongMaterial({ color: 0xffda97 }));
      marker.position.copy(locationVector(point, Math.max(0, point.elevation) * HEIGHT_SCALE));
      marker.userData.event = event;
      markers.push(marker);
      routeGroup.add(marker);
    }
    const current = model.path(time);
    const ground = locationVector(current);
    aircraft.position.copy(locationVector(current, Math.max(0, current.elevation) * HEIGHT_SCALE));
    const ahead = locationVector(model.path(Math.min(model.arrival, time + MINUTE)));
    const behind = locationVector(model.path(Math.max(model.departure, time - MINUTE)));
    const up = ground.clone().normalize();
    const forward = ahead.sub(behind).addScaledVector(up, -ahead.dot(up)).normalize();
    if (forward.lengthSq() > 0.5) {
      const right = forward.clone().cross(up).normalize();
      aircraft.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, forward, up));
    }
    aircraft.scale.setScalar(Math.max(0.5, fitDistance * 0.5));
    heightLine.geometry.dispose();
    heightLine.geometry = new THREE.BufferGeometry().setFromPoints([ground, aircraft.position]);
    const sun = sunOverEarth(time);
    sunlight.position.copy(locationVector({ lat: sun.latitude, lon: sun.longitude })).multiplyScalar(5);
    const clocks = model.clock(time).map(([code, clock]) => code + ' · ' + clock);
    get('origin-clock').textContent = clocks[0];
    get('destination-clock').textContent = clocks[1];
    get('height').textContent = 'גובה משוער · ' + heightFormat.format(Math.round(current.elevation / 0.3048 / 10) * 10) + ' רגל';
    slider.setAttribute('aria-valuetext', clocks.join(' / '));
  }

  function animate() {
    if (!dialog.open) { frame = null; return; }
    controls.update();
    // Keep the map target on the globe as MapControls pans along its local tangent plane.
    const surfaceTarget = controls.target.clone().normalize();
    const correction = surfaceTarget.clone().sub(controls.target);
    controls.target.copy(surfaceTarget);
    camera.position.add(correction);
    if (camera.position.length() < 1.015) camera.position.setLength(1.015);
    const distance = camera.position.distanceTo(controls.target);
    const zoom = fitDistance / distance;
    get('scale').textContent = (Math.round(zoom * 10) / 10) + '×';
    get('zoom-in').disabled = distance <= controls.minDistance * 1.01;
    get('zoom-out').disabled = distance >= controls.maxDistance * 0.99;
    if (zoom > 1.5 && !detailPromise) {
      detailPromise = loader.loadAsync(new URL('../assets/sky/earth-flight.jpg', import.meta.url).href).then(map => {
        map.colorSpace = THREE.SRGBColorSpace;
        map.anisotropy = renderer.capabilities.getMaxAnisotropy();
        material.map = map;
        material.needsUpdate = true;
      }).catch(() => { detailPromise = null; });
    }
    renderer.render(scene, camera);
    frame = requestAnimationFrame(animate);
  }

  function resize() {
    const size = Math.max(1, canvas.clientWidth);
    renderer.setSize(size, size, false);
    camera.aspect = 1;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(canvas);
  canvas.addEventListener('pointermove', event => {
    const rect = canvas.getBoundingClientRect();
    pointer.set((event.clientX - rect.left) / rect.width * 2 - 1, 1 - (event.clientY - rect.top) / rect.height * 2);
    raycaster.setFromCamera(pointer, camera);
    const hit = raycaster.intersectObjects(markers)[0];
    const globeHit = raycaster.intersectObject(earth)[0];
    if (!hit || (globeHit && globeHit.distance < hit.distance)) {
      tooltip.hidden = true;
      return;
    }
    const item = hit.object.userData.event;
    tooltip.textContent = item.label + ' · ' + model.clock(item.time).map(([code, clock]) => code + ' ' + clock).join(' · ');
    tooltip.hidden = false;
    tooltip.style.left = Math.max(8, Math.min(rect.width - tooltip.offsetWidth - 8, event.clientX - rect.left + 14)) + 'px';
    tooltip.style.top = Math.max(8, event.clientY - rect.top - tooltip.offsetHeight - 8) + 'px';
  });
  canvas.addEventListener('pointerleave', () => { tooltip.hidden = true; });
  function zoomBy(factor) {
    const offset = camera.position.clone().sub(controls.target);
    offset.setLength(Math.max(controls.minDistance, Math.min(controls.maxDistance, offset.length() / factor)));
    camera.position.copy(controls.target).add(offset);
    controls.update();
  }
  get('zoom-in').addEventListener('click', () => zoomBy(1.35));
  get('zoom-out').addEventListener('click', () => zoomBy(1 / 1.35));
  get('fit').addEventListener('click', fitRoute);
  get('center').addEventListener('click', () => {
    const target = locationVector(model.path(instant)).applyQuaternion(scene.quaternion);
    const offset = camera.position.clone().sub(controls.target);
    controls.target.copy(target);
    camera.position.copy(target).add(offset);
    controls.update();
  });
  slider.addEventListener('input', () => setInstant(Math.min(model.arrival,
    model.departure + Number(slider.value) * MINUTE)));
  times.addEventListener('change', () => {
    if (times.value !== '') setInstant(model.events[Number(times.value)].time, times.value);
  });
  canvas.addEventListener('keydown', event => {
    if (!['+', '=', '-', '0'].includes(event.key)) return;
    event.preventDefault();
    if (event.key === '0') fitRoute();
    else zoomBy(event.key === '-' ? 1 / 1.35 : 1.35);
  });
  dialog.addEventListener('close', () => {
    if (frame) cancelAnimationFrame(frame);
    frame = null;
  });
  return next => {
    model = next;
    const duration = model.arrival - model.departure;
    points = Array.from({ length: 361 }, (_, index) => {
      const time = model.departure + duration * index / 360;
      const point = model.path(time);
      return { time, ground: locationVector(point, 0.0001),
        air: locationVector(point, Math.max(0, point.elevation) * HEIGHT_SCALE) };
    });
    overview = points.reduce((sum, point) => sum.add(point.ground), new THREE.Vector3()).normalize();
    scene.quaternion.setFromUnitVectors(overview, new THREE.Vector3(0, 1, 0));
    const radius = Math.max(...points.map(point => point.air.distanceTo(overview)));
    fitDistance = Math.max(0.25, radius / Math.sin(camera.fov * Math.PI / 360) * 1.2);
    overview.applyQuaternion(scene.quaternion);
    controls.minDistance = fitDistance / 6;
    controls.maxDistance = Math.max(fitDistance * 1.5, 5);
    slider.max = String(Math.ceil(duration / MINUTE));
    times.replaceChildren(new Option('בחרו זמן בטיסה', ''), ...model.events.map((event, index) =>
      new Option(event.label + ' · ' + model.clock(event.time)[0][1].slice(-5), String(index))));
    get('route').textContent = model.title;
    dialog.showModal();
    resize();
    setInstant(model.departure + duration / 2);
    fitRoute();
    if (!frame) frame = requestAnimationFrame(animate);
  };
}
