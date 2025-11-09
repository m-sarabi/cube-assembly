// --- SCENE SETUP ---
const scene = new THREE.Scene();
const sceneContainer = document.getElementById('scene-container');

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(window.devicePixelRatio);
sceneContainer.appendChild(renderer.domElement);

const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.set(5, 5, 5);
camera.lookAt(0, 0, 0);

// --- LIGHTING ---
scene.add(new THREE.AmbientLight(0xffffff, 0.6));
const directionalLight = new THREE.DirectionalLight(0xffffff, 1.0);
directionalLight.position.set(5, 10, 7.5);
scene.add(directionalLight);

// --- HELPERS & STATE ---
const CUBE_SIZE = 1;
const cubes = new Map(); // Stores cubes by their "x,y,z" coordinate string
const raycaster = new THREE.Raycaster();
const mouse = new THREE.Vector2();

// A central group to rotate everything together
const masterGroup = new THREE.Group();
scene.add(masterGroup);

// --- CORE FUNCTIONS ---

/**
 * Creates and adds a new cube to the scene at specified grid coordinates.
 * @param {number} x - The x-coordinate in the grid.
 * @param {number} y - The y-coordinate in the grid.
 * @param {number} z - The z-coordinate in the grid.
 * @param {number} color color of the cube, default to white
 */
function addCube(x, y, z, color=0xffffff) {
    const key = `${x},${y},${z}`;
    if (cubes.has(key)) {
        return; // Don't add a cube if one already exists here
    }

    // Create the cube mesh
    const geometry = new THREE.BoxGeometry(CUBE_SIZE, CUBE_SIZE, CUBE_SIZE);
    const material = new THREE.MeshStandardMaterial({
        color: color,
        roughness: 0.7,
        metalness: 0.1
    });
    const cubeMesh = new THREE.Mesh(geometry, material);
    cubeMesh.userData = { x, y, z, isCube: true }; // Store grid position

    // Create black edges for better visibility
    const edges = new THREE.EdgesGeometry(geometry);
    const line = new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color: 0x000000, linewidth: 5 }));

    // Group the cube and its edges together
    const cubeGroup = new THREE.Group();
    cubeGroup.add(cubeMesh);
    cubeGroup.add(line);
    cubeGroup.position.set(x * CUBE_SIZE, y * CUBE_SIZE, z * CUBE_SIZE);

    masterGroup.add(cubeGroup);
    cubes.set(key, cubeGroup);
}

/**
 * Removes a cube from the scene.
 * @param {THREE.Mesh} cubeMesh - The mesh of the cube to remove.
 */
function removeCube(cubeMesh) {
    const { x, y, z } = cubeMesh.userData;

    // Prevent deleting the initial cube at (0,0,0)
    if (x === 0 && y === 0 && z === 0) {
        return;
    }

    const key = `${x},${y},${z}`;
    const cubeGroup = cubes.get(key);

    if (cubeGroup) {
        // Remove from scene and map
        masterGroup.remove(cubeGroup);
        cubes.delete(key);

        // Dispose of materials and geometries to free up memory
        cubeMesh.geometry.dispose();
        cubeMesh.material.dispose();
        // You can also dispose the line material and geometry if needed
    }
}

// --- EVENT LISTENERS ---

function onMouseDown(event) {
    // 1. Handle Left/Right clicks for add/remove
    if (event.target === renderer.domElement) {
        // Update mouse vector
        mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
        mouse.y = -(event.clientY / window.innerHeight) * 2 + 1;

        // Update the raycaster
        raycaster.setFromCamera(mouse, camera);

        // Get all cube meshes from our groups
        const cubeMeshes = Array.from(cubes.values()).map(group => group.children[0]);
        const intersects = raycaster.intersectObjects(cubeMeshes);

        if (intersects.length > 0) {
            const intersectedMesh = intersects[0].object;

            if (event.button === 0) { // Left click: Add cube
                const normal = intersects[0].face.normal;
                // The normal is in the mesh's local space. We need to transform it to world space.
                const worldNormal = normal.clone().applyQuaternion(intersectedMesh.getWorldQuaternion(new THREE.Quaternion()));

                const { x, y, z } = intersectedMesh.userData;
                const newX = x + Math.round(worldNormal.x);
                const newY = y + Math.round(worldNormal.y);
                const newZ = z + Math.round(worldNormal.z);
                addCube(newX, newY, newZ);

            } else if (event.button === 2) { // Right click: Remove cube
                removeCube(intersectedMesh);
            }
        }
    }

    // 2. Handle dragging for rotation
    isDragging = true;
    sceneContainer.style.cursor = 'grabbing';
    previousMousePosition = { x: event.clientX, y: event.clientY };
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
}

