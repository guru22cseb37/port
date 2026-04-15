import * as THREE from "https://esm.sh/three";
import { EffectComposer } from "https://esm.sh/three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "https://esm.sh/three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "https://esm.sh/three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "https://esm.sh/three/examples/jsm/postprocessing/OutputPass.js";
import { ShaderPass } from "https://esm.sh/three/examples/jsm/postprocessing/ShaderPass.js";

// Preloader management
class PreloaderManager {
  constructor() {
    this.preloader = document.getElementById("preloader");
    this.mainContent = document.getElementById("main-content");
    this.progressBar = document.querySelector(".progress-bar");
    this.loadingSteps = 0;
    this.totalSteps = 5;
    this.isComplete = false;
  }

  updateProgress(step) {
    this.loadingSteps = Math.min(step, this.totalSteps);
    const percentage = (this.loadingSteps / this.totalSteps) * 100;
    if (this.progressBar) this.progressBar.style.width = `${percentage}%`;
  }

  complete(canvas) {
    if (this.isComplete) return;
    this.isComplete = true;

    this.updateProgress(this.totalSteps);

    setTimeout(() => {
      this.preloader.classList.add("fade-out");
      this.mainContent.classList.add("fade-in");
      canvas.classList.add("fade-in");

      setTimeout(() => {
        this.preloader.style.display = "none";
        initScrollAnimations();
      }, 1000);
    }, 1500);
  }
}

// Scroll Reveal Animations
function initScrollAnimations() {
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('visible');
      }
    });
  }, { threshold: 0.15 });

  document.querySelectorAll('.section').forEach(section => {
    observer.observe(section);
  });
}

const preloader = new PreloaderManager();

// Three.js Scene Setup
const scene = new THREE.Scene();
scene.background = null;

const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.z = 20;

preloader.updateProgress(2);

const renderer = new THREE.WebGLRenderer({
  antialias: true,
  alpha: true,
  powerPreference: "high-performance",
});
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.appendChild(renderer.domElement);

// Post-processing
const composer = new EffectComposer(renderer);
const renderPass = new RenderPass(scene, camera);
composer.addPass(renderPass);

const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  0.5, 1.0, 0.1
);
composer.addPass(bloomPass);

