import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { ejectSound, bootBeep, switchSound } from './click.js';

/**
 * mountMac(container, options) — mounts the Macintosh scene
 * into `container`. Used by the home page.
 *
 * The desktop icons on the CRT are clickable: Experience, Apps, Read Me and
 * Contact each open their own window. Left alone, the screen drifts into a starfield.
 *
 * options:
 *   projects: [{name, desc, logo?}] — overrides the Experience folder listing
 *   readme:   [string]        — overrides the Read Me lines under the portrait
 *   apps:     [{name, lines, url?, cta?, note?, preview(ctx, t)}] — overrides the Apps folder
 *   contact:  [[label, text, url]] — overrides the Contact card rows
 *
 * returns { destroy }
 */
export function mountMac(container, options = {}) {
  window.__macStarted = true;   // tells the fallback script in index.html the code is running
  const PROJECTS = options.projects || [
    { name: 'aws · 26',              desc: 'ebs snapshots, instant access',       logo: 'aws' },
    { name: 'salesforce · 26',       desc: 'networking policy hydration tool',    logo: 'salesforce' },
    { name: 'amazon ads · 23-25',    desc: 'bedrock LLM tool, adgraph pipelines', logo: 'amazon' },
    { name: 'codepath · 25',         desc: 'android / kotlin TA',                 logo: 'codepath' },
    { name: 'proxi healthcare · 25', desc: 'referral SaaS, $3k MRR',              logo: 'proxi' },
    { name: 'cryptokids · 22-now',   desc: 'closing the digital divide',          logo: 'cryptokids' },
  ];

  // ---------- SCENE SETUP ----------
  const w0 = container.clientWidth || window.innerWidth;
  const h0 = container.clientHeight || window.innerHeight;

  const scene = new THREE.Scene();
  scene.background = null;

  // Portrait screens get a wider lens so the whole Mac still fits.
  const fovFor = (aspect) => (aspect < 1 ? 52 : 35);
  const camera = new THREE.PerspectiveCamera(fovFor(w0 / h0), w0 / h0, 0.1, 100);
  camera.position.set(0, 1.7, 7.8);
  camera.lookAt(0, 0.6, 0);

  // If the browser can't start WebGL (3D graphics turned off, GPU process
  // crashed, too many 3D tabs open…) say so instead of leaving a blank page.
  function showProblem(text) {
    const hint = document.getElementById('hint');
    if (!hint) return;
    hint.textContent = text;
    hint.classList.remove('hidden');
    hint.classList.add('problem');
  }
  // Safari in particular will take the 3D context away when the graphics
  // card is under pressure. When that happens the whole scene is rebuilt on a
  // fresh canvas, each time with a lighter setup: first without anti-aliasing,
  // then at normal (non-retina) resolution with a smaller shadow map as well.
  //   level 0: everything on
  //   level 1: no anti-aliasing
  //   level 2: + no shadows, normal (1x) resolution, plain screen texture
  //   level 3: + no reflection map
  const retry = options._retry || 0;
  const MAX_RETRIES = 3;

  // A running record of how far each attempt got, for working out why a
  // browser gave up. Open the page with ?debug to see it on screen.
  const log = options._log || [];
  if (log.length > 14) log.splice(1, log.length - 14);   // keep the gpu line and the latest attempts
  const t0 = performance.now();
  let stage = 'starting';
  const note = (s) => { stage = s; };
  let forceDebug = false;   // set when the self-check below finds something wrong
  let health = '';
  const showDebug = () => {
    if (!forceDebug && !location.search.includes('debug')) return;
    let box = document.getElementById('mac-debug');
    if (!box) {
      box = document.createElement('pre');
      box.id = 'mac-debug';
      box.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:9;margin:0;padding:8px 10px;max-width:calc(100% - 16px);background:#fff;border:2px solid #000;font:12px/1.5 ui-monospace,Menlo,monospace;white-space:pre-wrap;pointer-events:none';
      document.body.appendChild(box);
    }
    box.textContent = [`level ${retry} · ${stage} · ${Math.round(performance.now() - t0)}ms`, health, ...log, navigator.userAgent].filter(Boolean).join('\n');
  };
  function onPageError(e) {
    const line = `error: ${e.message} (${(e.filename || '').split('/').pop()}:${e.lineno})`;
    if (log.length < 12 && !log.includes(line)) log.push(line);
    forceDebug = true;
    showDebug();
  }
  window.addEventListener('error', onPageError);
  // Our own canvas, with our context listeners attached before three.js adds
  // its own, so that we get to decide whether a lost context is asked back.
  const glCanvas = document.createElement('canvas');
  glCanvas.addEventListener('webglcontextlost', onContextLost, true);
  glCanvas.addEventListener('webglcontextrestored', onContextRestored, true);
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: glCanvas, antialias: retry === 0, alpha: true });
  } catch (err) {
    console.error('[mac] WebGL failed to start:', err);
    showProblem("The 3D Macintosh couldn't start in this browser. Try refreshing, or use the menu above.");
    return { destroy() {} };
  }
  let lostTimer = 0;
  let losses = 0;           // how many times this attempt has had its context taken away
  let givenUp = false;
  let replacement = null;   // the rebuilt scene, once this one has been given up on
  // Safari can hand a context straight back and then take it away again,
  // hundreds of times a second, and every context a page asks for adds to
  // whatever made it take the first one. So this is deliberately gentle:
  //   - one loss may come back by itself (three.js asks for it);
  //   - a second loss is final for this canvas: it is NOT asked back, and
  //     after a pause one lighter scene is tried on a fresh canvas;
  //   - out of levels, say so, and try again only a few times, far apart.
  const made = (options._made || 0) + 1;   // contexts this page has asked for so far
  const MAX_CONTEXTS = 10;                 // WebKit starts evicting at 16
  const isSafari = /Safari\//.test(navigator.userAgent) && !/Chrom(e|ium)\//.test(navigator.userAgent);
  function abandon() {
    if (tornDown) return;
    stepping = true;
    teardown();
    if (destroyed) return;
    const next = (level, extra, delay) => {
      reviveTimer = setTimeout(() => {
        if (destroyed) return;
        replacement = mountMac(container, { ...options, ...extra, _retry: level, _log: log, _made: made });
      }, delay);
    };
    if (retry < MAX_RETRIES) { next(retry + 1, {}, [700, 1800, 4000][retry]); return; }
    givenUp = true;
    showProblem(isSafari
      ? "Safari has switched off 3D graphics for this page. Quitting Safari completely (\u2318Q) and opening it again usually brings the Macintosh back."
      : "Your browser has switched off 3D graphics for this page. Quitting the browser completely and opening it again usually brings the Macintosh back.");
    showDebug();
    const tries = options._revivals || 0;
    if (made + 2 <= MAX_CONTEXTS) next(2, { _revivals: tries + 1 }, [15000, 30000, 60000][Math.min(tries, 2)]);
  }
  function onContextLost(e) {
    if (tornDown || stepping || losses >= 1) {
      // Final: keep three.js from asking for this context back.
      e.stopImmediatePropagation();
      if (tornDown) return;
    }
    losses++;
    const line = `level ${retry}: context lost x${losses}, first ${losses === 1 ? Math.round(performance.now() - t0) : firstLossAt}ms in, at "${stage}"${e.statusMessage ? ` (${e.statusMessage})` : ''}`;
    if (losses === 1) { firstLossAt = Math.round(performance.now() - t0); log.push(line); console.warn('[mac]', line); }
    else log[lossLine] = line;
    if (losses === 1) lossLine = log.length - 1;
    if (losses === 1 && made === 1) probeBrowser();
    showDebug();
    if (losses === 1) {
      lostTimer = setTimeout(abandon, 1500);         // called off if the context comes back and stays
    } else if (!stepping) {
      stepping = true;
      clearTimeout(lostTimer);
      setTimeout(abandon, 0);
    }
  }
  // When the first context is lost, open a second, tiny one that draws nothing
  // but a cleared pixel and see whether it survives. If it does, something
  // this scene does is the trigger; if it is taken away too, the browser is
  // refusing 3D on this page whatever is drawn.
  function probeBrowser() {
    try {
      const c = document.createElement('canvas');
      c.width = c.height = 4;
      const gl = c.getContext('webgl2') || c.getContext('webgl');
      if (!gl) { log.push('probe: could not get a context at all'); return; }
      const born = performance.now();
      let lostAt = 0;
      c.addEventListener('webglcontextlost', () => { if (!lostAt) lostAt = Math.round(performance.now() - born); });
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      setTimeout(() => {
        log.push(lostAt ? `probe: an empty context was lost too, after ${lostAt}ms` : 'probe: an empty context survived 2s');
        log.push(`page: ${document.visibilityState}, ${window.innerWidth}x${window.innerHeight}, history ${history.length}`);
        const ext = gl.getExtension('WEBGL_lose_context');
        if (ext && !gl.isContextLost()) ext.loseContext();
        showDebug();
      }, 2000);
    } catch (err) {
      log.push(`probe failed: ${err.message}`);
    }
  }
  function onContextRestored(e) {
    if (tornDown || stepping) {
      // A canvas we have finished with got its context back anyway: don't
      // let three.js set it up again, and hand it straight back.
      e.stopImmediatePropagation();
      try {
        const gl = glCanvas.getContext('webgl2') || glCanvas.getContext('webgl');
        const ext = gl && gl.getExtension('WEBGL_lose_context');
        if (ext && !gl.isContextLost()) ext.loseContext();
      } catch { /* nothing to hand back */ }
      return;
    }
    console.warn('[mac] WebGL context restored');
    clearTimeout(lostTimer);   // a single blip: carry on at this level
    lastScreenKey = '';        // repaint the CRT
  }
  let reviveTimer = 0;
  let destroyed = false;
  // A rebuilt scene that has held on to its context for a few seconds is
  // healthy again: take the warning down.
  if (retry > 0) {
    setTimeout(() => {
      if (tornDown || losses > 0) return;
      const hint = document.getElementById('hint');
      if (hint && hint.classList.contains('problem')) {
        hint.classList.remove('problem');
        hint.textContent = 'Click an icon on the screen';
      }
    }, 4000);
  }
  let firstLossAt = 0;
  let lossLine = -1;
  let stepping = false;

  try {
    const gl = renderer.getContext();
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    if (retry === 0) log.push(`gpu: ${info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)}`);
  } catch { /* not important */ }
  note('context created');
  renderer.setPixelRatio(retry >= 2 ? 1 : Math.min(window.devicePixelRatio, 2));
  renderer.setSize(w0, h0);
  renderer.shadowMap.enabled = retry < 2;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  container.appendChild(renderer.domElement);

  const pmrem = new THREE.PMREMGenerator(renderer);
  if (retry < 3) {
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    note('reflection map built');
  } else {
    scene.add(new THREE.HemisphereLight(0xffffff, 0xb8ad94, 1.1));   // stands in for the reflections
  }

  // ---------- LIGHTS ----------
  scene.add(new THREE.AmbientLight(0xfff4e0, 0.55));


  const key = new THREE.DirectionalLight(0xffe8c4, 1.1);
  key.position.set(3, 5, 4);
  key.castShadow = retry < 2;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.left = -5;
  key.shadow.camera.right = 5;
  key.shadow.camera.top = 5;
  key.shadow.camera.bottom = -5;
  key.shadow.bias = -0.0005;
  scene.add(key);

  const fill = new THREE.DirectionalLight(0xc4d4ff, 0.35);
  fill.position.set(-4, 2, 2);
  scene.add(fill);

  const rim = new THREE.PointLight(0xff9966, 0.4, 10);
  rim.position.set(-2, 1.5, -2);
  scene.add(rim);

  // ---------- GROUND ----------
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(20, 20),
    new THREE.MeshStandardMaterial({ color: 0xc4b89a, roughness: 0.9 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.5;
  ground.receiveShadow = true;
  scene.add(ground);

  // ---------- MAC GROUP ----------
  const macGroup = new THREE.Group();
  scene.add(macGroup);

  // Registry of clickable objects. As this scene grows into a room, register
  // each clickable thing here with a handler — a single click-ray picks the
  // nearest one. e.g. registerInteractable(deskLampMesh, () => toggleLamp())
  const interactables = [];
  // `from` says which side a click has to come from: 'glass' (the outward
  // face of the screen), 'front' or 'back' of the Mac.
  function registerInteractable(object, onClick, isActive, from = 'front') {
    interactables.push({ object, onClick, isActive, from });
  }

  // ---------- FLOPPY DISK ----------
  // Clicking the disk slot on the front of the Mac ejects a 3.5" floppy;
  // clicking the slot or the disk again pushes it back in. The model has no
  // disk of its own, so this one is built here. SLOT is where the model's
  // slot sits in world space (measured by ray-casting the front of the case).
  const SLOT = { x: -0.122, y: 0.120, front: 0.652 };
  const DISK = { w: 0.47, t: 0.016, len: 0.49 };
  const DISK_IN = SLOT.front - 0.03 - DISK.len / 2;   // z of the disk's centre when fully inside
  const DISK_TRAVEL = 0.31;                           // how far it slides out
  const floppy = new THREE.Group();
  {
    const shell = new THREE.Mesh(
      new THREE.BoxGeometry(DISK.w, DISK.t, DISK.len),
      new THREE.MeshStandardMaterial({ color: 0xc6c2b6, roughness: 0.6, metalness: 0.02 })   // the putty grey of Apple's own disks
    );
    shell.castShadow = true;
    floppy.add(shell);

    // the metal shutter, on the end that goes in first
    const shutter = new THREE.Mesh(
      new THREE.BoxGeometry(DISK.w * 0.46, DISK.t * 1.12, DISK.len * 0.3),
      new THREE.MeshStandardMaterial({ color: 0xc9cbd1, roughness: 0.3, metalness: 0.85 })
    );
    shutter.position.set(DISK.w * 0.07, 0, -DISK.len / 2 + DISK.len * 0.15);
    floppy.add(shutter);

    // the paper label, on the end that comes out first
    const lc = document.createElement('canvas');
    lc.width = 384; lc.height = 240;
    const g = lc.getContext('2d');
    g.fillStyle = '#fdfcf8'; g.fillRect(0, 0, 384, 240);
    g.fillStyle = '#1b1a18';
    g.font = '600 70px "Apple Garamond", Garamond, "Iowan Old Style", ui-serif, Georgia, serif';
    g.fillText('javi', 26, 92);
    g.font = '400 30px "Apple Garamond", Garamond, "Iowan Old Style", ui-serif, Georgia, serif';
    g.fillText('System Disk', 28, 136);
    g.strokeStyle = '#c9c6bc'; g.lineWidth = 2;
    for (const y of [176, 208]) { g.beginPath(); g.moveTo(26, y); g.lineTo(358, y); g.stroke(); }
    const labelTex = new THREE.CanvasTexture(lc);
    labelTex.colorSpace = THREE.SRGBColorSpace;
    const label = new THREE.Mesh(
      new THREE.PlaneGeometry(DISK.w * 0.76, DISK.len * 0.46),
      new THREE.MeshStandardMaterial({ map: labelTex, roughness: 0.9 })
    );
    label.rotation.x = -Math.PI / 2;
    label.position.set(0, DISK.t / 2 + 0.0008, DISK.len / 2 - DISK.len * 0.27);
    floppy.add(label);
  }
  floppy.position.set(SLOT.x, SLOT.y, DISK_IN);
  macGroup.add(floppy);

  // an invisible pad over the slot, so there is something to click
  const slotPad = new THREE.Mesh(
    new THREE.PlaneGeometry(0.6, 0.085),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  slotPad.position.set(SLOT.x, SLOT.y - 0.008, SLOT.front + 0.016);
  macGroup.add(slotPad);

  // ---------- POWER ----------
  let powerSwitch = null;   // the rocker's pivot, once the model has loaded
  let powerOn = true;
  let offT = 1;             // 0 → 1 as the picture collapses after switching off
  function togglePower() {
    powerOn = !powerOn;
    menuOpen = -1;
    dialog = null;
    switchSound();
    if (powerSwitch) powerSwitch.rotation.x = powerOn ? 0 : 0.22;
    idleT = 0;
    if (powerOn) {
      screenState = 'boot';   // comes back the way it does at page load
      bootT = 0;
      current = null;
      bootBeep();
    } else {
      screenState = 'off';
      offT = 0;
    }
  }

  let floppyOut = false;
  let floppyT = 0;   // 0 = inside, 1 = ejected
  function toggleFloppy() {
    floppyOut = !floppyOut;
    ejectSound(floppyOut);
  }
  registerInteractable(slotPad, toggleFloppy);
  registerInteractable(floppy, toggleFloppy);

  // ---------- CRT canvas texture ----------
  // Everything on the CRT is drawn in a logical 512×384 space (4:3, like the
  // glass). The model's screen UVs only show part of the texture — roughly the
  // top three quarters — so the logical space is squeezed into that visible
  // band of a 1024×768 canvas by VIEW below.
  const SCREEN_W = 512;
  const SCREEN_H = 384;
  const CANVAS_W = 1024;
  const CANVAS_H = 768;
  const VIEW = { x: 0, y: 8, sx: 2, sy: 570 / 384 };
  const screenCanvas = document.createElement('canvas');
  screenCanvas.width = CANVAS_W;
  screenCanvas.height = CANVAS_H;
  // willReadFrequently keeps this canvas in ordinary memory. Safari otherwise
  // backs it with a GPU surface, and copying that into a WebGL texture over
  // and over is what was costing it the 3D context.
  const sctx = screenCanvas.getContext('2d', { willReadFrequently: true });

  const screenTex = new THREE.CanvasTexture(screenCanvas);
  // Mipmaps keep the 1-bit dither from shimmering into moiré at a distance.
  screenTex.generateMipmaps = retry < 2;
  screenTex.minFilter = retry < 2 ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  screenTex.magFilter = THREE.LinearFilter;
  screenTex.anisotropy = retry < 2 ? renderer.capabilities.getMaxAnisotropy() : 1;
  screenTex.colorSpace = THREE.SRGBColorSpace;
  screenTex.center.set(0.5, 0.5);
  screenTex.rotation = -Math.PI / 2;
  screenTex.flipY = false;
  screenTex.wrapS = THREE.RepeatWrapping;
  screenTex.repeat.x = -1;

  const screenMat = new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false });

  let screenMesh = null;

  const MOUSE_BUTTON_TRAVEL = 0.014;   // how far the mouse's button sinks, in world units
  let mouseButton = null;              // { mesh, rest, travel } once the model has loaded
  let mouseDown = false;
  let mouseHoldUntil = 0;
  let mousePress = 0;                  // 0 = up, 1 = fully down

  const KEY_TRAVEL = 0.022;            // how far a key sinks, in world units
  const keys = new Map();              // 'A' → { node, rest, travel, press, held, holdUntil }

  // ---------- LOAD GLB ----------
  const loader = new GLTFLoader();
  loader.load('/macintosh.glb', (gltf) => {
    if (tornDown) return;   // this scene was replaced while the model was loading
    note('model loaded');
    const model = gltf.scene;

    // Center + scale
    const box = new THREE.Box3().setFromObject(model);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const targetHeight = 2.0;
    const scale = targetHeight / size.y;
    model.scale.setScalar(scale);
    model.position.set(
      -center.x * scale,
      -box.min.y * scale - 0.5,
      -center.z * scale
    );

    const meshes = [];
    model.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true;
      o.receiveShadow = true;
      meshes.push(o);
    });

    // Find the screen mesh
    let found = meshes.find(m => /screen|crt|display|glass|monitor|tube/i.test(m.name));
    if (!found) {
      const modelBox = new THREE.Box3().setFromObject(model);
      const frontZ = modelBox.max.z;
      const candidates = meshes.map(m => {
        const b = new THREE.Box3().setFromObject(m);
        const s = b.getSize(new THREE.Vector3());
        const flatness = s.z / Math.max(s.x, s.y);
        const frontness = 1 - Math.min(1, (frontZ - b.max.z) / 0.1);
        return { m, score: frontness - flatness, area: s.x * s.y };
      }).filter(c => c.area > 0.01).sort((a, b) => b.score - a.score);
      found = candidates[0]?.m || null;
    }

    macGroup.add(model);

    // The power switch: the small white rocker on the back of the case. It is
    // its own mesh, so it gets a pivot at its middle to rock on, and a click
    // from behind the Mac turns the screen off and on.
    const rocker = model.getObjectByName('Computer_Whiteplastic_0');
    if (rocker && rocker.parent) {
      macGroup.updateMatrixWorld(true);
      const middle = new THREE.Box3().setFromObject(rocker).getCenter(new THREE.Vector3());
      const pivot = new THREE.Group();
      rocker.parent.add(pivot);
      pivot.position.copy(rocker.parent.worldToLocal(middle));
      pivot.attach(rocker);
      powerSwitch = pivot;
      registerInteractable(rocker, togglePower, undefined, 'back');
    }

    // The mouse's button is its own mesh, so it can be pushed down on a click.
    const button = model.getObjectByName('Mouse_Darkplastic_0');
    if (button && button.parent) {
      macGroup.updateMatrixWorld(true);
      const here = button.parent.worldToLocal(new THREE.Vector3(0, 0, 0));
      const below = button.parent.worldToLocal(new THREE.Vector3(0, -MOUSE_BUTTON_TRAVEL, 0));
      mouseButton = { mesh: button, rest: button.position.clone(), travel: below.sub(here) };
    }

    // Every key on the keyboard is its own node, named after its legend
    // ("A", "7", …). Letters and digits get pressed when the visitor types
    // them; each sinks along its own axis, since the keyboard is tilted.
    for (const ch of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789') {
      const node = model.getObjectByName(ch);
      if (!node || !node.parent) continue;
      const at = node.getWorldPosition(new THREE.Vector3());
      const down = new THREE.Vector3(0, -1, 0).transformDirection(node.matrixWorld);
      const here = node.parent.worldToLocal(at.clone());
      const below = node.parent.worldToLocal(at.clone().addScaledVector(down, KEY_TRAVEL));
      keys.set(ch, { node, rest: node.position.clone(), travel: below.sub(here), press: 0, held: false, holdUntil: 0 });
    }

    if (found) {
      found.material = screenMat;
      screenMesh = found;
      registerInteractable(found, clickScreen, screenTarget, 'glass');
    }
    // The model's bounding box includes the mouse and its cable, so the Mac
    // itself sits left of the origin. Orbit and zoom around the middle of the
    // glass instead, so zooming in lands dead-centre on the screen.
    if (found) {
      macGroup.updateMatrixWorld(true);
      const glass = new THREE.Box3().setFromObject(found);
      const c = glass.getCenter(new THREE.Vector3());
      c.y -= glass.getSize(new THREE.Vector3()).y * 0.085;   // the visible glass sits a touch low in its mesh
      const shift = new THREE.Vector3(c.x - TARGET.x, c.y - TARGET.y, 0);
      TARGET.add(shift);
      camera.position.add(shift);
      controls.target.copy(TARGET);
      controls.update();
    }
    startIntro();
    if (retry === 0) bootBeep();   // the power-on beep, as the boot screen starts
    modelReady = true;   // start the boot sequence now that there's a screen to show it on
  }, undefined, (err) => {
    console.error('[mac] could not load /macintosh.glb:', err);
    showProblem("The Macintosh model didn't load. Check your connection and refresh.");
  });

  // ---------- CRT DRAWING ----------
  // The screen is a tiny state machine:
  //   boot → desktop ⇄ open (one of ITEMS)   …and 'stars' after sitting idle.
  // Only the desktop icons and a window's close box respond to clicks.
  const FONT = '"Chicago", "Geneva", monospace';
  const ICON_X = SCREEN_W - 62;
  const TRASH_Y = SCREEN_H - 62;
  const WIN = { x: 18, y: 44, w: SCREEN_W - 126, h: SCREEN_H - 58 };

  const ITEMS = [
    { id: 'projects', label: 'Experience', iconY: 58,  icon: drawFolderIcon, draw: drawProjects },
    { id: 'apps',     label: 'Apps',     iconY: 124, icon: drawFolderIcon, draw: drawApps },
    { id: 'readme',   label: 'Read Me',  iconY: 190, icon: drawDocIcon,    draw: drawReadMe },
    { id: 'contact',  label: 'Contact',  iconY: 256, icon: drawCardIcon,   draw: drawContact },
  ];

  let screenState = 'boot';      // 'boot' | 'desktop' | 'open' | 'stars'
  let current = null;            // the open ITEM, when screenState === 'open'
  let openT = 0;                 // 0 → 1 window zoom animation
  let bootT = 0;
  let modelReady = false;
  let idleT = 0;                 // seconds since the last click on the glass
  function drawDither(ctx, x, y, w, h) {
    ctx.fillStyle = '#fff';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#000';
    for (let j = 0; j < h; j += 2) {
      for (let i = (j % 4 === 0) ? 0 : 2; i < w; i += 4) ctx.fillRect(x + i, y + j, 2, 2);
    }
  }

  function clockText() {
    const d = new Date();
    let h = d.getHours();
    const m = String(d.getMinutes()).padStart(2, '0');
    const ap = h >= 12 ? 'PM' : 'AM';
    h = h % 12 || 12;
    return `${h}:${m} ${ap}`;
  }

  // ---------- MENU BAR ----------
  // The menus work the way they did on the Macintosh: click a title and it
  // drops down; click an item to choose it, or anywhere else to put the menu
  // away. Items that make no sense right now are dimmed, as they were.
  // Each item: [label, action] — action null draws a divider, and an optional
  // third entry is a function saying whether the item is available.
  let expSort = 'date';       // how the Experience window is ordered
  let dialog = null;          // lines of the alert box on screen, if any
  const windowUp = () => screenState === 'open';
  const never = () => false;
  function openItem(id) {
    current = ITEMS.find(it => it.id === id);
    screenState = 'open';
    openT = 0;
    appT = 0;
  }
  function closeWindow() {
    screenState = 'desktop';
    current = null;
  }
  function restart() {
    closeWindow();
    screenState = 'boot';
    bootT = 0;
    bootBeep();
  }
  const MENUS = [
    { title: '', items: [
      ['About This Macintosh…', () => { dialog = ABOUT; }],
    ] },
    { title: 'File', items: [
      ['Open Experience', () => openItem('projects')],
      ['Open Apps',       () => openItem('apps')],
      ['Open Read Me',    () => openItem('readme')],
      ['Open Contact',    () => openItem('contact')],
      null,
      ['Close',           closeWindow, windowUp],
    ] },
    { title: 'Edit', items: [   // nothing on this desktop can be selected, so, as on the real thing, all dim
      ['Undo', null, never],
      null,
      ['Cut', null, never],
      ['Copy', null, never],
      ['Paste', null, never],
      ['Clear', null, never],
    ] },
    { title: 'View', items: [
      ['by Name', () => { expSort = 'name'; openItem('projects'); }, null, () => expSort === 'name'],
      ['by Date', () => { expSort = 'date'; openItem('projects'); }, null, () => expSort === 'date'],
    ] },
    { title: 'Special', items: [
      ['Clean Up',    closeWindow, windowUp],
      ['Empty Trash', () => { dialog = ['The Trash is empty.']; }],
      ['Eject',       () => toggleFloppy(), () => !floppyOut],
      null,
      ['Restart',     restart],
      ['Shut Down',   () => togglePower()],
    ] },
  ];
  const ABOUT = options.about || [
    "*javi's Macintosh",
    'javiercunat.com',
    '',
    'Apple Macintosh 128K (M0001)',
    'January 1984',
    '68000 at 8 MHz, 128K memory',
    '9-inch screen, 400K disk',
    '',
    '3D model by Daz on Sketchfab',
    'CC BY-NC 4.0',
  ];
  const BAR_H = 32, ITEM_H = 21, DIVIDER_H = 9;
  const MENU_FONT = `bold 15px ${FONT}`;
  let menuOpen = -1;          // index into MENUS, or -1
  let menuHover = -1;         // index of the item under the pointer in the open menu

  // Where each title sits in the bar, and how big its drop-down is.
  let menuGeometry = null;
  function layoutMenus() {
    if (menuGeometry) return menuGeometry;
    sctx.save();
    let x = 50;
    menuGeometry = MENUS.map((menu) => {
      sctx.font = `bold 18px ${FONT}`;
      const tw = menu.title ? sctx.measureText(menu.title).width : 16;
      const tx = menu.title ? x : 14;
      if (menu.title) x += tw + 30;
      sctx.font = MENU_FONT;
      const w = Math.max(...menu.items.filter(Boolean).map(it => sctx.measureText(it[0]).width)) + 44;
      const h = menu.items.reduce((sum, it) => sum + (it ? ITEM_H : DIVIDER_H), 0) + 6;
      return { tx, tw, x: Math.min(tx - 10, SCREEN_W - w - 6), w, h };
    });
    sctx.restore();
    return menuGeometry;
  }
  const itemEnabled = (it) => !!it && !!it[1] && (!it[2] || it[2]());

  function drawMenuBar(ctx) {
    const geo = layoutMenus();
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, SCREEN_W, BAR_H);
    ctx.fillStyle = '#000'; ctx.fillRect(0, BAR_H - 2, SCREEN_W, 2);
    ctx.textAlign = 'left';
    MENUS.forEach((menu, i) => {
      const g = geo[i];
      const open = i === menuOpen;
      if (open) { ctx.fillStyle = '#000'; ctx.fillRect(g.tx - 10, 0, g.tw + 20, BAR_H - 2); }
      ctx.fillStyle = open ? '#fff' : '#000';
      if (menu.title) {
        ctx.font = `bold 18px ${FONT}`;
        ctx.fillText(menu.title, g.tx, 22);
      } else {
        ctx.fillRect(g.tx, 8, 16, 18);
      }
    });
    ctx.fillStyle = '#000';
    ctx.font = `16px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText(clockText(), SCREEN_W - 14, 22);
    ctx.textAlign = 'left';
  }

  function drawOpenMenu(ctx) {
    if (menuOpen < 0) return;
    const g = layoutMenus()[menuOpen];
    const top = BAR_H - 2;
    ctx.fillStyle = '#000'; ctx.fillRect(g.x + 3, top + 3, g.w, g.h);       // hard shadow
    ctx.fillStyle = '#fff'; ctx.fillRect(g.x, top, g.w, g.h);
    ctx.strokeStyle = '#000'; ctx.lineWidth = 2; ctx.strokeRect(g.x, top, g.w, g.h);
    ctx.font = MENU_FONT;
    let y = top + 4;
    MENUS[menuOpen].items.forEach((it, i) => {
      if (!it) {
        ctx.fillStyle = '#000';
        for (let dx = 2; dx < g.w - 2; dx += 4) ctx.fillRect(g.x + dx, y + 4, 2, 1);   // dotted divider
        y += DIVIDER_H;
        return;
      }
      const on = itemEnabled(it);
      const lit = on && i === menuHover;
      if (lit) { ctx.fillStyle = '#000'; ctx.fillRect(g.x + 1, y, g.w - 2, ITEM_H); }
      ctx.fillStyle = lit ? '#fff' : on ? '#000' : '#9a9a9a';
      if (it[3] && it[3]()) ctx.fillText('✓', g.x + 8, y + 15);
      ctx.fillText(it[0], g.x + 26, y + 15);
      y += ITEM_H;
    });
  }

  // The item of the open menu under a point, or -1.
  function menuItemAt(pt) {
    if (menuOpen < 0) return -1;
    const g = layoutMenus()[menuOpen];
    if (pt.x < g.x || pt.x > g.x + g.w) return -1;
    let y = BAR_H + 2;
    const items = MENUS[menuOpen].items;
    for (let i = 0; i < items.length; i++) {
      const h = items[i] ? ITEM_H : DIVIDER_H;
      if (items[i] && pt.y >= y && pt.y < y + h) return i;
      y += h;
    }
    return -1;
  }
  // The menu title under a point, or -1.
  function menuTitleAt(pt) {
    if (pt.y < 0 || pt.y > BAR_H + 2) return -1;
    return layoutMenus().findIndex(g => pt.x >= g.tx - 12 && pt.x <= g.tx + g.tw + 12);
  }

  // A plain alert box in the middle of the screen; any click puts it away.
  function drawDialog(ctx) {
    if (!dialog) return;
    const w = 300, h = 60 + dialog.length * 20;
    const x = (SCREEN_W - w) / 2, y = (SCREEN_H - h) / 2 - 6;
    ctx.fillStyle = '#000'; ctx.fillRect(x + 4, y + 4, w, h);
    ctx.fillStyle = '#fff'; ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 2; ctx.strokeRect(x, y, w, h);
    ctx.lineWidth = 1; ctx.strokeRect(x + 5.5, y + 5.5, w - 11, h - 11);
    drawLines(ctx, x + 24, y + 38, dialog);
    const bw = 62, bh = 22, bx = x + w - bw - 20, by = y + h - bh - 16;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 7); ctx.stroke();
    ctx.fillStyle = '#000';
    ctx.font = `bold 14px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('OK', bx + bw / 2, by + 16);
    ctx.textAlign = 'left';
  }

  // Icons are drawn in `fg` on `bg` so a selected icon can simply be inverted.
  function drawFolderIcon(ctx, cx, cy, fg, bg) {
    ctx.fillStyle = bg; ctx.strokeStyle = fg; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.rect(cx - 22, cy - 18, 22, 8); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.rect(cx - 22, cy - 12, 44, 30); ctx.fill(); ctx.stroke();
  }
  function drawDocIcon(ctx, cx, cy, fg, bg) {
    ctx.fillStyle = bg; ctx.strokeStyle = fg; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - 15, cy - 20); ctx.lineTo(cx + 5, cy - 20); ctx.lineTo(cx + 15, cy - 10);
    ctx.lineTo(cx + 15, cy + 20); ctx.lineTo(cx - 15, cy + 20); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx + 5, cy - 20); ctx.lineTo(cx + 5, cy - 10); ctx.lineTo(cx + 15, cy - 10);
    ctx.stroke();
    ctx.fillStyle = fg;
    for (let i = 0; i < 4; i++) ctx.fillRect(cx - 9, cy - 4 + i * 6, i === 3 ? 10 : 18, 2);
  }
  function drawCardIcon(ctx, cx, cy, fg, bg) {
    ctx.fillStyle = bg; ctx.strokeStyle = fg; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.rect(cx - 22, cy - 15, 44, 30); ctx.fill(); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - 22, cy - 15); ctx.lineTo(cx, cy + 2); ctx.lineTo(cx + 22, cy - 15);
    ctx.stroke();
  }
  function drawTrash(ctx, cx, cy) {
    ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.rect(cx - 15, cy - 14, 30, 32); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.rect(cx - 19, cy - 20, 38, 6); ctx.fill(); ctx.stroke();
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(cx - 7 + i * 7, cy - 9);
      ctx.lineTo(cx - 7 + i * 7, cy + 13);
      ctx.stroke();
    }
  }
  function drawIconLabel(ctx, cx, cy, text, selected) {
    ctx.font = `bold 14px ${FONT}`;
    ctx.textAlign = 'center';
    const tw = ctx.measureText(text).width;
    ctx.fillStyle = selected ? '#000' : '#fff';
    ctx.fillRect(cx - tw / 2 - 4, cy + 24, tw + 8, 17);
    ctx.fillStyle = selected ? '#fff' : '#000';
    ctx.fillText(text, cx, cy + 37);
    ctx.textAlign = 'left';
  }

  // The dither background is ~24,000 tiny rectangles, so it is painted once
  // into its own canvas and stamped from there.
  let ditherCache = null;
  function drawDesktopBackground(ctx) {
    if (!ditherCache) {
      ditherCache = document.createElement('canvas');
      ditherCache.width = CANVAS_W;
      ditherCache.height = CANVAS_H;
      const g = ditherCache.getContext('2d');
      g.setTransform(VIEW.sx, 0, 0, VIEW.sy, VIEW.x, VIEW.y);
      drawDither(g, 0, 0, SCREEN_W, SCREEN_H);
    }
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(ditherCache, 0, 0);
    ctx.restore();
  }

  function drawDesktop(ctx) {
    drawDesktopBackground(ctx);
    drawMenuBar(ctx);
    for (const it of ITEMS) {
      if (!it.icon) continue;
      const sel = screenState === 'open' && current === it;
      it.icon(ctx, ICON_X, it.iconY, sel ? '#fff' : '#000', sel ? '#000' : '#fff');
      drawIconLabel(ctx, ICON_X, it.iconY, it.label, sel);
    }
    drawTrash(ctx, ICON_X, TRASH_Y);
    drawIconLabel(ctx, ICON_X, TRASH_Y, 'Trash', false);
  }

  function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }

  // Zooms a window out of its desktop icon, then hands the inner area to
  // `item.draw(ctx, x, y, w)` once it has finished opening.
  function drawWindow(ctx, item, animT) {
    const t = easeOutCubic(Math.min(1, animT));
    const sx = ICON_X - 20, sy = item.iconY - 20, sw = 40, sh = 40;
    const x = sx + (WIN.x - sx) * t;
    const y = sy + (WIN.y - sy) * t;
    const w = sw + (WIN.w - sw) * t;
    const h = sh + (WIN.h - sh) * t;

    // hard drop shadow, then the window itself
    ctx.fillStyle = '#000';
    ctx.fillRect(x + 3, y + 3, w, h);
    ctx.fillStyle = '#fff';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, w, h);
    if (animT < 1) return;

    // title bar: pinstripes, close box, centred title
    const titleH = TITLE_H;
    ctx.lineWidth = 1;
    for (let i = 4; i < titleH - 3; i += 2) {
      ctx.beginPath();
      ctx.moveTo(x + 3, y + i + 0.5);
      ctx.lineTo(x + w - 3, y + i + 0.5);
      ctx.stroke();
    }
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x, y + titleH); ctx.lineTo(x + w, y + titleH); ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.fillRect(x + 8, y + 4, 12, 12);
    ctx.strokeRect(x + 9, y + 5, 10, 10);

    ctx.font = `bold 14px ${FONT}`;
    const tw = ctx.measureText(item.label).width;
    ctx.fillStyle = '#fff';
    ctx.fillRect(x + w / 2 - tw / 2 - 8, y + 2, tw + 16, titleH - 4);
    ctx.fillStyle = '#000';
    ctx.textAlign = 'center';
    ctx.fillText(item.label, x + w / 2, y + 15);
    ctx.textAlign = 'left';

    item.draw(ctx, x, y + titleH, w);
  }

  function drawInfoStrip(ctx, x, y, w, text) {
    ctx.fillStyle = '#000';
    ctx.font = `12px ${FONT}`;
    ctx.fillText(text, x + 12, y + 17);
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x, y + 26); ctx.lineTo(x + w, y + 26); ctx.stroke();
  }

  // Company logos for the Projects rows, loaded from /logos/<name>.png.
  // Rows without one (or whose image hasn't arrived yet) get a document icon.
  const logoImages = {};
  for (const p of PROJECTS) {
    if (!p.logo || logoImages[p.logo]) continue;
    const img = new Image();
    img.src = `/logos/${p.logo}.png`;
    logoImages[p.logo] = img;
  }
  function drawLogo(ctx, img, x, y, boxW, boxH) {
    const s = Math.min(boxW / img.naturalWidth, boxH / img.naturalHeight);
    const w = img.naturalWidth * s, h = img.naturalHeight * s;
    ctx.drawImage(img, x + (boxW - w) / 2, y + (boxH - h) / 2, w, h);
  }

  function drawProjects(ctx, x, y, w) {
    drawInfoStrip(ctx, x, y, w, `${PROJECTS.length} items, by ${expSort}`);
    const rows = expSort === 'name'
      ? PROJECTS.slice().sort((p, q) => p.name.localeCompare(q.name))
      : PROJECTS;   // the list is written newest first
    rows.forEach((p, i) => {
      const rowY = y + 52 + i * 41;
      const img = p.logo && logoImages[p.logo];
      if (img && img.complete && img.naturalWidth) drawLogo(ctx, img, x + 10, rowY - 15, 44, 28);
      else drawDocIcon2(ctx, x + 23, rowY - 13);
      ctx.fillStyle = '#000';
      ctx.font = `bold 13px ${FONT}`;
      ctx.fillText(p.name, x + 64, rowY - 2);
      ctx.font = `12px ${FONT}`;
      ctx.fillText(p.desc, x + 64, rowY + 13);
    });
  }
  function drawDocIcon2(ctx, x, y) {
    ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x, y); ctx.lineTo(x + 12, y); ctx.lineTo(x + 18, y + 6);
    ctx.lineTo(x + 18, y + 24); ctx.lineTo(x, y + 24); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + 12, y); ctx.lineTo(x + 12, y + 6); ctx.lineTo(x + 18, y + 6);
    ctx.stroke();
  }

  function drawLines(ctx, x, y, lines) {
    ctx.fillStyle = '#000';
    let cy = y;
    for (const line of lines) {
      if (line === '') { cy += 12; continue; }
      const bold = line.startsWith('*');
      ctx.font = `${bold ? 'bold 16px' : '13px'} ${FONT}`;
      ctx.fillText(bold ? line.slice(1) : line, x, cy);
      cy += bold ? 26 : 20;
    }
  }

  // A small ASCII portrait for the Read Me, generated from a photo.
  const PORTRAIT = [
    "         ....:::::..         ",
    "       .*@@@@@@@@@@@#+.      ",
    "      *@@@@@@@@@@@@@@@@*     ",
    "    .@@@@@@@@@@@@@@@@@@@#:   ",
    "   .+@@@@@@@@@@@@@@@@@@@@@.  ",
    "   @@@@@@@@@@@@@@##@@@@@@@@. ",
    "  .@@@@@@@@@+-=::::.-:+@@@@# ",
    "  +@@@@%::::............@@@@ ",
    " .#@@@@+:++**+:..:=--::.#@@#.",
    "  *@@@@-@@###@+:.-#@@#%-+@@% ",
    " .-#%@+:+++=-=%:.:-++=-.-@+: ",
    "  .+*@=:-::::=*::::::::.-+.  ",
    "   =@%---::::*=:.::..::.-=:  ",
    "   .+*:-+=-:=%%*--::-:::::.  ",
    "    .@=:*=:+*+===::--:::.    ",
    "     =%:++:-%*=::==+::::     ",
    "      .:=*+-=*+=+=:.::-      ",
    "       :*+*+=---:::::-.      ",
    "       :%*%*+=-::::::-.      ",
    "     .*=+*%####%%+-:::.      ",
    "    .@@+-++*%**+-::::.**     ",
    "   :@@@@==--+++*-::::.:@@.   ",
  ];
  // Rendered once to its own canvas on a fixed character grid, so it looks
  // the same whatever monospace font the browser picks.
  const PORTRAIT_CW = 4.2, PORTRAIT_LH = 6.8;   // logical size of one character cell
  const portraitCanvas = (() => {
    const S = 4;   // oversample so it stays crisp when zoomed in
    const cols = PORTRAIT[0].length, rows = PORTRAIT.length;
    const c = document.createElement('canvas');
    c.width = Math.ceil(cols * PORTRAIT_CW * S);
    c.height = Math.ceil(rows * PORTRAIT_LH * S);
    const g = c.getContext('2d');
    g.fillStyle = '#000';
    g.font = `bold ${PORTRAIT_LH * S * 1.05}px monospace`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    PORTRAIT.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) {
        if (row[i] !== ' ') g.fillText(row[i], (i + 0.5) * PORTRAIT_CW * S, (j + 0.5) * PORTRAIT_LH * S);
      }
    });
    return c;
  })();

  function drawReadMe(ctx, x, y, w) {
    const pw = PORTRAIT[0].length * PORTRAIT_CW;
    const ph = PORTRAIT.length * PORTRAIT_LH;
    ctx.drawImage(portraitCanvas, x + 14, y + 12, pw, ph);
    drawLines(ctx, x + 14 + pw + 14, y + 66, [
      "*hi, i'm javi.",
      '',
      "i'm a cs student at stanford.",
      'i grew up in miami.',
    ]);
    drawLines(ctx, x + 16, y + 12 + ph + 28, options.readme || [
      'most of what i build sits somewhere',
      'between infra, AI, and products',
      'people actually use.',
      '',
      'the longer version is on the',
      'about page, up in the menu.',
    ]);
  }

  // Rows of the Contact window: [label, text shown, where a click goes].
  const CONTACT = options.contact || [
    ['email',     'javiercunnat@gmail.com',      'mailto:javiercunnat@gmail.com'],
    ['github',    'github.com/javiercunat',      'https://github.com/javiercunat'],
    ['linkedin',  'linkedin.com/in/javiercunat', 'https://linkedin.com/in/javiercunat'],
    ['tiktok',    '@javiercunat',                'https://tiktok.com/@javiercunat'],
    ['instagram', '@javiercunat',                'https://instagram.com/javiercunat'],
  ];
  const TITLE_H = 20;
  const contactRowY = (i) => WIN.y + TITLE_H + 56 + i * 34;   // text baseline of row i

  function drawContact(ctx, x, y, w) {
    drawInfoStrip(ctx, x, y, w, 'say hi');
    CONTACT.forEach(([k, v], i) => {
      const rowY = contactRowY(i);
      ctx.fillStyle = '#000';
      ctx.font = `bold 13px ${FONT}`;
      ctx.fillText(k, x + 16, rowY);
      ctx.font = `13px ${FONT}`;
      ctx.fillText(v, x + 112, rowY);
      ctx.fillRect(x + 112, rowY + 3, ctx.measureText(v).width, 1);   // underlined: it's a link
      ctx.fillRect(x + 16, rowY + 12, w - 32, 1);
    });
  }

  // The Contact row under a point on the glass, if its window is open.
  function contactLinkAt(pt) {
    if (screenState !== 'open' || current.id !== 'contact' || openT < 1) return null;
    if (pt.x < WIN.x + 8 || pt.x > WIN.x + WIN.w - 8) return null;
    const row = CONTACT.find((_, i) => pt.y > contactRowY(i) - 20 && pt.y <= contactRowY(i) + 12);
    return row ? { url: row[2] } : null;
  }

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- APPS: a game-select screen ----------
  // The Apps folder opens like the title menu of an old game: a list of
  // "cartridges" on the left and, on the right, a little attract-mode
  // animation for whichever one is selected. Each preview is drawn on a
  // coarse grid of CELL-sized pixels by its `preview(ctx, t)` function.
  const CELL = 4;
  const PREVIEW = { x: WIN.x + 142, y: WIN.y + TITLE_H + 14, w: 232, h: 172 };
  const cell = (ctx, gx, gy, w = 1, h = 1) =>
    ctx.fillRect(PREVIEW.x + gx * CELL, PREVIEW.y + gy * CELL, w * CELL, h * CELL);
  const sprite = (ctx, gx, gy, rows) => rows.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) if (row[i] === '#') cell(ctx, gx + i, gy + j);
  });

  // crosspost: one video fired at four platforms, over and over.
  function previewCrosspost(ctx, t) {
    const SHOT = 0.6;
    const shots = Math.floor(t / SHOT);
    const k = shots % 4;
    const p = (t % SHOT) / SHOT;
    const targets = ['IG', 'FB', 'TT', 'YT'];
    ctx.fillStyle = '#fff';
    // the video: a block with a play triangle knocked out of it
    cell(ctx, 4, 17, 9, 9);
    ctx.fillStyle = '#000';
    sprite(ctx, 7, 19, ['#', '##', '###', '##', '#']);
    // the four platforms
    targets.forEach((name, i) => {
      const gy = 3 + i * 10;
      const hit = i === k && p > 0.8;
      ctx.fillStyle = '#fff';
      cell(ctx, 42, gy, 12, 7);
      if (!hit) { ctx.fillStyle = '#000'; cell(ctx, 43, gy + 1, 10, 5); }
      ctx.fillStyle = hit ? '#000' : '#fff';
      ctx.font = `bold 13px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(name, PREVIEW.x + 48 * CELL, PREVIEW.y + (gy + 5) * CELL - 1);
      ctx.textAlign = 'left';
    });
    // the shot in flight
    if (p <= 0.8) {
      const q = p / 0.8;
      const gx = 14 + (41 - 14) * q;
      const gy = 21 + ((3 + k * 10 + 3) - 21) * q;
      ctx.fillStyle = '#fff';
      cell(ctx, Math.round(gx) - 2, Math.round(gy), 3, 1);
    }
    ctx.fillStyle = '#fff';
    ctx.font = `11px ${FONT}`;
    ctx.fillText(`POSTED ${String(shots).padStart(4, '0')}`, PREVIEW.x + 10, PREVIEW.y + PREVIEW.h - 9);
  }

  // shark tank tracker: a fin doing laps while the verdicts tick by.
  function previewSharkTank(ctx, t) {
    const WATER = 24;
    ctx.fillStyle = '#fff';
    for (let gx = 0; gx < PREVIEW.w / CELL; gx++) {
      const up = (gx + Math.floor(t * 5)) % 8 < 4;
      cell(ctx, gx, WATER + (up ? 0 : 1));
      if ((gx * 7 + Math.floor(t * 2)) % 11 === 0) cell(ctx, gx, WATER + 5 + (gx % 3) * 3);
    }
    const lap = (t * 9) % 78;
    const fin = ['.....#', '....##', '...###', '..####', '.#####', '######', '######'];
    const gx = Math.round(lap) - 10;
    sprite(ctx, gx, WATER - 7, fin);
    ctx.fillStyle = '#000';
    cell(ctx, gx, WATER, 6, 2);            // the fin cuts a gap in the waterline
    ctx.fillStyle = '#fff';
    ctx.font = `bold 12px ${FONT}`;
    ctx.fillText('WHERE ARE THEY NOW?', PREVIEW.x + 10, PREVIEW.y + 20);
    const verdicts = ['STILL IN BUSINESS', 'ACQUIRED', 'CLOSED', 'NO DEAL, DOING FINE'];
    ctx.font = `11px ${FONT}`;
    const blink = Math.floor(t * 2) % 2 ? '_' : ' ';
    ctx.fillText(`> ${verdicts[Math.floor(t / 1.6) % verdicts.length]}${blink}`, PREVIEW.x + 10, PREVIEW.y + PREVIEW.h - 9);
  }

  const APPS = options.apps || [
    {
      name: 'crosspost',
      lines: ['one video in, four platforms out:', 'reels, facebook, tiktok, shorts.'],
      url: 'https://github.com/JavierCunat/crosspost',
      cta: 'CLICK THE PREVIEW FOR THE CODE',
      preview: previewCrosspost,
    },
    {
      name: 'shark tank tracker',
      lines: ['every shark tank company, and', 'what happened to it after the show.'],
      url: 'https://shark-tank-tracker-orcin.vercel.app',
      preview: previewSharkTank,
    },
  ];
  let appSel = 0;
  let appT = 0;          // seconds the selected preview has been playing
  let appAuto = true;    // cycle through the list until someone picks one
  const appRowY = (i) => WIN.y + TITLE_H + 50 + i * 30;   // text baseline of row i

  function drawApps(ctx, x, y, w) {
    const h = WIN.h - TITLE_H;
    ctx.fillStyle = '#000';
    ctx.fillRect(x + 1, y + 1, w - 2, h - 2);

    // the list
    ctx.fillStyle = '#fff';
    ctx.font = `11px ${FONT}`;
    ctx.fillText('SELECT', x + 14, y + 22);
    APPS.forEach((app, i) => {
      const rowY = appRowY(i);
      const on = i === appSel;
      if (on) {
        ctx.fillStyle = '#fff';
        ctx.fillRect(x + 8, rowY - 14, 124, 20);
      }
      ctx.fillStyle = on ? '#000' : '#fff';
      ctx.font = `bold 11px ${FONT}`;
      const words = app.name.length > 15 ? app.name.replace(/\s+\S+$/, '') : app.name;
      ctx.fillText(words.toUpperCase(), x + 14, rowY);
    });

    // the preview "screen"
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.strokeRect(PREVIEW.x - 3, PREVIEW.y - 3, PREVIEW.w + 6, PREVIEW.h + 6);
    const app = APPS[appSel];
    ctx.save();
    ctx.beginPath();
    ctx.rect(PREVIEW.x, PREVIEW.y, PREVIEW.w, PREVIEW.h);
    ctx.clip();
    app.preview(ctx, reduceMotion ? 1.1 : appT);
    ctx.restore();

    // what it is
    const ty = PREVIEW.y + PREVIEW.h + 26;
    ctx.fillStyle = '#fff';
    ctx.font = `bold 14px ${FONT}`;
    ctx.fillText(app.name, x + 14, ty);
    ctx.font = `12px ${FONT}`;
    app.lines.forEach((line, i) => ctx.fillText(line, x + 14, ty + 20 + i * 16));
    const flash = reduceMotion || Math.floor(appT * 1.5) % 2 === 0;
    if (app.url) {
      if (flash) {
        ctx.font = `bold 12px ${FONT}`;
        ctx.fillText(app.cta || 'CLICK THE PREVIEW TO PLAY', x + 14, ty + 62);
      }
    } else if (app.note) {
      ctx.fillText(app.note, x + 14, ty + 62);
    }
  }

  // What a click inside the Apps window would do.
  function appTargetAt(pt) {
    if (screenState !== 'open' || current.id !== 'apps' || openT < 1) return null;
    const i = APPS.findIndex((_, i) =>
      pt.x > WIN.x + 6 && pt.x < WIN.x + 136 && pt.y > appRowY(i) - 18 && pt.y <= appRowY(i) + 12);
    if (i >= 0 && i !== appSel) return { app: i };
    const url = APPS[appSel].url;
    if (url && pt.x > PREVIEW.x && pt.x < PREVIEW.x + PREVIEW.w &&
        pt.y > PREVIEW.y && pt.y < PREVIEW.y + PREVIEW.h) return { url };
    return null;
  }

  // Screensaver: a warp starfield, in the spirit of After Dark. The Trash
  // opens it, and it also kicks in after a while without a click on the
  // glass; any click there wakes it.
  const SCREENSAVER_AFTER = 75;   // seconds
  const STARS = Array.from({ length: 90 }, () => ({
    x: Math.random() * 2 - 1, y: Math.random() * 2 - 1, z: Math.random(),
  }));
  function drawStars(ctx, dt) {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, SCREEN_W, SCREEN_H);
    ctx.fillStyle = '#fff';
    for (const s of STARS) {
      s.z -= dt * 0.35;
      if (s.z <= 0.02) { s.x = Math.random() * 2 - 1; s.y = Math.random() * 2 - 1; s.z = 1; }
      const px = SCREEN_W / 2 + (s.x / s.z) * SCREEN_W * 0.5;
      const py = SCREEN_H / 2 + (s.y / s.z) * SCREEN_H * 0.5;
      if (px < 0 || px > SCREEN_W || py < 0 || py > SCREEN_H) { s.z = 0; continue; }
      const r = s.z < 0.3 ? 4 : 2;
      ctx.fillRect(Math.round(px / 2) * 2, Math.round(py / 2) * 2, r, r);
    }
  }

  function drawBoot(ctx, t) {
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, SCREEN_W, SCREEN_H);
    if (t > 0.3) {
      const alpha = Math.min(1, (t - 0.3) / 0.4);
      ctx.globalAlpha = alpha;
      const cx = SCREEN_W / 2, cy = SCREEN_H / 2;
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 3;
      ctx.strokeRect(cx - 30, cy - 36, 60, 72);
      ctx.strokeRect(cx - 22, cy - 28, 44, 36);
      ctx.fillStyle = '#000';
      ctx.beginPath(); ctx.arc(cx - 10, cy - 14, 2.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(cx + 10, cy - 14, 2.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(cx, cy - 4, 8, 0, Math.PI); ctx.stroke();
      ctx.fillRect(cx - 8, cy + 22, 16, 2);
      ctx.globalAlpha = 1;
    }
  }

  // Switched off: the picture collapses to a bright line, then to a dot that
  // fades, the way a CRT loses its image. After that the glass is just dark.
  function drawOff(ctx, t) {
    ctx.fillStyle = '#0b0b0a';
    ctx.fillRect(0, 0, SCREEN_W, SCREEN_H);
    if (t >= 1) return;
    const cx = SCREEN_W / 2, cy = SCREEN_H / 2;
    ctx.fillStyle = '#fff';
    if (t < 0.35) {
      const k = 1 - t / 0.35;                       // picture squashing down to a line
      const h = Math.max(3, SCREEN_H * k * k * k);
      ctx.fillRect(0, cy - h / 2, SCREEN_W, h);
    } else if (t < 0.6) {
      const k = 1 - (t - 0.35) / 0.25;              // line pulling in to a dot
      const w = Math.max(6, SCREEN_W * k * k);
      ctx.fillRect(cx - w / 2, cy - 1.5, w, 3);
    } else {
      ctx.globalAlpha = 1 - (t - 0.6) / 0.4;        // dot fading out
      ctx.beginPath(); ctx.arc(cx, cy, 3.5, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  let crtOverlay = null;
  let screenUploads = 0;
  let frames = 0;
  let lastTriangles = 0;   // triangles drawn in the latest frame (the Mac is tens of thousands)
  let pixelSample = '';    // filled in once by samplePixels(), a few seconds in

  // The screen is only repainted (and re-sent to the GPU) when what it shows
  // has changed, or — while something on it is moving — about 30 times a
  // second. Sitting on the desktop costs nothing per frame.
  let lastScreenKey = '';
  let sinceScreenDraw = 0;
  function screenIsMoving() {
    if (screenState === 'boot' || screenState === 'stars') return true;
    if (screenState === 'off') return offT < 1;
    if (screenState === 'open' && openT < 1) return true;
    return screenState === 'open' && current.id === 'apps' && !reduceMotion;
  }
  function screenKey() {
    const logosIn = Object.values(logoImages).filter(i => i.complete).length;
    return [screenState, current && current.id, openT >= 1, offT >= 1, appSel, clockText(), logosIn,
      menuOpen, menuHover, dialog && dialog.length, expSort, floppyOut].join('|');
  }
  function updateScreen(dt) {
    sinceScreenDraw += dt;
    const key = screenKey();
    const changed = key !== lastScreenKey;
    if (!changed && !(screenIsMoving() && sinceScreenDraw >= 1 / 30)) return;
    drawScreen(sinceScreenDraw);
    lastScreenKey = key;
    sinceScreenDraw = 0;
  }

  function drawScreen(dt) {
    sctx.setTransform(1, 0, 0, 1, 0, 0);
    sctx.fillStyle = '#000';
    sctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    sctx.setTransform(VIEW.sx, 0, 0, VIEW.sy, VIEW.x, VIEW.y);

    if (screenState === 'boot') {
      drawBoot(sctx, bootT);
    } else if (screenState === 'off') {
      drawOff(sctx, offT);
    } else if (screenState === 'stars') {
      drawStars(sctx, dt);
    } else {
      drawDesktop(sctx);
      if (screenState === 'open') drawWindow(sctx, current, openT);
      drawDialog(sctx);
      drawOpenMenu(sctx);
    }

    // Scanlines + vignette, painted once and stamped over every frame
    if (!crtOverlay) {
      crtOverlay = document.createElement('canvas');
      crtOverlay.width = CANVAS_W;
      crtOverlay.height = CANVAS_H;
      const g = crtOverlay.getContext('2d');
      g.setTransform(VIEW.sx, 0, 0, VIEW.sy, VIEW.x, VIEW.y);
      g.globalAlpha = 0.08;
      g.fillStyle = '#000';
      for (let y = 0; y < SCREEN_H; y += 3) g.fillRect(0, y, SCREEN_W, 1);
      g.globalAlpha = 1;
      const grad = g.createRadialGradient(
        SCREEN_W/2, SCREEN_H/2, SCREEN_W * 0.3,
        SCREEN_W/2, SCREEN_H/2, SCREEN_W * 0.7
      );
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(1, 'rgba(0,0,0,0.35)');
      g.fillStyle = grad;
      g.fillRect(0, 0, SCREEN_W, SCREEN_H);
    }
    sctx.setTransform(1, 0, 0, 1, 0, 0);
    sctx.drawImage(crtOverlay, 0, 0);

    screenTex.needsUpdate = true;
    screenUploads++;
  }

  // ---------- INTERACTION ----------
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const TARGET = new THREE.Vector3(0, 0.6, 0);   // orbit pivot / lookAt point
  const canvas = renderer.domElement;

  // Where on the logical screen a ray hit landed, or null if we can't tell.
  function screenPoint(hit) {
    if (!hit || !hit.uv) return null;
    const uv = hit.uv.clone();
    screenTex.updateMatrix();
    screenTex.transformUv(uv);
    return {
      x: (uv.x * CANVAS_W - VIEW.x) / VIEW.sx,
      y: (uv.y * CANVAS_H - VIEW.y) / VIEW.sy,
    };
  }
  function iconAt(pt) {
    if (!pt) return null;
    return ITEMS.find(it => it.icon &&
      Math.abs(pt.x - ICON_X) < 44 && pt.y > it.iconY - 24 && pt.y < it.iconY + 42) || null;
  }

  // What a click at this point of the glass would do: an ITEM to open,
  // 'close', 'wake', or null for nothing.
  function screenTarget(hit) {
    if (screenState === 'boot' || screenState === 'off') return null;
    if (screenState === 'stars') return 'wake';
    const pt = screenPoint(hit);
    if (!pt) return null;
    if (dialog) return 'dismiss';
    if (menuOpen >= 0) {
      const item = menuItemAt(pt);
      if (item >= 0) return itemEnabled(MENUS[menuOpen].items[item]) ? { menuItem: item } : null;
    }
    const title = menuTitleAt(pt);
    if (title >= 0) return { menu: title };
    if (menuOpen >= 0) return 'menu-away';
    if (screenState === 'open' && openT >= 1 &&
        pt.x > WIN.x - 6 && pt.x < WIN.x + 44 && pt.y > WIN.y - 8 && pt.y < WIN.y + 30) return 'close';
    const link = contactLinkAt(pt) || appTargetAt(pt);
    if (link) return link;
    if (Math.abs(pt.x - ICON_X) < 44 && pt.y > TRASH_Y - 24 && pt.y < TRASH_Y + 42) return 'stars';
    return iconAt(pt);
  }

  // The CRT's click behavior. Only the desktop icons open things; the rest
  // of the glass (and the rest of the Mac) does nothing.
  function clickScreen(hit) {
    const target = screenTarget(hit);
    if (!target) return;
    idleT = 0;
    if (target === 'wake') { screenState = current ? 'open' : 'desktop'; return; }
    if (target === 'dismiss') { dialog = null; return; }
    if (target === 'menu-away') { menuOpen = -1; return; }
    if (target.menu !== undefined) {                             // a menu title: open it, or shut it if it's open
      menuOpen = menuOpen === target.menu ? -1 : target.menu;
      menuHover = -1;
      document.getElementById('hint')?.classList.add('hidden');
      return;
    }
    if (target.menuItem !== undefined) {                         // an item in the open menu
      const run = MENUS[menuOpen].items[target.menuItem][1];
      menuOpen = -1;
      menuHover = -1;
      run();
      return;
    }
    if (target === 'stars') { screenState = 'stars'; return; }   // the Trash
    if (target.app !== undefined) {                              // pick a game in Apps
      appSel = target.app;
      appT = 0;
      appAuto = false;
      return;
    }
    if (target.url) {                                            // a Contact row, or an app's preview
      if (target.url.startsWith('mailto:')) window.location.href = target.url;
      else window.open(target.url, '_blank', 'noopener');
      return;
    }
    document.getElementById('hint')?.classList.add('hidden');
    if (target === 'close' || target === current) {   // close box, or its own icon again
      screenState = 'desktop';
      current = null;
      return;
    }
    current = target;
    screenState = 'open';
    openT = 0;
    appT = 0;
  }

  function pointerToNDC(e, rect) {
    pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  // Nearest interactable under the cursor, or null.
  function pickInteractable(e) {
    const rect = canvas.getBoundingClientRect();
    if (e.clientX < rect.left || e.clientX > rect.right ||
        e.clientY < rect.top  || e.clientY > rect.bottom) return null;
    pointerToNDC(e, rect);
    raycaster.setFromCamera(pointer, camera);
    let best = null, bestDist = Infinity;
    for (const it of interactables) {
      const hits = raycaster.intersectObject(it.object, true);
      // With a free camera you can get behind the Mac. The screen only counts
      // hits on the side of the glass that faces out the front (+z); everything
      // else only counts when the click comes from in front.
      if (hits.length && it.from === 'glass' && hits[0].face) {
        const n = hits[0].face.normal.clone().transformDirection(hits[0].object.matrixWorld);
        if (n.z < 0.2) continue;
      }
      if (hits.length && it.from === 'front' && raycaster.ray.direction.z > -0.1) continue;
      if (hits.length && it.from === 'back' && raycaster.ray.direction.z < 0.1) continue;
      if (hits.length && hits[0].distance < bestDist) {
        bestDist = hits[0].distance;
        best = { onClick: it.onClick, isActive: it.isActive, from: it.from, hit: hits[0] };
      }
    }
    return best;
  }

  // ---------- CAMERA CONTROL ----------
  // Drag to orbit, right-drag to pan, wheel / pinch to zoom.
  const controls = new OrbitControls(camera, canvas);
  controls.target.copy(TARGET);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  // Free camera: orbit all the way round and over/under, and pan
  // (right-drag, or two fingers on touch). Only the zoom range is limited.
  controls.enablePan = true;
  controls.panSpeed = 0.8;
  controls.minDistance = 2.5;
  controls.maxDistance = 18;
  controls.rotateSpeed = 0.6;
  controls.zoomSpeed = 0.8;
  controls.update();

  // ---------- INTRO ----------
  // The first time someone lands on the page in a visit, the camera drifts
  // slowly in from the wide view to a close look at the screen. Coming back
  // from another page (or with reduced motion on) it simply starts up close.
  // Touching the controls takes over straight away.
  const INTRO_SECONDS = 5;
  const INTRO_SEEN_KEY = 'mac-intro-seen';
  let intro = null;   // { from, to, t } while the move is playing
  function startIntro() {
    const to = new THREE.Vector3(TARGET.x, TARGET.y + 0.45, TARGET.z + 4.3);
    let seen = false;
    try {
      seen = sessionStorage.getItem(INTRO_SEEN_KEY) === '1';
      sessionStorage.setItem(INTRO_SEEN_KEY, '1');
    } catch { /* storage unavailable: just play it */ }
    if (seen || reduceMotion) {
      camera.position.copy(to);
      controls.update();
      return;
    }
    intro = { from: camera.position.clone(), to, t: 0 };
  }
  controls.addEventListener('start', () => { intro = null; });
  const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

  // Click vs. drag: OrbitControls owns drags; we only treat a near-stationary
  // press-release as a click and raycast it against the interactables.
  let downX = 0, downY = 0, downT = 0;
  function onPointerDown(e) {
    downX = e.clientX; downY = e.clientY; downT = performance.now();
  }
  function onPointerUp(e) {
    const moved = Math.hypot(e.clientX - downX, e.clientY - downY);
    if (moved > 6 || performance.now() - downT > 500) return; // it was a drag/hold
    const hit = pickInteractable(e);
    if (hit) hit.onClick(hit.hit);
  }
  function onMove(e) {
    const over = pickInteractable(e);
    if (menuOpen >= 0) {   // light up the menu item under the pointer
      const pt = over && over.from === 'glass' ? screenPoint(over.hit) : null;
      menuHover = pt ? menuItemAt(pt) : -1;
    }
    const active = over && (!over.isActive || over.isActive(over.hit));
    document.body.style.cursor = active ? 'pointer' : 'default';
  }

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('mousemove', onMove);

  // ---------- THE MOUSE'S BUTTON ----------
  // Any click on the page presses the 3D mouse's button; letting go releases
  // it. A quick tap still holds it down long enough to be seen.
  function onPagePress(e) {
    if (e.button !== 0) return;
    mouseDown = true;
    mouseHoldUntil = performance.now() + 120;
  }
  function onPageRelease(e) {
    if (e.button === 0) mouseDown = false;
  }
  window.addEventListener('pointerdown', onPagePress, true);
  window.addEventListener('pointerup', onPageRelease, true);
  window.addEventListener('pointercancel', onPageRelease, true);

  // ---------- THE KEYBOARD'S KEYS ----------
  // Typing a letter or digit presses the matching key on the 3D keyboard.
  // Goes by the character typed (e.key), so it follows the visitor's layout.
  function keyFor(e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return null;   // leave shortcuts alone
    return e.key.length === 1 ? keys.get(e.key.toUpperCase()) : null;
  }
  function onKeyDown(e) {
    const k = keyFor(e);
    if (!k) return;
    k.held = true;
    k.holdUntil = performance.now() + 110;
  }
  function onKeyUp(e) {
    const k = e.key.length === 1 ? keys.get(e.key.toUpperCase()) : null;
    if (k) k.held = false;
    else for (const other of keys.values()) other.held = false;   // a modifier let go: don't leave keys stuck
  }
  function releaseAllKeys() {
    for (const k of keys.values()) k.held = false;
  }
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', releaseAllKeys);

  // ---------- RESIZE ----------
  const ro = new ResizeObserver(() => {
    const w = container.clientWidth;
    const h = container.clientHeight;
    if (w === 0 || h === 0) return;
    camera.aspect = w / h;
    camera.fov = fovFor(camera.aspect);
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  });
  ro.observe(container);

  // ---------- LOOP ----------
  const clock = new THREE.Clock();
  let raf = 0;

  function animate() {
    if (givenUp) return;
    raf = requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.1);   // a long frame (model parsing) shouldn't skip the boot

    if (screenState === 'boot' && modelReady) {
      bootT += dt * 0.5;
      if (bootT >= 1.2) screenState = 'desktop';
    }
    if (screenState === 'open' && openT < 1) openT = Math.min(1, openT + dt * 2.6);
    if (screenState === 'off' && offT < 1) offT = Math.min(1, offT + dt / 0.7);
    if (screenState === 'open' && current.id === 'apps' && openT >= 1) {
      appT += dt;
      if (appAuto && !reduceMotion && appT > 6) { appSel = (appSel + 1) % APPS.length; appT = 0; }
    }
    if (!reduceMotion && (screenState === 'desktop' || screenState === 'open')) {
      idleT += dt;
      if (idleT > SCREENSAVER_AFTER) { screenState = 'stars'; menuOpen = -1; dialog = null; }
    }
    updateScreen(dt);

    if (keys.size) {
      const now = performance.now();
      for (const k of keys.values()) {
        const want = (k.held || now < k.holdUntil) ? 1 : 0;
        if (k.press === want) continue;
        const step = dt / (want ? 0.03 : 0.07);
        k.press = want ? Math.min(1, k.press + step) : Math.max(0, k.press - step);
        k.node.position.copy(k.rest).addScaledVector(k.travel, k.press);
      }
    }

    const floppyWant = floppyOut ? 1 : 0;
    if (floppyT !== floppyWant) {
      const step = dt / (floppyOut ? 0.32 : 0.4);
      floppyT = floppyOut ? Math.min(1, floppyT + step) : Math.max(0, floppyT - step);
      // out: springs past its stop and settles back; in: a plain push
      const c1 = 1.70158, c3 = c1 + 1, u = floppyT - 1;
      const eased = floppyOut ? 1 + c3 * u * u * u + c1 * u * u : floppyT * floppyT * (3 - 2 * floppyT);
      floppy.position.z = DISK_IN + DISK_TRAVEL * eased;
    }

    if (mouseButton) {
      const want = (mouseDown || performance.now() < mouseHoldUntil) ? 1 : 0;
      if (mousePress !== want) {
        const step = dt / (want ? 0.03 : 0.07);          // snaps down, eases back up
        mousePress = want ? Math.min(1, mousePress + step) : Math.max(0, mousePress - step);
        mouseButton.mesh.position.copy(mouseButton.rest).addScaledVector(mouseButton.travel, mousePress);
      }
    }

    if (intro) {
      intro.t = Math.min(1, intro.t + dt / INTRO_SECONDS);
      camera.position.lerpVectors(intro.from, intro.to, easeInOut(intro.t));
      if (intro.t >= 1) intro = null;
    }
    controls.update();   // applies damping/inertia

    // Drawing on a lost context makes three.js throw (it gets null shaders
    // back), so sit the frame out until the context is back or replaced.
    if (renderer.getContext().isContextLost()) return;
    renderer.render(scene, camera);
    frames++;
    lastTriangles = renderer.info.render.triangles;
    if (!pixelSample && performance.now() - t0 > 5000) pixelSample = samplePixels();
    if (frames === 1 || frames % 30 === 0) {
      note(`rendering: ${frames} frames, model ${modelReady ? 'in' : 'not in yet'}, ${screenUploads} screen uploads`);
      showDebug();
    }
  }
  animate();

  // ---------- SELF-CHECK ----------
  // A few seconds in, look at what actually got drawn. If the Macintosh isn't
  // on screen — nothing rendered, the model never arrived, the camera is
  // somewhere odd, an error was thrown — put the details on the page so the
  // cause can be read straight off a screenshot.
  function samplePixels() {
    try {
      const gl = renderer.getContext();
      const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight;
      const px = new Uint8Array(4);
      let drawn = 0, total = 0;
      for (let j = 1; j <= 5; j++) {
        for (let i = 1; i <= 5; i++) {
          gl.readPixels(Math.floor(W * i / 6), Math.floor(H * j / 6), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
          total++;
          if (px[3] > 0) drawn++;
        }
      }
      return `${drawn}/${total} sample points drawn`;
    } catch (err) {
      return `pixel read failed: ${err.message}`;
    }
  }
  const ALWAYS_SHOW_CHECK = false;   // flip to true to show the self-check box to everyone
  function selfCheck() {
    if (tornDown) return;
    const f = (v) => (Number.isFinite(v) ? v.toFixed(2) : String(v));
    const p = camera.position, t = controls.target;
    const gl = renderer.getContext();
    const box = new THREE.Box3().setFromObject(macGroup);
    let seen = '?';
    try { seen = sessionStorage.getItem(INTRO_SEEN_KEY); } catch { seen = 'blocked'; }
    health = [
      `frames ${frames} · triangles ${lastTriangles} · ${pixelSample || 'pixels not sampled'}`,
      `model ${modelReady ? 'in' : 'NOT in'} · parts ${macGroup.children.length} · size ${f(box.max.x - box.min.x)}x${f(box.max.y - box.min.y)}x${f(box.max.z - box.min.z)}`,
      `camera ${f(p.x)},${f(p.y)},${f(p.z)} → ${f(t.x)},${f(t.y)},${f(t.z)} · fov ${camera.fov} · intro ${intro ? f(intro.t) : 'done'} · seen ${seen}`,
      `canvas ${canvas.clientWidth}x${canvas.clientHeight} css, ${gl.drawingBufferWidth}x${gl.drawingBufferHeight} px · dpr ${window.devicePixelRatio} · lost ${gl.isContextLost()}`,
      (window.__macErrors && window.__macErrors.length) ? `page errors: ${window.__macErrors.slice(0, 4).join(' | ')}` : '',
    ].filter(Boolean).join('\n');
    const looksWrong = frames === 0 || !modelReady || lastTriangles < 1000 || /^0\//.test(pixelSample) ||
      ![p.x, p.y, p.z, t.x, t.y, t.z].every(Number.isFinite) || canvas.clientHeight < 50 ||
      (window.__macErrors && window.__macErrors.length > 0) || retry > 0;
    if (looksWrong || ALWAYS_SHOW_CHECK) forceDebug = true;
    showDebug();
  }
  const checkTimers = [setTimeout(selfCheck, 6500), setTimeout(selfCheck, 15000)];

  let tornDown = false;
  function teardown() {
    if (tornDown) return;
    tornDown = true;
    clearTimeout(lostTimer);
    checkTimers.forEach(clearTimeout);
    cancelAnimationFrame(raf);
    ro.disconnect();
    canvas.removeEventListener('pointerdown', onPointerDown);
    canvas.removeEventListener('pointerup', onPointerUp);
    canvas.removeEventListener('mousemove', onMove);
    window.removeEventListener('pointerdown', onPagePress, true);
    window.removeEventListener('pointerup', onPageRelease, true);
    window.removeEventListener('pointercancel', onPageRelease, true);
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', releaseAllKeys);
    window.removeEventListener('error', onPageError);   // otherwise this whole scene, context included, can never be freed
    controls.dispose();
    // Our two context listeners stay on the canvas on purpose: from now on
    // they refuse any attempt to bring this context back.
    const gl = renderer.getContext();
    if (losses === 0 && !gl.isContextLost()) {
      // A healthy context: free what it holds and hand it back for good.
      pmrem.dispose();
      renderer.dispose();
      try { renderer.forceContextLoss(); } catch { /* already gone */ }
    }
    // A context that has been lost holds nothing to free (and deleting
    // objects from before a loss only makes the browser log errors).
    if (renderer.domElement.parentNode === container) container.removeChild(renderer.domElement);
  }

  return {
    destroy() {
      destroyed = true;
      clearTimeout(reviveTimer);
      if (replacement) replacement.destroy();
      teardown();
    },
  };
}
