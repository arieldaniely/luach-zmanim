/** Build a compact, generic twin-engine passenger jet in the flight's local frame. */
export function createAircraft(THREE) {
  const plane = new THREE.Group();
  const body = new THREE.MeshPhongMaterial({ color: 0xf2f5f8, shininess: 55, specular: 0x607080 });
  const wing = new THREE.MeshPhongMaterial({ color: 0xe1e7ed, shininess: 35, specular: 0x536577 });
  const blue = new THREE.MeshPhongMaterial({ color: 0x285b83, shininess: 45 });
  const glass = new THREE.MeshPhongMaterial({ color: 0x17354e, shininess: 90, specular: 0x99c8e8 });

  // The aircraft points along +Y; +Z is its upper surface.
  const fuselage = new THREE.Mesh(new THREE.LatheGeometry([
    new THREE.Vector2(0.00015, -0.021), new THREE.Vector2(0.00105, -0.019),
    new THREE.Vector2(0.00165, -0.014), new THREE.Vector2(0.0019, -0.004),
    new THREE.Vector2(0.0019, 0.009), new THREE.Vector2(0.00155, 0.016),
    new THREE.Vector2(0.0007, 0.020), new THREE.Vector2(0.00005, 0.0215),
  ], 16), body);
  plane.add(fuselage);

  function surface(points, depth, material) {
    const shape = new THREE.Shape();
    shape.moveTo(points[0][0], points[0][1]);
    for (const [x, y] of points.slice(1)) shape.lineTo(x, y);
    shape.closePath();
    const mesh = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, {
      depth, bevelEnabled: true, bevelSegments: 1, steps: 1,
      bevelSize: 0.00035, bevelThickness: 0.0002,
    }), material);
    mesh.position.z = -depth / 2;
    plane.add(mesh);
    return mesh;
  }

  // A narrow-body jet has a wingspan close to its overall length; the old wing was far too broad.
  surface([[-0.0018, 0.003], [-0.018, -0.008], [-0.020, -0.012],
    [-0.007, -0.006], [0.007, -0.006], [0.020, -0.012],
    [0.018, -0.008], [0.0018, 0.003]], 0.00085, wing);
  surface([[-0.0012, -0.015], [-0.0064, -0.019], [-0.0074, -0.021],
    [-0.0018, -0.019], [0.0018, -0.019], [0.0074, -0.021],
    [0.0064, -0.019], [0.0012, -0.015]], 0.0006, wing);

  // Vertical tail fin, extruded across the aircraft's centerline.
  const finShape = new THREE.Shape();
  finShape.moveTo(0.001, -0.018);
  finShape.lineTo(-0.0065, -0.021);
  finShape.lineTo(-0.008, -0.019);
  finShape.lineTo(-0.0042, -0.0125);
  finShape.lineTo(-0.001, -0.0105);
  finShape.closePath();
  const fin = new THREE.Mesh(new THREE.ExtrudeGeometry(finShape, {
    depth: 0.0007, bevelEnabled: true, bevelSegments: 1,
    bevelSize: 0.0002, bevelThickness: 0.0002,
  }), blue);
  fin.rotation.y = Math.PI / 2;
  fin.position.x = -0.00035;
  plane.add(fin);

  const nacelleProfile = [new THREE.Vector2(0.0002, -0.0045),
    new THREE.Vector2(0.0015, -0.0038), new THREE.Vector2(0.0017, -0.0025),
    new THREE.Vector2(0.0016, 0.0025), new THREE.Vector2(0.00125, 0.004),
    new THREE.Vector2(0.0002, 0.0045)];
  for (const side of [-1, 1]) {
    const engine = new THREE.Mesh(new THREE.LatheGeometry(nacelleProfile, 12), blue);
    engine.position.set(side * 0.0088, -0.0055, -0.00125);
    plane.add(engine);
    const intake = new THREE.Mesh(new THREE.CircleGeometry(0.0011, 12), glass);
    intake.position.set(side * 0.0088, -0.001, -0.00125);
    intake.rotation.x = -Math.PI / 2;
    plane.add(intake);
  }

  // A dark windscreen and paired rows of small passenger windows make the silhouette readable.
  const cockpit = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), glass);
  cockpit.scale.set(0.0009, 0.0019, 0.00035);
  cockpit.position.set(0, 0.0172, 0.00105);
  plane.add(cockpit);
  const windowGeometry = new THREE.SphereGeometry(1, 6, 5);
  for (const side of [-1, 1]) {
    for (let index = 0; index < 13; index += 1) {
      const y = 0.013 - index * 0.00205;
      const radius = y > 0.008 ? 0.0015 : y < -0.013 ? 0.0013 : 0.00175;
      const window = new THREE.Mesh(windowGeometry, glass);
      window.scale.set(0.00014, 0.00038, 0.00027);
      window.position.set(side * radius, y, 0.00042);
      plane.add(window);
    }
  }
  return plane;
}