// Analog Decay Shader
const analogDecayShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0.0 },
    uResolution: { value: new THREE.Vector2(window.innerWidth, window.innerHeight) },
    uIntensity: { value: 0.4 }
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform vec2 uResolution;
    uniform float uIntensity;
    varying vec2 vUv;

    float random(vec2 st) {
      return fract(sin(dot(st.xy, vec2(12.9898, 78.233))) * 43758.5453123);
    }

    void main() {
      vec2 uv = vUv;
      float time = uTime * 0.5;
      
      // Jitter
      float jitter = random(vec2(time)) * 0.001 * uIntensity;
      uv.x += jitter;

      vec4 color = texture2D(tDiffuse, uv);
      
      // Scanlines
      float scanline = sin(vUv.y * 800.0) * 0.04 * uIntensity;
      color.rgb -= scanline;

      // Vignette
      float dist = distance(vUv, vec2(0.5));
      color.rgb *= (1.0 - dist * 0.5 * uIntensity);

      gl_FragColor = color;
    }
  `
};

const analogPass = new ShaderPass(analogDecayShader);
composer.addPass(analogPass);
composer.addPass(new OutputPass());

preloader.updateProgress(3);

const params = {
  bodyColor: 0x050a0a,
  glowColor: 0x00ffff,
  ghostOpacity: 0.8,
  followSpeed: 0.05,
  floatSpeed: 1.5,
};

// Atmosphere
const atmosphereMaterial = new THREE.ShaderMaterial({
  uniforms: {
    ghostPosition: { value: new THREE.Vector3(0, 0, 0) },
    time: { value: 0 }
  },
  vertexShader: `
    varying vec2 vUv;
    varying vec3 vWorldPosition;
    void main() {
      vUv = uv;
      vec4 worldPos = modelMatrix * vec4(position, 1.0);
      vWorldPosition = worldPos.xyz;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform vec3 ghostPosition;
    uniform float time;
    varying vec3 vWorldPosition;
    void main() {
      float dist = distance(vWorldPosition.xy, ghostPosition.xy);
      float reveal = smoothstep(12.0, 35.0, dist);
      gl_FragColor = vec4(0.0, 0.01, 0.01, reveal * 0.4);
    }
  `,
  transparent: true,
});

const atmosphere = new THREE.Mesh(new THREE.PlaneGeometry(300, 300), atmosphereMaterial);
atmosphere.position.z = -20;
scene.add(atmosphere);

// Ghost
const ghostGroup = new THREE.Group();
scene.add(ghostGroup);

const ghostGeometry = new THREE.SphereGeometry(2, 40, 40);
const positions = ghostGeometry.attributes.position.array;
for (let i = 0; i < positions.length; i += 3) {
  if (positions[i + 1] < -0.2) {
    positions[i + 1] += Math.sin(positions[i] * 5) * 0.3;
  }
}

const ghostMaterial = new THREE.MeshStandardMaterial({
  color: params.bodyColor,
  transparent: true,
  opacity: params.ghostOpacity,
  emissive: params.glowColor,
  emissiveIntensity: 2.0,
  roughness: 0.1,
  metalness: 0.5,
});

const ghostBody = new THREE.Mesh(ghostGeometry, ghostMaterial);
ghostGroup.add(ghostBody);

// Eyes
const eyeGeometry = new THREE.SphereGeometry(0.2, 16, 16);
const eyeMaterial = new THREE.MeshBasicMaterial({ color: 0x00ff80 });

const leftEye = new THREE.Mesh(eyeGeometry, eyeMaterial);
leftEye.position.set(-0.7, 0.6, 1.8);
ghostGroup.add(leftEye);

const rightEye = new THREE.Mesh(eyeGeometry, eyeMaterial);
rightEye.position.set(0.7, 0.6, 1.8);
ghostGroup.add(rightEye);

preloader.updateProgress(4);

// Particles
const particleGroup = new THREE.Group();
scene.add(particleGroup);
const particles = [];

for (let i = 0; i < 50; i++) {
  const p = new THREE.Mesh(
    new THREE.SphereGeometry(0.05, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0x00ffff, transparent: true, opacity: 0.5 })
  );
  p.position.set((Math.random() - 0.5) * 40, (Math.random() - 0.5) * 40, (Math.random() - 0.5) * 10);
  p.userData.vel = new THREE.Vector3((Math.random() - 0.5) * 0.02, (Math.random() - 0.5) * 0.02, 0);
  particleGroup.add(p);
  particles.push(p);
}

// Input Handling
const mouse = new THREE.Vector2();
window.addEventListener("mousemove", (e) => {
  mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
  mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
});

// Resize
window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
  analogPass.uniforms.uResolution.value.set(window.innerWidth, window.innerHeight);
});

// Animation
let time = 0;
function animate() {
  requestAnimationFrame(animate);
  time += 0.01;

  // Move Ghost
  const targetX = mouse.x * 12;
  const targetY = mouse.y * 8;
  ghostGroup.position.x += (targetX - ghostGroup.position.x) * params.followSpeed;
  ghostGroup.position.y += (targetY - ghostGroup.position.y) * params.followSpeed;
  ghostGroup.position.y += Math.sin(time * params.floatSpeed) * 0.05;

  atmosphereMaterial.uniforms.ghostPosition.value.copy(ghostGroup.position);
  atmosphereMaterial.uniforms.time.value = time;
  analogPass.uniforms.uTime.value = time;

  // Particles
  particles.forEach(p => {
    p.position.add(p.userData.vel);
    if (Math.abs(p.position.x) > 25) p.position.x *= -0.9;
    if (Math.abs(p.position.y) > 20) p.position.y *= -0.9;
  });

  ghostBody.rotation.y = Math.sin(time * 0.5) * 0.2;
  ghostBody.rotation.x = Math.cos(time * 0.3) * 0.1;

  composer.render();
}

preloader.updateProgress(5);
setTimeout(() => {
  preloader.complete(renderer.domElement);
  animate();
}, 500);