let isDragging = false;
let previousMousePosition = { x: 0, y: 0 };
// Use THREE.Spherical for easy orbital control math
let spherical = new THREE.Spherical();
spherical.setFromVector3(camera.position); // Initialize with camera's starting position

function onMouseMove(event) {
    if (!isDragging) return;

    const deltaMove = {
        x: event.clientX - previousMousePosition.x,
        y: event.clientY - previousMousePosition.y
    };

    const rotationSpeed = 0.005;

    // update spherical coordinates
    // 'phi' is the vertical angle (from the pole), 'theta' is the horizontal angle.
    spherical.phi -= deltaMove.y * rotationSpeed;   // Vertical rotation
    spherical.theta -= deltaMove.x * rotationSpeed; // Horizontal rotation

    // Clamp the vertical (polar) angle 'phi' to prevent flipping over the top/bottom.
    const minPolarAngle = 0.1; // radians (a little bit from the top)
    const maxPolarAngle = Math.PI - 0.1; // radians (a little bit from the bottom)
    spherical.phi = Math.max(minPolarAngle, Math.min(maxPolarAngle, spherical.phi));

    // No clamp on 'theta' (horizontal) means it can rotate infinitely.

    // Convert spherical coordinates back to Cartesian (x,y,z) for the camera
    camera.position.setFromSpherical(spherical);

    // Always look at the center of the scene
    camera.lookAt(0, 0, 0);

    previousMousePosition = { x: event.clientX, y: event.clientY };
}

function onMouseUp() {
    isDragging = false;
    sceneContainer.style.cursor = 'grab';
    window.removeEventListener('mousemove', onMouseMove);
    window.removeEventListener('mouseup', onMouseUp);
}

function onWindowResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
}

function onContextMenu(event) {
    event.preventDefault(); // Prevent right-click menu
}


/**
 * Applies a zoom factor to the camera's spherical radius.
 * @param {number} zoomFactor - Multiplier for the radius (e.g., 0.9 for zoom in, 1.1 for zoom out).
 */
function applyZoom(zoomFactor) {
    spherical.radius *= zoomFactor;
    // Clamp zoom to prevent going inside the model or too far away
    spherical.radius = Math.max(2, Math.min(50, spherical.radius));
    // Apply the new radius to the camera position
    camera.position.setFromSpherical(spherical);
    camera.lookAt(0, 0, 0);
}

function onWheel(event) {
    const zoomSpeed = 0.1;
    const zoomFactor = event.deltaY > 0 ? (1 + zoomSpeed) : (1 - zoomSpeed);
    applyZoom(zoomFactor);
}

// Attach listeners
window.addEventListener('resize', onWindowResize);
sceneContainer.addEventListener('mousedown', onMouseDown);
sceneContainer.addEventListener('contextmenu', onContextMenu);
sceneContainer.addEventListener('wheel', onWheel);

// Listeners for zoom buttons ---
const zoomInBtn = document.getElementById('zoom-in-btn');
const zoomOutBtn = document.getElementById('zoom-out-btn');

zoomInBtn.addEventListener('click', () => {
    applyZoom(0.85); // Zoom in by a fixed factor
});

zoomOutBtn.addEventListener('click', () => {
    applyZoom(1.15); // Zoom out by a fixed factor
});


// --- RENDER LOOP ---
function animate() {
    requestAnimationFrame(animate);
    renderer.render(scene, camera);
}

// --- INITIALIZE ---
addCube(0, 0, 0, 0xaaaaaa); // Start with one cube in the center
animate();