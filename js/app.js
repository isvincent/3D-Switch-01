/* =========================================================
   交換器 Switch 立體拆解教室 — 主程式
   Three.js r160 · GSAP 3 · Tone.js（延遲載入）· Web Speech API
   ========================================================= */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Narrator, toSpeech } from './voice.js';
import { toast } from './pwa.js';

const $ = s => document.querySelector(s);
const $$ = s => document.querySelectorAll(s);

/* ---------- 啟動前檢查 ---------- */
function fatal(msg) {
  const l = $('#loading'); l.classList.remove('ready');
  l.querySelector('.sp').style.display = 'none';
  $('#ldMsg').outerHTML = `<p class="err">${msg}</p>`;
  throw new Error(msg);
}
if (typeof gsap === 'undefined') fatal('⚠️ 動畫函式庫載入失敗，請確認網路連線後重新整理。<br>（第一次開啟需要網路，之後即可離線使用）');
{
  const c = document.createElement('canvas');
  if (!(c.getContext('webgl2') || c.getContext('webgl'))) fatal('⚠️ 你的瀏覽器或裝置不支援 WebGL，無法顯示 3D 場景。<br>請改用最新版 Chrome、Edge、Safari 或 Firefox。');
}

const V3 = THREE.Vector3;
gsap.ticker.lagSmoothing(0);
const FF = '"Noto Sans TC","Microsoft JhengHei","PingFang TC",sans-serif';
const wait = ms => new Promise(r => setTimeout(r, ms));
const isMobile = () => innerWidth <= 820 || (innerHeight <= 520 && innerWidth > innerHeight);
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647, (seed - 1) / 2147483646);
const hex = c => '#' + c.toString(16).padStart(6, '0');

/* 效能分級：手機 / 觸控 / 低核心數 → 較低解析度與陰影 */
const LOW = matchMedia('(pointer:coarse)').matches || (navigator.hardwareConcurrency || 8) <= 4 || innerWidth <= 820;
const DPR_MAX = Math.min(devicePixelRatio || 1, LOW ? 1.5 : 2);
let dpr = DPR_MAX;

const narr = new Narrator();

/* ================= 基本場景 ================= */
const stage = $('#stage');
const renderer = new THREE.WebGLRenderer({ antialias: !LOW || devicePixelRatio < 2, powerPreference: 'high-performance' });
renderer.setPixelRatio(dpr);
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.outputColorSpace = THREE.SRGBColorSpace;
stage.appendChild(renderer.domElement);
renderer.domElement.addEventListener('webglcontextlost', e => { e.preventDefault(); toast('⚠️ 繪圖資源暫時中斷，正在恢復…'); });

const labelRenderer = new CSS2DRenderer();
labelRenderer.setSize(innerWidth, innerHeight);
labelRenderer.domElement.className = 'labels';
stage.appendChild(labelRenderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b1220);
scene.fog = new THREE.Fog(0x0b1220, 32, 70);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(renderer), 0.04).texture;
pmrem.dispose();

const camera = new THREE.PerspectiveCamera(48, innerWidth / innerHeight, 0.05, 200);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true; controls.dampingFactor = 0.08;
controls.minDistance = 0.8; controls.maxDistance = 38;
controls.maxPolarAngle = Math.PI * 0.49;
controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };

function homePose() {
  const a = innerWidth / innerHeight, k = a < 0.7 ? 1.95 : a < 1 ? 1.7 : a < 1.4 ? 1.25 : 1;
  return { pos: new V3(9.5 * k, 8.2 * k, 12.5 * k), tgt: new V3(0, 1.3, -1) };
}
{ const h = homePose(); camera.position.copy(h.pos); controls.target.copy(h.tgt); }

/* ================= 工具 ================= */
const M = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.1, ...o });
const maxAniso = Math.min(4, renderer.capabilities.getMaxAnisotropy());
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d'); draw && draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = maxAniso;
  return { canvas: c, ctx, tex };
}
function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
// 共用幾何體快取：大量相同尺寸方塊只建立一次 BoxGeometry
const geoCache = new Map();
const boxGeo = (w, h, d) => { const k = `${w}|${h}|${d}`; let g = geoCache.get(k); if (!g) { g = new THREE.BoxGeometry(w, h, d); geoCache.set(k, g); } return g; };
function box(w, h, d, mat, x = 0, y = 0, z = 0, parent) {
  const m = new THREE.Mesh(boxGeo(w, h, d), mat);
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  parent && parent.add(m); return m;
}
function cyl(rt, rb, h, mat, seg = 24, parent) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  m.castShadow = true; m.receiveShadow = true; parent && parent.add(m); return m;
}
function labelTex(text, sub, bg = '#111827', fg = '#e5e7eb', w = 256, h = 256) {
  return canvasTex(w, h, (g) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(255,255,255,.18)'; g.lineWidth = 4; g.strokeRect(6, 6, w - 12, h - 12);
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `bold ${Math.floor(h * 0.2)}px ${FF}`; g.fillText(text, w / 2, h * (sub ? 0.42 : 0.5));
    if (sub) { g.font = `${Math.floor(h * 0.1)}px ${FF}`; g.fillStyle = '#9ca3af'; g.fillText(sub, w / 2, h * 0.66); }
  }).tex;
}
const pickables = [];
function makePickable(obj, data) { obj.traverse(o => { if (o.isMesh) { Object.assign(o.userData, data); pickables.push(o); } }); }

/* ================= 燈光 ================= */
scene.add(new THREE.HemisphereLight(0xcfe3ff, 0x1a2030, 0.55));
const sun = new THREE.DirectionalLight(0xffffff, 1.5);
sun.position.set(8, 15, 7); sun.castShadow = true;
sun.shadow.mapSize.set(LOW ? 1024 : 2048, LOW ? 1024 : 2048);
Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 50 });
sun.shadow.bias = -0.0004;
scene.add(sun);
const spot = new THREE.SpotLight(0x9bdcff, 70, 0, 0.45, 0.6, 2);
spot.position.set(0, 7.5, 2.5); spot.target.position.set(0, 1.2, 0);
scene.add(spot, spot.target);
const asicLight = new THREE.PointLight(0x38bdf8, 0, 3, 2);
scene.add(asicLight);

/* ================= 房間 ================= */
const RX = 13, RZB = -9;
{
  const tile = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#1b2433'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#212c3e'; g.fillRect(6, 6, w - 12, h - 12);
    for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(255,255,255,${0.015 + rnd() * 0.02})`; g.fillRect(rnd() * w, rnd() * h, 2, 2); }
    g.strokeStyle = '#0d131d'; g.lineWidth = 6; g.strokeRect(0, 0, w, h);
  }).tex;
  tile.wrapS = tile.wrapT = THREE.RepeatWrapping; tile.repeat.set(22, 17);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(26, 20), M(0xffffff, { map: tile, roughness: 0.75, metalness: 0.2 }));
  floor.rotation.x = -Math.PI / 2; floor.position.z = 1; floor.receiveShadow = true; scene.add(floor);

  const wallM = M(0x1e293b, { roughness: 0.9 });
  const back = new THREE.Mesh(new THREE.PlaneGeometry(26, 6.5), wallM);
  back.position.set(0, 3.25, RZB); back.receiveShadow = true; scene.add(back);
  const left = new THREE.Mesh(new THREE.PlaneGeometry(20, 6.5), wallM);
  left.rotation.y = Math.PI / 2; left.position.set(-RX, 3.25, 1); left.receiveShadow = true; scene.add(left);
  const glow = new THREE.MeshBasicMaterial({ color: 0x0ea5e9 });
  box(26, 0.04, 0.04, glow, 0, 0.12, RZB + 0.03, scene);
  box(0.04, 0.04, 20, glow, -RX + 0.03, 0.12, 1, scene);
  box(26, 0.03, 0.03, glow, 0, 5.2, RZB + 0.03, scene);
}

/* ================= 展示台 ================= */
const pedestal = new THREE.Group(); scene.add(pedestal);
{
  const body = cyl(1.4, 1.55, 1.0, M(0x1f2937, { metalness: 0.6, roughness: 0.35 }), 64, pedestal); body.position.y = 0.5;
  const top = cyl(1.45, 1.45, 0.05, M(0x0f172a, { metalness: 0.8, roughness: 0.25 }), 64, pedestal); top.position.y = 1.025;
  const ringM = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.02, 8, 96), ringM); ring.rotation.x = Math.PI / 2; ring.position.y = 1.05; pedestal.add(ring);
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(1.56, 0.025, 8, 96), ringM); ring2.rotation.x = Math.PI / 2; ring2.position.y = 0.02; pedestal.add(ring2);
  const plate = canvasTex(512, 128, (g, w, h) => { g.fillStyle = '#0b1220'; g.fillRect(0, 0, w, h); g.fillStyle = '#7dd3fc'; g.font = `bold 46px ${FF}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('24-Port Gigabit Switch', w / 2, h / 2); }).tex;
  const pl = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.27), new THREE.MeshBasicMaterial({ map: plate })); pl.position.set(0, 0.62, 1.495); pl.rotation.x = -0.12; pedestal.add(pl);
}
const holo = new THREE.Group(); scene.add(holo); holo.position.y = 1.08;
{
  const hm = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false });
  for (let i = 0; i < 3; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(1.75 + i * 0.12, 0.008, 6, 128, Math.PI * (0.6 + i * 0.3)), hm); r.rotation.x = Math.PI / 2; r.rotation.z = i * 2; holo.add(r); }
}

/* ================= 交換器模型（可拆解） ================= */
const sw = new THREE.Group(); sw.scale.setScalar(0.42); sw.position.set(0, 1.055, 0); scene.add(sw);
const parts = [], partMap = {};
const cx = i => -1.65 + i * 0.225;      // 每一欄連接埠 x
const ROWY = [0.14, 0.315];              // 下排 / 上排
const ledMats = [];                       // 1..28
const xrayMats = [];

const INFO = {
  top: { name: '機殼上蓋', en: 'Top Cover', layer: '機構', off: [0, 2.6, 0], desc: '金屬外殼保護內部電路，提供電磁屏蔽（EMI），並與風扇共同形成散熱風道。', facts: ['鍍鋅鋼板，接地防靜電', '表面通風孔協助排熱', '拆開前務必斷電並戴防靜電手環'] },
  front: { name: '前面板', en: 'Front Panel & LEDs', layer: '人機介面', off: [0, 0, 2.3], desc: '連接埠開口、系統燈與每埠指示燈。燈號是網管人員判斷狀態最快的方法。', facts: ['恆亮＝已連線（Link）', '閃爍＝正在傳輸（Activity）', '熄滅＝未接線或對方關機'] },
  ports: { name: 'RJ45 連接埠模組', en: 'RJ45 Ports & Magnetics', layer: 'OSI L1 實體層', off: [0, 0.3, 1.2], desc: '24 個 10/100/1000 Mbps 乙太網路埠。後方的網路變壓器（Magnetics）提供電氣隔離與阻抗匹配。', facts: ['使用 Cat5e / Cat6 雙絞線', '最長傳輸距離 100 公尺', '4 個 SFP 籠位可插光纖模組'] },
  sfp: { name: 'SFP 光纖模組', en: 'SFP Transceiver', layer: 'OSI L1 實體層', off: [0.4, 0.2, 2.9], desc: '可熱插拔的光收發器，把電訊號轉為光訊號，常作上行鏈路（Uplink）連到核心交換器。', facts: ['多模光纖：數百公尺', '單模光纖：可達數十公里', '不受電磁干擾'] },
  phy: { name: 'PHY 實體層晶片', en: 'PHY Transceivers', layer: 'OSI L1 實體層', off: [0, 0.6, 0.35], desc: '負責編碼／解碼與訊號調變，把線路上的電壓變化轉成數位位元交給交換晶片，並自動協商速率與雙工模式。', facts: ['Auto-Negotiation 自動協商', '每顆晶片負責 4 個連接埠', 'Auto MDI/MDIX 自動判斷線序'] },
  asic: { name: '交換晶片 ASIC', en: 'Switching ASIC', layer: 'OSI L2 資料連結層（核心）', off: [0, 1.15, 0], desc: '交換器的「大腦」！內含交換矩陣（Switch Fabric）、MAC 位址表（CAM）與封包緩衝區，以硬體電路「線速」查表轉送。', facts: ['24 埠 × 1Gbps × 全雙工 ＝ 48 Gbps 交換容量', 'MAC 表可存 8K～16K 筆', '查表時間只需奈秒等級'] },
  heatsink: { name: '散熱片', en: 'Heatsink', layer: '散熱系統', off: [0, 1.9, 0], desc: '鋁製鰭片增加散熱面積，把 ASIC 高速運作產生的熱導出，配合風扇氣流降溫。', facts: ['鋁合金：輕、導熱佳', '鰭片方向與氣流平行', '晶片與散熱片間塗導熱膏'] },
  cpu: { name: '管理 CPU', en: 'Management CPU', layer: '控制平面', off: [0.2, 0.85, 0], desc: '執行交換器作業系統：Web／CLI 管理介面、SNMP、STP 生成樹、VLAN 設定等控制工作；一般資料轉送交給 ASIC。', facts: ['非網管交換器可能沒有獨立 CPU', '負責「決策規則」而非「搬運資料」', '可透過 SSH / Web 遠端管理'] },
  ram: { name: '記憶體 DRAM', en: 'System Memory', layer: '控制平面', off: [0.5, 0.95, 0.2], desc: '提供 CPU 執行作業系統的工作空間，並保存執行中的設定（running-config）。', facts: ['斷電後內容消失', '封包緩衝多內建在 ASIC 中'] },
  flash: { name: '快閃記憶體 Flash', en: 'Flash Storage', layer: '控制平面', off: [0.1, 0.8, 0.6], desc: '斷電不會遺失資料，儲存韌體（作業系統映像檔）與開機設定（startup-config）。', facts: ['韌體更新會寫入 Flash', '記得「儲存設定」才不會重開後消失'] },
  pcb: { name: '主機板 PCB', en: 'Printed Circuit Board', layer: '電路', off: [0, -0.4, 0], desc: '多層印刷電路板，以銅線路連接各晶片。高速差分走線需精密阻抗控制，確保訊號完整。', facts: ['通常為 6～10 層板', '綠色是防焊漆', '白色文字是絲印標示'] },
  chassis: { name: '底座機殼', en: 'Chassis', layer: '機構', off: [0, -1.3, 0], desc: '承載所有元件的金屬底盤，標準 1U 高度（44.45 mm），可加耳架安裝在 19 吋機櫃。', facts: ['寬 44 cm × 深 25 cm × 高 4.4 cm', '底部腳墊可桌上型放置'] },
  fans: { name: '散熱風扇', en: 'Cooling Fans', layer: '散熱系統', off: [-0.2, 0.55, -1.5], desc: '讓冷空氣由側邊／前方進入、熱空氣由後方排出，依溫度感測自動調速（PWM）。', facts: ['溫度越高轉速越快', '機房採「冷熱通道」配合排風方向', '靜音型交換器採無風扇設計'] },
  psu: { name: '電源供應器 PSU', en: 'Power Supply Unit', layer: '電源', off: [1.3, 0.6, -1.2], desc: '把 100–240V 交流電轉為 12V／3.3V 直流電供各電路使用。PoE 機種電源更大，可經網路線供電。', facts: ['PoE 標準：802.3af/at/bt', '高階機種有備援雙電源'] },
  rear: { name: '後面板', en: 'Rear Panel', layer: '介面', off: [0, 0, -2.5], desc: '電源插座、Console 管理埠（初始設定用）、接地螺絲與排風孔。', facts: ['Console 埠用 RJ45 / USB 轉序列埠', '首次設定 IP 常用 Console 連線'] },
};

function addPart(key, obj, labelY = 0.35) {
  const inf = INFO[key];
  obj.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  sw.add(obj);
  makePickable(obj, { partKey: key });
  const el = document.createElement('div'); el.className = 'plabel'; el.textContent = inf.name;
  el.addEventListener('click', e => { e.stopPropagation(); selectPart(key, true); });
  const lab = new CSS2DObject(el); lab.position.set(0, labelY, 0); lab.visible = false; obj.add(lab);
  const p = { ...inf, key, obj, base: obj.position.clone(), off: new V3(...inf.off), label: lab };
  parts.push(p); partMap[key] = p; return p;
}

// --- 貼圖 ---
const pcbTex = canvasTex(1024, 576, (g, w, h) => {
  g.fillStyle = '#0a5a32'; g.fillRect(0, 0, w, h);
  g.lineWidth = 2;
  for (let i = 0; i < 260; i++) {
    let x = rnd() * w, y = rnd() * h; g.strokeStyle = `rgba(214,178,74,${0.25 + rnd() * 0.35})`;
    g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 4; k++) { if (rnd() < 0.5) x += (rnd() - 0.5) * 220; else y += (rnd() - 0.5) * 140; g.lineTo(x, y); }
    g.stroke();
  }
  for (let i = 0; i < 400; i++) { g.fillStyle = '#c9a646'; g.fillRect(rnd() * w, rnd() * h, 4, 4); }
  g.strokeStyle = '#e5e7eb'; g.lineWidth = 2;
  [[0.43, 0.48, 0.17, 0.3], [0.75, 0.62, 0.08, 0.15]].forEach(([a, b, c, d]) => g.strokeRect(a * w - c * w / 2, b * h - d * h / 2, c * w, d * h));
  g.fillStyle = '#e5e7eb'; g.font = `bold 22px ${FF}`; g.fillText('NETSW-24G  REV 2.1', 30, 40); g.fillText('U1 ASIC', 0.36 * w, 0.28 * h);
  for (const [x, y] of [[20, 20], [w - 20, 20], [20, h - 20], [w - 20, h - 20]]) { g.beginPath(); g.arc(x, y, 9, 0, 7); g.fillStyle = '#d1d5db'; g.fill(); }
}).tex;
const ventTex = canvasTex(512, 300, (g, w, h) => {
  g.fillStyle = '#3f4652'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#20252d';
  for (let r = 0; r < 4; r++) for (let c = 0; c < 18; c++) rr(g, 60 + c * 22, 40 + r * 18, 12, 10, 3), g.fill();
  g.fillStyle = '#9ca3af'; g.font = `bold 20px ${FF}`; g.fillText('NETSW  24G-L2+  Managed Switch', 40, 250);
}).tex;
const logoTex = canvasTex(256, 200, (g, w, h) => {
  g.fillStyle = '#1f2937'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#38bdf8'; g.font = `bold 46px ${FF}`; g.fillText('NETSW', 18, 70);
  g.fillStyle = '#cbd5e1'; g.font = `18px ${FF}`; g.fillText('24-Port Gigabit', 20, 105); g.fillText('Managed Switch', 20, 128);
  g.font = `bold 16px ${FF}`; g.fillText('PWR   SYS   FAN', 20, 185);
}).tex;
const rightTex = canvasTex(256, 200, (g, w, h) => {
  g.fillStyle = '#1f2937'; g.fillRect(0, 0, w, h); g.fillStyle = '#cbd5e1'; g.font = `bold 22px ${FF}`;
  g.fillText('SFP 25–28', 26, 50); g.font = `16px ${FF}`; g.fillText('1G / 10G Uplink', 26, 80);
  g.fillStyle = '#9ca3af'; g.fillText('RESET', 26, 170); g.beginPath(); g.arc(110, 165, 9, 0, 7); g.fillStyle = '#111'; g.fill();
}).tex;
const rearTex = canvasTex(1024, 110, (g, w, h) => {
  g.fillStyle = '#3f4652'; g.fillRect(0, 0, w, h);
  const u = x => (2.2 - x) / 4.4 * w;
  for (const fx of [-1.0, -0.45]) { for (let r = 8; r < 46; r += 7) { g.beginPath(); g.arc(u(fx), h / 2, r, 0, 7); g.strokeStyle = '#1b1f26'; g.lineWidth = 3; g.stroke(); } }
  g.fillStyle = '#e5e7eb'; g.font = `bold 16px ${FF}`; g.fillText('100-240V~ 50/60Hz 1.0A', u(1.65) - 90, 22);
  g.fillText('CONSOLE', u(-1.9) - 36, 22); g.fillText('⏚', u(0.6), 64);
}).tex;

// --- 底座 ---
{
  const g = new THREE.Group(); g.position.set(0, 0.2, 0);
  const m = M(0x4b5563, { metalness: 0.75, roughness: 0.35 }); xrayMats.push(m);
  box(4.4, 0.03, 2.6, m, 0, -0.185, 0, g);
  box(0.03, 0.42, 2.6, m, -2.185, 0.015, 0, g); box(0.03, 0.42, 2.6, m, 2.185, 0.015, 0, g);
  const ear = M(0x6b7280, { metalness: 0.7, roughness: 0.3 });
  box(0.02, 0.4, 0.35, ear, -2.21, 0.01, 1.0, g); box(0.02, 0.4, 0.35, ear, 2.21, 0.01, 1.0, g);
  const foot = M(0x111111, { roughness: 0.9 });
  for (const [x, z] of [[-1.9, -1.1], [1.9, -1.1], [-1.9, 1.1], [1.9, 1.1]]) { const f = cyl(0.12, 0.12, 0.04, foot, 16, g); f.position.set(x, -0.21, z); }
  addPart('chassis', g, 0.4);
}
// --- PCB ---
{
  const g = new THREE.Group(); g.position.set(0, 0.05, -0.05);
  const side = M(0x0a4d2b);
  const mats = [side, side, M(0xffffff, { map: pcbTex, roughness: 0.5 }), side, side, side];
  const b = new THREE.Mesh(new THREE.BoxGeometry(4.25, 0.03, 2.4), mats); g.add(b);
  const capM = M(0x1e3a8a, { roughness: 0.4 });
  const capGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.06, 10);
  for (let i = 0; i < 18; i++) { const c = new THREE.Mesh(capGeo, capM); c.position.set(-1.9 + rnd() * 3.8, 0.045, -0.9 + rnd() * 0.8); g.add(c); }
  addPart('pcb', g, 0.25);
}
// --- ASIC ---
let asicMat;
{
  const g = new THREE.Group(); g.position.set(-0.2, 0.085, -0.15);
  box(0.82, 0.02, 0.82, M(0x14532d), 0, 0, 0, g);
  asicMat = M(0x111827, { map: labelTex('SW-ASIC', '48Gbps Fabric', '#111827'), emissive: 0x38bdf8, emissiveIntensity: 0, roughness: 0.35, metalness: 0.3 });
  const side = M(0x0f172a);
  const chip = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.05, 0.68), [side, side, asicMat, side, side, side]); chip.position.y = 0.035; g.add(chip);
  addPart('asic', g, 0.25);
}
// --- 散熱片 ---
{
  const g = new THREE.Group(); g.position.set(-0.2, 0.15, -0.15);
  const al = M(0xc0c6cf, { metalness: 0.85, roughness: 0.3 });
  box(0.8, 0.03, 0.8, al, 0, 0, 0, g);
  for (let i = 0; i < 13; i++) box(0.022, 0.2, 0.8, al, -0.38 + i * 0.0633, 0.115, 0, g);
  addPart('heatsink', g, 0.4);
}
// --- CPU / RAM / Flash ---
{
  const g = new THREE.Group(); g.position.set(1.15, 0.09, -0.4);
  const s = M(0x1f2937);
  const c = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.04, 0.34), [s, s, M(0xffffff, { map: labelTex('CPU', 'ARM 1GHz') }), s, s, s]); g.add(c);
  addPart('cpu', g, 0.2);
}
{
  const g = new THREE.Group(); g.position.set(1.2, 0.085, 0.12);
  const s = M(0x111827);
  const ramTop = M(0xffffff, { map: labelTex('DDR4', '512MB', '#111827', '#e5e7eb', 256, 110) });
  for (const z of [-0.09, 0.09]) { const c = new THREE.Mesh(boxGeo(0.3, 0.03, 0.13), [s, s, ramTop, s, s, s]); c.position.z = z; g.add(c); }
  addPart('ram', g, 0.2);
}
{
  const g = new THREE.Group(); g.position.set(0.68, 0.085, 0.28);
  const s = M(0x111827);
  g.add(new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.03, 0.15), [s, s, M(0xffffff, { map: labelTex('FLASH', '128MB') }), s, s, s]));
  addPart('flash', g, 0.2);
}
// --- PHY ---
{
  const g = new THREE.Group(); g.position.set(0, 0.09, 0.5);
  const s = M(0x111827);
  const top = M(0xffffff, { map: labelTex('PHY', 'QUAD GbE') });
  for (let k = 0; k < 6; k++) { const c = new THREE.Mesh(boxGeo(0.3, 0.04, 0.3), [s, s, top, s, s, s]); c.position.x = cx(2 * k) + 0.1125; g.add(c); }
  addPart('phy', g, 0.22);
}
// --- 連接埠模組 ---
{
  const g = new THREE.Group(); g.position.set(0, 0, 1.05);
  const metal = M(0xcbd5e1, { metalness: 0.9, roughness: 0.25 });
  const hole = M(0x050505, { roughness: 0.9 });
  const gold = M(0xd4af37, { metalness: 1, roughness: 0.3 });
  for (let c = 0; c < 12; c++) for (const y of ROWY) {
    box(0.2, 0.15, 0.45, metal, cx(c), y, 0, g);
    box(0.155, 0.105, 0.03, hole, cx(c), y, 0.215, g);
    for (let p = 0; p < 4; p++) { const pin = box(0.012, 0.008, 0.02, gold, cx(c) - 0.05 + p * 0.033, y + 0.04, 0.225, g); pin.castShadow = false; }
  }
  for (const x of [1.2, 1.45]) for (const y of ROWY) { box(0.2, 0.12, 0.5, metal, x, y, 0, g); box(0.16, 0.08, 0.03, hole, x, y, 0.24, g); }
  const mag = M(0x0b0b0b);
  for (let k = 0; k < 6; k++) box(0.4, 0.07, 0.14, mag, cx(2 * k) + 0.1125, 0.11, -0.32, g);
  addPart('ports', g, 0.6);
}
// --- SFP 模組 ---
{
  const g = new THREE.Group(); g.position.set(1.2, ROWY[1], 1.2);
  box(0.14, 0.085, 0.76, M(0xe5e7eb, { metalness: 0.9, roughness: 0.2 }), 0, 0, 0, g);
  box(0.1, 0.02, 0.16, M(0x2563eb), 0, 0.05, 0.37, g);
  box(0.12, 0.06, 0.05, M(0x111111), 0, 0, 0.39, g);
  addPart('sfp', g, 0.2);
}
// --- 前面板 + 指示燈 ---
{
  const g = new THREE.Group(); g.position.set(0, 0, 1.3);
  const m = M(0x2b3340, { metalness: 0.6, roughness: 0.4 }); xrayMats.push(m);
  box(4.4, 0.05, 0.03, m, 0, 0.415, 0, g);
  box(4.4, 0.065, 0.03, m, 0, 0.0325, 0, g);
  box(2.725, 0.025, 0.03, m, -0.4125, 0.2275, 0, g);
  box(0.45, 0.025, 0.03, m, 1.325, 0.2275, 0, g);
  box(0.175, 0.325, 0.03, m, 1.0125, 0.2275, 0, g);
  const lb = new THREE.Mesh(new THREE.BoxGeometry(0.425, 0.325, 0.03), [m, m, m, m, M(0xffffff, { map: logoTex }), m]); lb.position.set(-1.9875, 0.2275, 0); g.add(lb);
  const rb = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.325, 0.03), [m, m, m, m, M(0xffffff, { map: rightTex }), m]); rb.position.set(1.875, 0.2275, 0); g.add(rb);
  for (let c = 0; c < 12; c++) {
    for (const [row, y] of [[1, 0.415], [0, 0.033]]) {
      const port = 2 * c + (row ? 1 : 2);
      const lm = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, emissive: 0x000000 });
      ledMats[port] = lm; box(0.06, 0.022, 0.02, lm, cx(c), y, 0.02, g);
    }
  }
  [[1.2, 0.415, 25], [1.45, 0.415, 27], [1.2, 0.033, 26], [1.45, 0.033, 28]].forEach(([x, y, p]) => { const lm = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, emissive: 0 }); ledMats[p] = lm; box(0.06, 0.022, 0.02, lm, x, y, 0.02, g); });
  ledMats.sys = [];
  for (let i = 0; i < 3; i++) { const lm = new THREE.MeshStandardMaterial({ color: 0x14532d, emissive: 0x22c55e, emissiveIntensity: 2 }); ledMats.sys.push(lm); box(0.035, 0.02, 0.02, lm, -2.155 + i * 0.065, 0.11, 0.02, g); }
  addPart('front', g, 0.6);
}
// --- 後面板 ---
{
  const g = new THREE.Group(); g.position.set(0, 0.22, -1.3);
  const m = M(0x3f4652, { metalness: 0.6, roughness: 0.4 }); xrayMats.push(m);
  const b = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.44, 0.03), [m, m, m, m, m, M(0xffffff, { map: rearTex })]); g.add(b);
  box(0.28, 0.18, 0.06, M(0x0b0b0b), 1.65, 0, -0.04, g);
  box(0.18, 0.14, 0.05, M(0x1d4ed8), -1.9, 0, -0.03, g);
  addPart('rear', g, 0.4);
}
// --- 風扇 ---
const fanRotors = [];
{
  const g = new THREE.Group(); g.position.set(0, 0.22, -1.12);
  const fm = M(0x111111, { roughness: 0.6 }), bm = M(0x1f2937, { roughness: 0.5 });
  for (const x of [-1.0, -0.45]) {
    const f = new THREE.Group(); f.position.x = x; g.add(f);
    box(0.38, 0.03, 0.1, fm, 0, 0.175, 0, f); box(0.38, 0.03, 0.1, fm, 0, -0.175, 0, f);
    box(0.03, 0.38, 0.1, fm, 0.175, 0, 0, f); box(0.03, 0.38, 0.1, fm, -0.175, 0, 0, f);
    const rot = new THREE.Group(); f.add(rot);
    const hub = cyl(0.065, 0.065, 0.08, bm, 20, rot); hub.rotation.x = Math.PI / 2;
    for (let k = 0; k < 7; k++) {
      const piv = new THREE.Group(); piv.rotation.z = k * Math.PI * 2 / 7; rot.add(piv);
      const bl = box(0.06, 0.11, 0.012, bm, 0, 0.115, 0, piv); bl.rotation.y = 0.5;
    }
    fanRotors.push(rot);
  }
  addPart('fans', g, 0.35);
}
// --- 電源 ---
{
  const g = new THREE.Group(); g.position.set(1.65, 0.21, -0.62);
  const s = M(0x9ca3af, { metalness: 0.8, roughness: 0.35 });
  const t = labelTex('PSU 12V', '100-240V AC → DC', '#6b7280', '#111827', 256, 256);
  const b = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.32, 1.2), [s, s, M(0xffffff, { map: t, metalness: 0.6, roughness: 0.4 }), s, s, s]); g.add(b);
  box(0.06, 0.04, 0.5, M(0xfacc15), -0.45, -0.1, 0.4, g);
  addPart('psu', g, 0.35);
}
// --- 上蓋 ---
{
  const g = new THREE.Group(); g.position.set(0, 0.455, 0);
  const m = M(0x4b5563, { metalness: 0.7, roughness: 0.35 }); xrayMats.push(m);
  const tm = M(0xffffff, { map: ventTex, metalness: 0.6, roughness: 0.4 }); xrayMats.push(tm);
  g.add(new THREE.Mesh(new THREE.BoxGeometry(4.42, 0.03, 2.62), [m, m, tm, m, m, m]));
  addPart('top', g, 0.25);
}
const selBox = new THREE.BoxHelper(undefined, 0xfacc15); selBox.visible = false; scene.add(selBox);

/* ================= 機櫃 ================= */
const rackLeds = [];
const rack = new THREE.Group(); rack.position.set(-10, 0, -7.7); scene.add(rack);
{
  const fm = M(0x0f172a, { metalness: 0.6, roughness: 0.4 });
  for (const x of [-0.4, 0.4]) for (const z of [-0.48, 0.48]) box(0.05, 2.1, 0.05, fm, x, 1.05, z, rack);
  box(0.85, 0.06, 1.0, fm, 0, 2.1, 0, rack); box(0.85, 0.08, 1.0, fm, 0, 0.04, 0, rack);
  const side = M(0x1e293b, { metalness: 0.4, roughness: 0.6 });
  box(0.02, 2.05, 0.95, side, -0.41, 1.05, 0, rack); box(0.02, 2.05, 0.95, side, 0.41, 1.05, 0, rack); box(0.8, 2.05, 0.02, side, 0, 1.05, -0.48, rack);
  const devs = [[1.78, 1, '路由器 Router', '#1e3a8a'], [1.6, 1, 'Patch Panel', '#374151'], [1.42, 1, 'Core Switch', '#0f766e'], [1.1, 2, 'Web Server', '#27272a'], [0.75, 2, 'File Server', '#27272a'], [0.32, 3, 'UPS 不斷電', '#1c1917']];
  const s = M(0x222831, { metalness: 0.6, roughness: 0.4 });
  for (const [y, u, name, col] of devs) {
    const h = 0.0445 * u * 3.2 - 0.01;
    const t = canvasTex(512, Math.max(64, 64 * u), (g, w, hh) => { g.fillStyle = col; g.fillRect(0, 0, w, hh); g.fillStyle = '#e5e7eb'; g.font = `bold 26px ${FF}`; g.fillText(name, 14, 38); g.fillStyle = 'rgba(0,0,0,.35)'; for (let i = 0; i < 14; i++) g.fillRect(250 + i * 17, 14, 10, hh - 28); }).tex;
    const d = new THREE.Mesh(new THREE.BoxGeometry(0.74, h, 0.85), [s, s, s, s, M(0xffffff, { map: t, roughness: 0.5 }), s]); d.position.set(0, y, 0.03); d.castShadow = true; rack.add(d);
    const n = u === 1 ? 6 : 3;
    for (let i = 0; i < n; i++) { const lm = new THREE.MeshBasicMaterial({ color: 0x22c55e }); const led = box(0.018, 0.018, 0.01, lm, 0.3 - i * 0.03, y + h / 2 - 0.03, 0.46, rack); led.castShadow = false; rackLeds.push(lm); }
  }
  makePickable(rack, { rack: true });
  const t = document.createElement('div'); t.className = 'eptag'; t.innerHTML = '🗄️ <b>機櫃</b>'; const o = new CSS2DObject(t); o.position.set(0, 2.4, 0); rack.add(o);
}

/* ================= 牆面：海報與時鐘、冷氣 ================= */
{
  const t = canvasTex(680, 520, (g, w, h) => {
    g.fillStyle = '#f8fafc'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#0f172a'; g.font = `bold 34px ${FF}`; g.fillText('OSI 七層模型', 24, 50);
    const L = [['7 應用層', 'HTTP、DNS'], ['6 表現層', '編碼、加密'], ['5 會議層', '連線管理'], ['4 傳輸層', 'TCP / UDP'], ['3 網路層', 'IP → 路由器 Router'], ['2 資料連結層', 'MAC → 交換器 Switch ★'], ['1 實體層', '電訊號 → 集線器 Hub']];
    const cols = ['#a78bfa', '#818cf8', '#60a5fa', '#22d3ee', '#fb923c', '#4ade80', '#94a3b8'];
    L.forEach(([a, b], i) => { const y = 72 + i * 62; g.fillStyle = cols[i]; rr(g, 24, y, w - 48, 54, 10); g.fill(); if (i === 5) { g.lineWidth = 6; g.strokeStyle = '#dc2626'; g.stroke(); } g.fillStyle = '#0f172a'; g.font = `bold 26px ${FF}`; g.fillText(a, 44, y + 36); g.font = `24px ${FF}`; g.fillText(b, 300, y + 36); });
  });
  const p = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.6), new THREE.MeshStandardMaterial({ map: t.tex, roughness: 0.8 }));
  p.rotation.y = Math.PI / 2; p.position.set(-RX + 0.02, 2.6, 3.2); scene.add(p);
  box(0.06, 2.75, 3.55, M(0x334155), -RX + 0.01, 2.6, 3.2, scene);
}
const clock = new THREE.Group(); clock.position.set(-RX + 0.05, 4.1, -2.5); clock.rotation.y = Math.PI / 2; scene.add(clock);
let hHand, mHand, sHand;
{
  const face = cyl(0.45, 0.45, 0.05, M(0xf8fafc), 48, clock); face.rotation.x = Math.PI / 2;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.035, 8, 48), M(0x1e293b, { metalness: 0.6 })); clock.add(rim);
  const tickM = M(0x0f172a);
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; box(0.03, 0.08, 0.01, tickM, Math.sin(a) * 0.37, Math.cos(a) * 0.37, 0.03, clock).rotation.z = -a; }
  const mk = (len, w, col, z) => { const piv = new THREE.Group(); piv.position.z = z; clock.add(piv); box(w, len, 0.01, M(col), 0, len / 2 - 0.04, 0, piv); return piv; };
  hHand = mk(0.24, 0.035, 0x0f172a, 0.04); mHand = mk(0.34, 0.025, 0x0f172a, 0.05); sHand = mk(0.38, 0.01, 0xdc2626, 0.06);
}
const acLouver = new THREE.Group();
{
  const ac = new THREE.Group(); ac.position.set(8.5, 4.6, RZB + 0.18); scene.add(ac);
  box(2.0, 0.5, 0.3, M(0xf1f5f9, { roughness: 0.4 }), 0, 0, 0, ac);
  box(0.25, 0.06, 0.01, new THREE.MeshBasicMaterial({ color: 0x22d3ee }), 0.7, 0.12, 0.155, ac);
  acLouver.position.set(0, -0.22, 0.12); ac.add(acLouver);
  box(1.8, 0.02, 0.14, M(0xe2e8f0), 0, 0, 0.06, acLouver);
}

/* ================= 牆面儀表板 ================= */
const displays = [];
function makeDisplay(w, h, pos, rotY, cw, ch, name) {
  const g = new THREE.Group(); g.position.copy(pos); g.rotation.y = rotY; scene.add(g);
  box(w + 0.12, h + 0.12, 0.08, M(0x0a0a0a, { metalness: 0.5, roughness: 0.3 }), 0, 0, 0, g);
  const ct = canvasTex(cw, ch);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: ct.tex, toneMapped: false }));
  scr.position.z = 0.045; g.add(scr);
  const d = { g, ...ct, w: cw, h: ch, name }; displays.push(d);
  makePickable(g, { display: d });
  return d;
}
const D1 = makeDisplay(4.0, 2.3, new V3(-4.8, 3.2, RZB + 0.06), 0, 800, 460, 'traffic');
const D2 = makeDisplay(4.0, 2.3, new V3(0, 3.2, RZB + 0.06), 0, 800, 460, 'mac');
const D3 = makeDisplay(4.0, 2.3, new V3(4.8, 3.2, RZB + 0.06), 0, 800, 460, 'status');

/* ================= 網路端點：電腦、印表機、路由器 ================= */
const EP = [
  { id: 'A', name: 'PC-A', mac: '00:1A:2B:3C:4D:0A', ip: '192.168.1.11', port: 1, color: 0x38bdf8 },
  { id: 'B', name: 'PC-B', mac: '00:1A:2B:3C:4D:0B', ip: '192.168.1.12', port: 2, color: 0xa3e635 },
  { id: 'C', name: 'PC-C', mac: '00:1A:2B:3C:4D:0C', ip: '192.168.1.13', port: 3, color: 0xf472b6 },
  { id: 'D', name: 'PC-D', mac: '00:1A:2B:3C:4D:0D', ip: '192.168.1.14', port: 4, color: 0xfbbf24 },
  { id: 'P', name: '印表機', mac: '00:1A:2B:3C:4D:50', ip: '192.168.1.50', port: 5, color: 0xc084fc },
  { id: 'R', name: '路由器', mac: '00:1A:2B:3C:4D:FE', ip: '192.168.1.254', port: 24, color: 0xfb923c },
];
EP.forEach(e => { e.state = { kind: 'idle', msg: '待機中', t: 0 }; e.rx = 0; e.tx = 0; e.dirty = true; });
const linkPorts = new Set(EP.map(e => e.port));   // 預先計算，避免每幀 EP.some()

function makeEpTag(ep, parent, pos) {
  const el = document.createElement('div'); el.className = 'eptag';
  el.innerHTML = `<b>${ep.name}</b> · Port ${ep.port}`;
  const o = new CSS2DObject(el); o.position.copy(pos); parent.add(o); ep.tagEl = el;
}

const deskWood = M(0x8b6b4a, { roughness: 0.7 }), deskLeg = M(0x374151, { metalness: 0.6, roughness: 0.4 });
const darkM = M(0x0a0a0a), kbM = M(0x1f2937), towerM = M(0x1f2937, { metalness: 0.4 }), chairM = M(0x0f172a, { roughness: 0.6 });
function makeDesk(ep, x, z) {
  const g = new THREE.Group(); g.position.set(x, 0, z);
  g.rotation.y = Math.atan2(4 - x, 12 - z); scene.add(g);
  box(1.5, 0.05, 0.75, deskWood, 0, 0.75, 0, g);
  for (const [lx, lz] of [[-0.7, -0.33], [0.7, -0.33], [-0.7, 0.33], [0.7, 0.33]]) box(0.05, 0.75, 0.05, deskLeg, lx, 0.375, lz, g);
  // 螢幕
  box(0.08, 0.25, 0.05, deskLeg, -0.25, 0.9, -0.2, g);
  box(0.25, 0.02, 0.18, deskLeg, -0.25, 0.785, -0.2, g);
  box(0.66, 0.42, 0.04, darkM, -0.25, 1.17, -0.17, g);
  const ct = canvasTex(512, 320);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.38), new THREE.MeshBasicMaterial({ map: ct.tex, toneMapped: false }));
  scr.position.set(-0.25, 1.17, -0.148); g.add(scr);
  ep.screen = ct;
  // 鍵盤滑鼠
  box(0.45, 0.02, 0.15, kbM, 0.2, 0.785, 0.12, g);
  box(0.06, 0.025, 0.1, kbM, 0.5, 0.785, 0.12, g);
  // 主機
  box(0.22, 0.45, 0.45, towerM, 0.5, 0.25, -0.1, g);
  const pl = new THREE.MeshBasicMaterial({ color: 0x38bdf8 }); box(0.02, 0.02, 0.01, pl, 0.5, 0.42, 0.13, g); ep.pcLed = pl;
  // 椅子
  const ch = new THREE.Group(); ch.position.set(0.2, 0, 0.75); g.add(ch);
  box(0.5, 0.07, 0.48, chairM, 0, 0.46, 0, ch); box(0.48, 0.55, 0.06, chairM, 0, 0.78, 0.24, ch);
  cyl(0.03, 0.03, 0.4, deskLeg, 8, ch).position.y = 0.23; cyl(0.25, 0.25, 0.03, deskLeg, 5, ch).position.y = 0.03;
  makePickable(g, { ep });
  makeEpTag(ep, g, new V3(-0.25, 1.55, -0.17));
  ep.group = g;
  g.updateMatrixWorld(true);
  ep.cableStart = g.localToWorld(new V3(0.5, 0.3, -0.35));
  ep.seat = g.localToWorld(new V3(0.2, 0, 0.75)); ep.seatRot = g.rotation.y + Math.PI;
  return g;
}
makeDesk(EP[0], -6.6, -1.6); makeDesk(EP[1], -6.2, 3.7); makeDesk(EP[2], 6.6, -1.6); makeDesk(EP[3], 6.2, 3.7);

// 印表機
let paper;
{
  const ep = EP[4]; const g = new THREE.Group(); g.position.set(5.2, 0, -6.9); scene.add(g);
  box(0.9, 0.7, 0.6, M(0x374151), 0, 0.35, 0, g);
  box(0.75, 0.35, 0.55, M(0xe5e7eb, { roughness: 0.4 }), 0, 0.88, 0, g);
  box(0.6, 0.02, 0.3, M(0x9ca3af), 0, 0.8, 0.35, g);
  paper = box(0.42, 0.005, 0.3, M(0xffffff), 0, 0.98, 0, g); paper.visible = false;
  const ct = canvasTex(512, 320);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.19), new THREE.MeshBasicMaterial({ map: ct.tex, toneMapped: false }));
  scr.position.set(0.18, 1.06, 0.16); scr.rotation.x = -0.6; g.add(scr); ep.screen = ct;
  ep.pcLed = new THREE.MeshBasicMaterial({ color: 0x22c55e }); box(0.03, 0.03, 0.01, ep.pcLed, -0.3, 1.0, 0.28, g);
  makePickable(g, { ep }); makeEpTag(ep, g, new V3(0, 1.4, 0)); ep.group = g;
  g.updateMatrixWorld(true);
  ep.cableStart = g.localToWorld(new V3(0, 0.3, -0.32));
}
// 路由器（在機櫃）
{
  const ep = EP[5]; ep.group = rack;
  makeEpTag(ep, rack, new V3(0.75, 1.8, 0.4));
  ep.cableStart = new V3(-9.7, 1.78, -7.2);
  ep.pcLed = rackLeds[0];
}

// 網路線
EP.forEach(ep => {
  const S = ep.cableStart, a = Math.atan2(S.z, S.x);
  const ef = new V3(Math.cos(a) * 2.0, 0.035, Math.sin(a) * 2.0);
  const pts = [S.clone(), new V3(S.x, 0.06, S.z), new V3(S.x, 0.035, S.z).lerp(ef, 0.05).setY(0.035),
    new V3().lerpVectors(new V3(S.x, 0.035, S.z), ef, 0.5), ef,
    new V3(Math.cos(a) * 1.6, 0.06, Math.sin(a) * 1.6), new V3(Math.cos(a) * 1.5, 0.35, Math.sin(a) * 1.5)];
  ep.curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  const m = M(ep.color, { roughness: 0.45, emissive: ep.color, emissiveIntensity: 0.15 });
  const t = new THREE.Mesh(new THREE.TubeGeometry(ep.curve, LOW ? 80 : 120, 0.032, 8, false), m); t.castShadow = true; scene.add(t);
  ep.cableMat = m;
});

/* ================= 人物 ================= */
const people = [];
const shoeM = M(0x111111), eyeM = M(0x111111), mouthM = M(0x9f1239);
function makePerson(o) {
  const g = new THREE.Group();
  const skin = M(o.skin || 0xf1c9a0, { roughness: 0.7 }), shirt = M(o.shirt, { roughness: 0.8 }), pants = M(o.pants, { roughness: 0.8 }), hairM = M(o.hair || 0x1f1a17, { roughness: 0.9 });
  const hipY = o.sit ? 0.5 : 0.88;
  const body = new THREE.Group(); g.add(body);
  const legs = [];
  for (const s of [-1, 1]) {
    const hip = new THREE.Group(); hip.position.set(0.1 * s, hipY, 0); body.add(hip);
    const up = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.3, 4, 10), pants); up.position.y = -0.21; hip.add(up);
    const knee = new THREE.Group(); knee.position.y = -0.43; hip.add(knee);
    const lo = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.3, 4, 10), pants); lo.position.y = -0.2; knee.add(lo);
    const ft = new THREE.Mesh(boxGeo(0.11, 0.07, 0.24), shoeM); ft.position.set(0, -0.4, 0.05); knee.add(ft);
    if (o.sit) { hip.rotation.x = -Math.PI / 2; knee.rotation.x = Math.PI / 2; }
    legs.push({ hip, knee });
  }
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.19, 0.36, 6, 14), shirt); torso.position.y = hipY + 0.33; torso.scale.z = 0.75; body.add(torso);
  if (o.tie) box(0.05, 0.28, 0.02, M(o.tie), 0, hipY + 0.42, 0.14, body);
  if (o.badge) box(0.08, 0.1, 0.02, M(0xffffff), 0.1, hipY + 0.45, 0.14, body);
  const head = new THREE.Group(); head.position.y = hipY + 0.86; body.add(head);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.1, 10), skin); neck.position.y = -0.14; head.add(neck);
  head.add(new THREE.Mesh(new THREE.SphereGeometry(0.14, 20, 16), skin));
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.148, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), hairM); hair.rotation.x = -0.25; hair.position.y = 0.01; head.add(hair);
  if (o.long) { const lh = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.18, 4, 10), hairM); lh.position.set(0, -0.12, -0.07); head.add(lh); }
  for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.017, 8, 8), eyeM); e.position.set(0.05 * s, 0.02, 0.128); head.add(e); }
  const mouth = box(0.05, 0.008, 0.01, mouthM, 0, -0.05, 0.13, head);
  if (o.glasses) { const gm = M(0x111111); for (const s of [-1, 1]) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.006, 6, 16), gm); r.position.set(0.05 * s, 0.02, 0.14); head.add(r); } }
  if (o.helmet) { const h = new THREE.Mesh(new THREE.SphereGeometry(0.16, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), M(0xfacc15, { roughness: 0.4 })); h.position.y = 0.03; head.add(h); }
  const arms = [];
  for (const s of [-1, 1]) {
    const sh = new THREE.Group(); sh.position.set(0.25 * s, hipY + 0.56, 0); body.add(sh);
    const ua = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.24, 4, 10), shirt); ua.position.y = -0.16; sh.add(ua);
    const el = new THREE.Group(); el.position.y = -0.32; sh.add(el);
    const la = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.22, 4, 10), o.short ? skin : shirt); la.position.y = -0.14; el.add(la);
    const hd = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), skin); hd.position.y = -0.29; el.add(hd);
    sh.rotation.z = 0.08 * s;
    arms.push({ sh, el });
  }
  if (o.tablet) { const tb = box(0.22, 0.3, 0.015, M(0x111827), 0, -0.32, 0.05, arms[1].el); tb.rotation.x = -0.4; box(0.19, 0.26, 0.002, new THREE.MeshBasicMaterial({ color: 0x38bdf8 }), 0, 0, 0.009, tb); }
  g.traverse(m => { if (m.isMesh) { m.castShadow = true; } });
  // 互動提示 + 對話泡泡
  const tagEl = document.createElement('div'); tagEl.className = 'ptag'; tagEl.textContent = '💬'; tagEl.title = `和${o.name}對話`;
  const tag = new CSS2DObject(tagEl); tag.position.y = hipY + 1.15; g.add(tag);
  const bEl = document.createElement('div'); bEl.className = 'bubble';
  const bub = new CSS2DObject(bEl); bub.position.y = hipY + 1.2; g.add(bub);
  const P = { g, body, torso, head, mouth, legs, armR: arms[0], armL: arms[1], hipY, o, bEl, line: 0, waving: false, phase: rnd() * 6, anim: o.anim || 'idle', talking: false };
  tagEl.addEventListener('click', e => { e.stopPropagation(); interactPerson(P); });
  makePickable(g, { person: P });
  scene.add(g); people.push(P);
  return P;
}
function faceTo(obj, x, z) { obj.rotation.y = Math.atan2(x - obj.position.x, z - obj.position.z); }

const teacher = makePerson({ name: '林老師', shirt: 0xf8fafc, pants: 0x1e293b, tie: 0x0369a1, glasses: true, anim: 'teach', pitch: 1.0,
  lines: ['大家好！中央展示台上的就是<b>交換器</b>，它是區域網路的交通指揮中心。', '交換器會記住每台電腦的 <b>MAC 位址</b>在哪個連接埠，這叫做「學習」。', '按下方的 <b>🧩 拆解</b>，就能看到交換器內部的每個零件喔！', '點一下坐著的同學，他們會傳送資料，觀察封包怎麼走！'] });
teacher.g.position.set(1.9, 0, 3.4); faceTo(teacher.g, 0, 0);

const engineer = makePerson({ name: '網管工程師', shirt: 0x1d4ed8, pants: 0x111827, helmet: false, badge: true, tablet: true, anim: 'walk', pitch: 0.8,
  lines: ['我是<b>網管工程師</b>，負責設定 VLAN、監控流量。', '可網管交換器有<b>管理 CPU</b>，我能用 Web、SSH 或 SNMP 遠端管理它。', '後面機櫃裡的<b>路由器</b>接在交換器第 24 埠，負責連到網際網路。', '牆上的儀表板會顯示每個連接埠的即時狀態，異常就能馬上發現！'] });
engineer.g.position.set(-8.2, 0, -5.9);

const stuA = makePerson({ name: '小明', shirt: 0x16a34a, pants: 0x1e3a8a, short: true, sit: true, anim: 'type', pitch: 1.25,
  lines: ['我要把報告傳給 <b>PC-C</b> 的小華！📤', '再傳一次，這次交換器已經學會了，應該會直接送過去！', '我要列印作業 🖨️'] });
stuA.g.position.copy(EP[0].seat); stuA.g.rotation.y = EP[0].seatRot;
const stuC = makePerson({ name: '小華', shirt: 0xdb2777, pants: 0x334155, long: true, sit: true, anim: 'type', pitch: 1.4,
  lines: ['收到啦！我回傳一份給 <b>PC-A</b> 📨', '我來發一個<b>廣播</b>，看看每台電腦都會收到嗎？📢', '我要上網查資料，資料會送到路由器 🌐'] });
stuC.g.position.copy(EP[2].seat); stuC.g.rotation.y = EP[2].seatRot;
const stuS = makePerson({ name: '小美', shirt: 0xf59e0b, pants: 0x1f2937, long: true, short: true, anim: 'look', pitch: 1.5,
  lines: ['為什麼第一次傳送時，所有電腦都收到封包？🤔', '喔～因為 MAC 表裡還沒有目的地的紀錄，交換器只好<b>泛洪（Flooding）</b>！', '中間那個儀表板就是 <b>MAC 位址表</b>，會越記越多！', 'MAC 位址是 48 位元，寫成 6 組 16 進位，例如 00:1A:2B:3C:4D:0A。'] });
stuS.g.position.set(1.6, 0, -6.6); faceTo(stuS.g, 0.5, -9);

/* ================= 機器人（移動物件） ================= */
const robot = new THREE.Group(); scene.add(robot);
const robotWheels = []; let lidar, robotLight;
{
  box(0.62, 0.3, 0.45, M(0xf97316, { roughness: 0.4, metalness: 0.3 }), 0, 0.28, 0, robot);
  box(0.5, 0.04, 0.4, M(0x1f2937), 0, 0.45, 0, robot);
  const spool = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.06, 10, 24), M(0x2563eb)); spool.position.set(-0.1, 0.55, 0); spool.rotation.x = Math.PI / 2; robot.add(spool);
  lidar = cyl(0.07, 0.07, 0.08, M(0x111827), 16, robot); lidar.position.set(0.18, 0.52, 0);
  box(0.03, 0.03, 0.1, new THREE.MeshBasicMaterial({ color: 0xef4444 }), 0.06, 0, 0, lidar);
  robotLight = new THREE.MeshBasicMaterial({ color: 0x22d3ee }); box(0.02, 0.06, 0.3, robotLight, 0.315, 0.3, 0, robot);
  const wm = M(0x111111);
  for (const [x, z] of [[-0.2, -0.25], [0.2, -0.25], [-0.2, 0.25], [0.2, 0.25]]) { const w = cyl(0.1, 0.1, 0.06, wm, 16, robot); w.rotation.x = Math.PI / 2; w.position.set(x, 0.1, z); robotWheels.push(w); }
  robot.traverse(m => m.isMesh && (m.castShadow = true));
  makePickable(robot, { robot: true });
  const bEl = document.createElement('div'); bEl.className = 'bubble'; const b = new CSS2DObject(bEl); b.position.y = 1.0; robot.add(b); robot.userData.bEl = bEl;
}

/* ================= 狀態與統計 ================= */
let mode = 'switch';
const AGING = 120;
const macTable = new Map();
const stats = { frames: 0, bcast: 0, start: performance.now(), temp: 42, cpu: 6 };
const portUtil = new Array(29).fill(0);
const portAct = new Array(29).fill(0);
const trafficHist = new Array(60).fill(0);
let newMac = null, newMacT = 0;

/* ================= 螢幕繪製 ================= */
function drawPC(ep) {
  const s = ep.screen; if (!s) return; const g = s.ctx, w = 512, h = 320;
  const st = ep.state;
  const bgc = { idle: ['#0f172a', '#1e293b'], ok: ['#064e3b', '#065f46'], bad: ['#450a0a', '#7f1d1d'], send: ['#0c4a6e', '#075985'] }[st.kind];
  const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, bgc[0]); gr.addColorStop(1, bgc[1]); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, 0, w, 44);
  g.fillStyle = hex(ep.color); g.fillRect(0, 42, w, 3);
  g.fillStyle = '#fff'; g.font = `bold 26px ${FF}`; g.fillText(`🖥 ${ep.name}`, 14, 31);
  g.font = `18px ${FF}`; g.fillStyle = '#cbd5e1'; g.textAlign = 'right'; g.fillText(`Port ${ep.port}`, w - 14, 30); g.textAlign = 'left';
  g.font = `18px Consolas, monospace`; g.fillStyle = '#93c5fd';
  g.fillText(`IP : ${ep.ip}`, 16, 78); g.fillText(`MAC: ${ep.mac}`, 16, 104);
  const icon = { idle: '⏳', ok: '✅', bad: '⛔', send: '📤' }[st.kind];
  g.font = `bold 30px ${FF}`; g.fillStyle = '#fff';
  wrapText(g, `${icon} ${st.msg}`, 16, 160, w - 32, 38);
  g.font = `16px ${FF}`; g.fillStyle = '#94a3b8'; g.fillText(`已接收 ${ep.rx}  ·  已傳送 ${ep.tx}`, 16, h - 18);
  s.tex.needsUpdate = true; ep.dirty = false;
}
function wrapText(g, text, x, y, maxW, lh) {
  let line = ''; for (const ch of text) { if (g.measureText(line + ch).width > maxW) { g.fillText(line, x, y); line = ch; y += lh; } else line += ch; } g.fillText(line, x, y);
}
function header(g, w, title, sub) {
  g.fillStyle = '#020617'; g.fillRect(0, 0, w, 460);
  const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, '#0c4a6e'); gr.addColorStop(1, '#020617');
  g.fillStyle = gr; g.fillRect(0, 0, w, 58);
  g.fillStyle = '#fff'; g.font = `bold 30px ${FF}`; g.fillText(title, 20, 40);
  g.fillStyle = '#7dd3fc'; g.font = `18px ${FF}`; g.textAlign = 'right'; g.fillText(sub, w - 20, 38); g.textAlign = 'left';
}
function drawTraffic() {
  const { ctx: g, w } = D1; header(g, w, '📈 即時流量監控', 'Traffic · Mbps');
  const x0 = 60, y0 = 90, cw = w - 90, chh = 170, max = Math.max(200, ...trafficHist) * 1.15;
  g.strokeStyle = 'rgba(148,163,184,.2)'; g.lineWidth = 1;
  for (let i = 0; i <= 4; i++) { const y = y0 + chh * i / 4; g.beginPath(); g.moveTo(x0, y); g.lineTo(x0 + cw, y); g.stroke(); g.fillStyle = '#64748b'; g.font = `14px ${FF}`; g.fillText(Math.round(max * (1 - i / 4)), 12, y + 5); }
  g.beginPath(); trafficHist.forEach((v, i) => { const x = x0 + cw * i / 59, y = y0 + chh * (1 - v / max); i ? g.lineTo(x, y) : g.moveTo(x, y); });
  g.strokeStyle = '#38bdf8'; g.lineWidth = 3; g.stroke();
  g.lineTo(x0 + cw, y0 + chh); g.lineTo(x0, y0 + chh); g.closePath(); g.fillStyle = 'rgba(56,189,248,.15)'; g.fill();
  g.fillStyle = '#94a3b8'; g.font = `15px ${FF}`; g.fillText('最近 60 秒總流量', x0, y0 + chh + 24);
  const by = 320;
  EP.forEach((e, i) => {
    const bx = 30 + i * 128, v = Math.min(1, portUtil[e.port] / 1000);
    g.fillStyle = '#1e293b'; g.fillRect(bx, by, 100, 22);
    g.fillStyle = hex(e.color); g.fillRect(bx, by, 100 * v, 22);
    g.fillStyle = '#e2e8f0'; g.font = `bold 16px ${FF}`; g.fillText(`P${e.port} ${e.name}`, bx, by + 48);
    g.font = `15px Consolas,monospace`; g.fillStyle = '#94a3b8'; g.fillText(`${Math.round(portUtil[e.port])} Mbps`, bx, by + 72);
  });
  g.fillStyle = '#fbbf24'; g.font = `16px ${FF}`; g.fillText(`總訊框 ${stats.frames}   廣播 ${stats.bcast}`, 30, 440);
  D1.tex.needsUpdate = true;
}
function drawMac() {
  const { ctx: g, w } = D2; header(g, w, '🧠 MAC 位址表', `Aging ${AGING}s · ${mode === 'hub' ? 'HUB 模式（不學習）' : 'VLAN 1'}`);
  const cols = [20, 90, 390, 480, 650];
  g.fillStyle = '#38bdf8'; g.font = `bold 19px ${FF}`;
  ['VLAN', 'MAC 位址', '連接埠', '裝置', '剩餘秒'].forEach((t, i) => g.fillText(t, cols[i], 95));
  g.fillStyle = '#334155'; g.fillRect(16, 106, w - 32, 2);
  const rows = [...macTable.entries()];
  if (!rows.length) { g.fillStyle = '#64748b'; g.font = `22px ${FF}`; g.fillText(mode === 'hub' ? '集線器沒有 MAC 位址表 —— 只會複製訊號' : '（空的）交換器尚未學習任何 MAC 位址', 40, 200); }
  rows.forEach(([mac, e], i) => {
    const y = 140 + i * 46;
    if (mac === newMac && performance.now() - newMacT < 2500) { g.fillStyle = 'rgba(74,222,128,.3)'; g.fillRect(16, y - 30, w - 32, 42); }
    g.fillStyle = '#e2e8f0'; g.font = `20px Consolas,monospace`;
    g.fillText('1', cols[0], y); g.fillText(mac, cols[1], y); g.fillText(`Gi0/${e.port}`, cols[2], y);
    g.font = `20px ${FF}`; g.fillText(e.name, cols[3], y);
    const left = Math.max(0, AGING - e.age); g.fillStyle = left < 30 ? '#f87171' : '#4ade80'; g.fillText(`${Math.ceil(left)}`, cols[4], y);
  });
  D2.tex.needsUpdate = true;
}
function drawStatus(now) {
  const { ctx: g, w } = D3; header(g, w, '🖧 交換器狀態', 'NETSW-24G');
  for (let c = 0; c < 14; c++) for (let r = 0; r < 2; r++) {
    const port = c < 12 ? 2 * c + (r ? 2 : 1) : 25 + (c - 12) * 2 + r;
    const x = 22 + c * 54, y = 82 + r * 62;
    const link = linkPorts.has(port), act = portAct[port] > now;
    g.fillStyle = act ? ((now * 0.02 | 0) % 2 ? '#fde047' : '#22c55e') : link ? '#16a34a' : '#1e293b';
    rr(g, x, y, 46, 48, 6); g.fill();
    g.fillStyle = link ? '#fff' : '#64748b'; g.font = `bold 16px ${FF}`; g.textAlign = 'center'; g.fillText(port, x + 23, y + 30); g.textAlign = 'left';
  }
  const gauge = (cx0, cy, val, max, label, unit, col) => {
    g.lineWidth = 14; g.strokeStyle = '#1e293b'; g.beginPath(); g.arc(cx0, cy, 58, Math.PI * 0.8, Math.PI * 2.2); g.stroke();
    g.strokeStyle = col; g.beginPath(); g.arc(cx0, cy, 58, Math.PI * 0.8, Math.PI * (0.8 + 1.4 * Math.min(1, val / max))); g.stroke();
    g.fillStyle = '#fff'; g.font = `bold 26px ${FF}`; g.textAlign = 'center'; g.fillText(`${Math.round(val)}${unit}`, cx0, cy + 8);
    g.fillStyle = '#94a3b8'; g.font = `16px ${FF}`; g.fillText(label, cx0, cy + 62); g.textAlign = 'left';
  };
  gauge(100, 300, stats.cpu, 100, '管理 CPU', '%', '#38bdf8');
  gauge(280, 300, stats.temp, 90, 'ASIC 溫度', '°', stats.temp > 60 ? '#f87171' : '#4ade80');
  gauge(460, 300, 2600 + stats.temp * 40, 8000, '風扇 RPM', '', '#a78bfa');
  const up = ((now - stats.start) / 1000) | 0;
  g.fillStyle = '#e2e8f0'; g.font = `18px ${FF}`;
  g.fillText(`運作模式：${mode === 'hub' ? '集線器 (示範)' : '交換器'}`, 570, 260);
  g.fillText(`運行時間：${String(up / 3600 | 0).padStart(2, '0')}:${String(up / 60 % 60 | 0).padStart(2, '0')}:${String(up % 60).padStart(2, '0')}`, 570, 292);
  g.fillText(`已連線埠：${EP.length} / 28`, 570, 324);
  g.fillText(`電源：正常 ✔`, 570, 356);
  D3.tex.needsUpdate = true;
}

/* ================= 音效（Tone.js 延遲載入） ================= */
const TONE_URL = 'https://cdnjs.cloudflare.com/ajax/libs/tone/14.7.77/Tone.js';
let audio = null, soundOn = false, toneLoading = null;
function loadTone() {
  if (typeof Tone !== 'undefined') return Promise.resolve(true);
  return toneLoading ??= new Promise(res => {
    const s = document.createElement('script'); s.src = TONE_URL; s.crossOrigin = 'anonymous';
    s.onload = () => res(true); s.onerror = () => { toneLoading = null; res(false); };
    document.head.appendChild(s);
  });
}
async function initAudio() {
  if (!(await loadTone())) return false;
  await Tone.start();
  if (!audio) {
    const out = new Tone.Volume(-10).toDestination();
    const f = new Tone.Filter(1400, 'bandpass').connect(out);
    audio = {
      synth: new Tone.PolySynth(Tone.Synth, { oscillator: { type: 'triangle' }, envelope: { attack: 0.005, decay: 0.15, sustain: 0.05, release: 0.25 } }).connect(out),
      mem: new Tone.MembraneSynth({ volume: -6 }).connect(out),
      noise: new Tone.NoiseSynth({ noise: { type: 'pink' }, envelope: { attack: 0.08, decay: 0.5, sustain: 0 }, volume: -8 }).connect(f),
      humVol: new Tone.Volume(-36).toDestination(),
    };
    audio.humF = new Tone.Filter(260, 'lowpass').connect(audio.humVol);
    audio.hum = new Tone.Noise('brown').connect(audio.humF);
  }
  return true;
}
function sfx(n) {
  if (!soundOn || !audio) return;
  try {
    const t = Tone.now(), s = audio.synth;
    switch (n) {
      case 'click': s.triggerAttackRelease('C6', '32n', t); break;
      case 'send': s.triggerAttackRelease('E5', '16n', t); s.triggerAttackRelease('B5', '16n', t + 0.08); break;
      case 'learn': s.triggerAttackRelease(['C5', 'E5', 'G5'], '8n', t); break;
      case 'flood': s.triggerAttackRelease('A4', '16n', t); s.triggerAttackRelease('A4', '16n', t + 0.12); s.triggerAttackRelease('A4', '16n', t + 0.24); break;
      case 'fwd': s.triggerAttackRelease('G5', '16n', t); s.triggerAttackRelease('D6', '16n', t + 0.1); break;
      case 'recv': s.triggerAttackRelease('C6', '16n', t); s.triggerAttackRelease('G6', '8n', t + 0.1); break;
      case 'drop': audio.mem.triggerAttackRelease('C2', '8n', t); break;
      case 'whoosh': audio.noise.triggerAttackRelease('4n', t); break;
      case 'wave': s.triggerAttackRelease('G4', '16n', t); s.triggerAttackRelease('C5', '16n', t + 0.1); s.triggerAttackRelease('E5', '8n', t + 0.2); break;
    }
  } catch (e) { }
}
async function toggleSound() {
  const ok = await initAudio(); if (!ok) { toast('⚠️ 音效函式庫載入失敗（需要網路）'); return; }
  soundOn = !soundOn; $('#bSound').classList.toggle('on', soundOn); $('#bSound i').textContent = soundOn ? '🔊' : '🔇';
  if (soundOn) { audio.hum.start(); sfx('wave'); } else audio.hum.stop();
}
$('#bSound').onclick = toggleSound;

/* ================= 語音導讀 UI ================= */
function refreshVoiceUI() {
  const b = $('#bVoice');
  b.classList.toggle('on', narr.active);
  b.querySelector('i').textContent = narr.active ? '🗣️' : '🔕';
  b.setAttribute('aria-pressed', narr.active);
  $('#vRate').value = narr.rate;
}
function fillVoices() {
  const sel = $('#vVoice'); sel.innerHTML = '';
  const nice = v => v.name.replace(/^(Microsoft|Google)\s+/, '').replace(/\s*Online\s*\(Natural\)/i, ' 自然').replace(/\s*-\s*Chinese.*$/i, '').slice(0, 22);
  narr.voices.forEach(v => sel.add(new Option(`${nice(v)} (${v.lang})`, v.voiceURI)));
  if (narr.voice) sel.value = narr.voice.voiceURI;
  sel.hidden = !narr.voices.length;
}
if (!narr.supported) {
  $('#vMsg').hidden = false; ['#bReadTab', '#bStopVoice', '#vVoice'].forEach(s => $(s).hidden = true); $('#vRate').closest('label').hidden = true;
  $('#bVoice').hidden = true;
}
narr.addEventListener('voices', fillVoices); fillVoices();
narr.addEventListener('change', refreshVoiceUI); refreshVoiceUI();
narr.addEventListener('speaking', () => $('#bVoice').classList.toggle('speaking', narr.speaking));
$('#vRate').oninput = e => narr.setRate(e.target.value);
$('#vRate').onchange = () => narr.speak('這是目前的語音速度。');
$('#vVoice').onchange = e => { narr.setVoice(e.target.value); narr.speak('你好，我是語音導覽員。'); };
$('#bVoice').onclick = () => {
  narr.setEnabled(!narr.enabled);
  if (narr.active) narr.speak('語音導讀已開啟。');
  toast(narr.active ? '🗣️ 語音導讀已開啟' : '🔕 語音導讀已關閉');
};
$('#bStopVoice').onclick = () => narr.stop();
$('#bReadTab').onclick = () => {
  if (!narr.enabled) narr.setEnabled(true);
  const t = document.querySelector('#tabs button.on').dataset.t;
  narr.speak(tabSpeech(t));
};
function tabSpeech(t) {
  if (t === 'quiz') {
    return '隨堂測驗。' + QUIZ.map((q, i) => `第${i + 1}題，${q[0]} ${q[1].map((o, j) => `${'ABCD'[j]}，${o}。`).join('')}`).join('');
  }
  const sec = $('#t-' + t).cloneNode(true);
  sec.querySelectorAll('.sim, .row, .mode, select, #partGrid, .frame, button').forEach(n => n.remove());
  sec.querySelectorAll('tr').forEach(tr => { tr.textContent = [...tr.children].map(c => c.textContent).join('，') + '。'; });
  sec.querySelectorAll('.card b').forEach(b => b.append('，'));
  sec.querySelectorAll('h2,h3,p,.card,.note,li').forEach(e => e.append('。'));
  return sec.textContent.replace(/\s+/g, ' ');
}

/* ================= 封包動畫與交換邏輯 ================= */
const pktGeo = new THREE.BoxGeometry(0.3, 0.18, 0.2);
const glowGeo = new THREE.SphereGeometry(0.22, 16, 12);
const pktMatCache = new Map();
function pktMats(color) {
  let m = pktMatCache.get(color);
  if (!m) { m = [new THREE.MeshBasicMaterial({ color }), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.3, depthWrite: false })]; pktMatCache.set(color, m); }
  return m;
}
function travel(ep, dir, color) {
  return new Promise(res => {
    const [m1, m2] = pktMats(color);   // 材質共用，避免每個封包都建立新材質（記憶體洩漏）
    const g = new THREE.Group();
    g.add(new THREE.Mesh(pktGeo, m1)); g.add(new THREE.Mesh(glowGeo, m2));
    scene.add(g);
    const o = { t: dir === 'in' ? 0 : 1 };
    portAct[ep.port] = performance.now() + 1500; portUtil[ep.port] += 420;
    gsap.to(o, { t: dir === 'in' ? 1 : 0, duration: 1.25, ease: 'power1.inOut', onUpdate: () => { ep.curve.getPointAt(o.t, g.position); g.position.y += 0.12; g.rotation.y += 0.08; }, onComplete: () => { scene.remove(g); res(); } });
    ep.cableMat.emissiveIntensity = 0.9; gsap.to(ep.cableMat, { emissiveIntensity: 0.15, duration: 1.6, delay: 0.6 });
  });
}
function log(html, cls = '') {
  const li = document.createElement('li'); li.className = cls; li.innerHTML = html;
  const ul = $('#log'); ul.prepend(li); while (ul.children.length > 40) ul.lastChild.remove();
}
function flashStep(s) { const li = document.querySelector(`#steps li[data-s="${s}"]`); if (!li) return; li.classList.add('flash'); setTimeout(() => li.classList.remove('flash'), 1800); }
function setState(ep, kind, msg) { ep.state = { kind, msg, t: performance.now() }; ep.dirty = true; }
const _tmpV = new V3();
function pulseASIC() {
  partMap.asic.obj.getWorldPosition(_tmpV); asicLight.position.copy(_tmpV).add(new V3(0, 0.3, 0));
  gsap.fromTo(asicMat, { emissiveIntensity: 2.5 }, { emissiveIntensity: 0, duration: 1.2 });
  gsap.fromTo(asicLight, { intensity: 6 }, { intensity: 0, duration: 1.2 });
  stats.temp = Math.min(78, stats.temp + 2.5); stats.cpu = Math.min(60, stats.cpu + 8);
}
let inflight = 0;
async function sendFrame(si, di) {
  const src = EP[si], bcast = di < 0, dst = bcast ? null : EP[di];
  const dstMac = bcast ? 'FF:FF:FF:FF:FF:FF' : dst.mac;
  const color = bcast ? 0xfb923c : src.color;
  inflight++; stats.frames++; if (bcast) stats.bcast++;
  src.tx++; setState(src, 'send', bcast ? '送出廣播訊框…' : `傳送給 ${dst.name}…`);
  log(`📤 <b>${src.name}</b>（Port ${src.port}）送出訊框 → 目的 <b>${bcast ? '廣播' : dst.name}</b> <code>${dstMac}</code>`, 'send');
  sfx('send');
  await travel(src, 'in', color);
  pulseASIC();
  let targets;
  if (mode === 'hub') {
    log('⚡ <b>集線器</b>不看 MAC 位址，直接把電訊號<b>複製到其他所有埠</b>（共用頻寬、易碰撞）', 'flood'); sfx('flood');
    targets = EP.filter(e => e !== src);
  } else {
    const ent = macTable.get(src.mac);
    if (!ent) {
      macTable.set(src.mac, { port: src.port, age: 0, name: src.name }); newMac = src.mac; newMacT = performance.now();
      log(`🧠 <b>學習</b>：來源 MAC <code>${src.mac}</code> 位於 <b>Port ${src.port}</b>，寫入 MAC 表`, 'learn'); sfx('learn'); flashStep('learn');
    } else { ent.age = 0; log(`🔄 來源 MAC 已在表中，重設老化計時`, 'learn'); }
    renderMacHtml();
    await wait(650);
    if (bcast) {
      log('📢 目的為<b>廣播位址</b> FF:FF:FF:FF:FF:FF → <b>泛洪</b>到所有其他埠', 'flood'); sfx('flood'); flashStep('flood'); targets = EP.filter(e => e !== src);
    } else {
      const d = macTable.get(dstMac);
      if (!d) { log(`❓ MAC 表查無 <code>${dstMac}</code> → <b>泛洪 Flooding</b>：送往除了來源以外的所有埠`, 'flood'); sfx('flood'); flashStep('flood'); targets = EP.filter(e => e !== src); }
      else if (d.port === src.port) { log('🚫 目的埠與來源埠相同 → <b>過濾</b>，不轉送', 'bad'); flashStep('filter'); targets = []; }
      else { log(`✅ 查到 <code>${dstMac}</code> 在 Port ${d.port} → <b>只轉送</b>到該埠（Forwarding）`, 'fwd'); sfx('fwd'); flashStep('fwd'); targets = EP.filter(e => e.port === d.port); }
    }
  }
  await Promise.all(targets.map(t => travel(t, 'out', color).then(() => receive(t, src, dstMac, bcast))));
  inflight--;
  setTimeout(() => { if (src.state.kind === 'send') setState(src, 'idle', '待機中'); }, 1500);
}
function receive(t, src, dstMac, bcast) {
  if (bcast || t.mac === dstMac) {
    t.rx++; setState(t, 'ok', bcast ? `收到 ${src.name} 的廣播` : `收到 ${src.name} 的資料！`);
    t.tagEl.classList.add('ok'); setTimeout(() => t.tagEl.classList.remove('ok'), 1600); sfx('recv');
    if (!bcast) log(`📥 <b>${t.name}</b> 接收成功 ✔`, 'ok');
    if (t.id === 'P' && !bcast) printPaper();
  } else {
    setState(t, 'bad', `不是給我的（目的 MAC 不符），丟棄`);
    t.tagEl.classList.add('bad'); setTimeout(() => t.tagEl.classList.remove('bad'), 1600); sfx('drop');
  }
}
function printPaper() {
  paper.visible = true; paper.position.set(0, 0.98, 0);
  gsap.to(paper.position, { z: 0.42, y: 0.82, duration: 1.4, ease: 'power1.out', onComplete: () => setTimeout(() => paper.visible = false, 1500) });
}
let macHtmlSig = '';
function renderMacHtml() {
  const rows = [...macTable.entries()];
  const now = performance.now();
  const html = rows.length ? rows.map(([m, e]) => `<tr class="${m === newMac && now - newMacT < 2500 ? 'new' : ''}"><td>${m}</td><td>${e.port}</td><td>${e.name}</td><td>${Math.ceil(Math.max(0, AGING - e.age))}s</td></tr>`).join('')
    : `<tr><td colspan="4" style="color:#64748b">${mode === 'hub' ? '集線器模式：不建立 MAC 表' : '（空）尚未學習'}</td></tr>`;
  if (html !== macHtmlSig) { $('#macHtml tbody').innerHTML = html; macHtmlSig = html; }   // 內容沒變就不重繪 DOM
  $('#hMac').textContent = macTable.size;
}
function setMode(m) {
  mode = m; $$('.mode button').forEach(b => b.classList.toggle('on', b.dataset.m === m));
  if (m === 'hub') macTable.clear();
  $('#hMode').textContent = m === 'hub' ? 'HUB' : 'SWITCH';
  renderMacHtml(); log(m === 'hub' ? '🔁 切換為 <b>集線器模式</b>：所有訊框都會送到每一埠' : '🔁 切換為 <b>交換器模式</b>：依 MAC 位址表轉送', 'flood');
  sfx('click');
}
$$('.mode button').forEach(b => b.onclick = () => setMode(b.dataset.m));

/* 模擬器 UI */
{
  const s = $('#sSrc'), d = $('#sDst');
  EP.forEach((e, i) => { s.add(new Option(`${e.name} (P${e.port})`, i)); d.add(new Option(`${e.name} (P${e.port})`, i)); });
  d.add(new Option('📢 廣播 FF:FF…', -1)); d.value = 2;
  $('#bSend').onclick = () => { const a = +s.value, b = +d.value; if (a === b) { log('⚠️ 來源與目的相同，請選不同裝置', 'bad'); return; } sendFrame(a, b); };
  $('#bClear').onclick = () => { macTable.clear(); renderMacHtml(); log('🧹 已清空 MAC 位址表（模擬交換器重新開機）', 'bad'); sfx('click'); };
  $('#bAge').onclick = () => { let del = 0; for (const [m, e] of macTable) { e.age += 60; if (e.age >= AGING) { macTable.delete(m); del++; } } renderMacHtml(); log(`⏩ 時間快轉 60 秒${del ? `，<b>${del}</b> 筆紀錄因<b>老化</b>被刪除` : ''}`, 'bad'); flashStep('age'); };
  $('#bDemo').onclick = () => runDemo();
}
let demoRunning = false;
async function runDemo() {
  if (demoRunning) return; demoRunning = true;
  stopTour();
  if (mode !== 'switch') setMode('switch');
  macTable.clear(); renderMacHtml(); log('▶ <b>語音示範開始</b>：MAC 表已清空', 'send');
  showTab('work');
  const seq = [[0, 2, '① PC-A 傳給 PC-C：交換器學到 A 的位置，但不知道 C 在哪，只好泛洪'], [2, 0, '② PC-C 回覆 PC-A：學到 C，且已知 A 在 Port 1，直接轉送'], [0, 2, '③ 再次 PC-A 傳給 PC-C：兩邊都學會了，只送到 Port 3'], [1, -1, '④ PC-B 發出廣播：廣播一定泛洪到所有埠'], [3, 4, '⑤ PC-D 傳給印表機：未知目的就泛洪，印表機開始列印']];
  for (const [a, b, cap] of seq) {
    caption(cap);
    const sp = narr.speak(cap);
    await sendFrame(a, b); await sp; await wait(700);
  }
  caption(''); demoRunning = false;
}

/* ================= 拆解 / 選取 ================= */
let exploded = false, labelsOn = true, xray = false;
function setExplode(on) {
  exploded = on;
  parts.forEach((p, i) => {
    const t = on ? p.base.clone().add(p.off) : p.base;
    gsap.to(p.obj.position, { x: t.x, y: t.y, z: t.z, duration: 1.3, ease: 'power3.inOut', delay: on ? i * 0.04 : (parts.length - i) * 0.025 });
    p.label.visible = on && labelsOn;
  });
  gsap.to(sw.position, { y: on ? 1.75 : 1.055, duration: 1.3, ease: 'power3.inOut' });
  [$('#bExplode'), $('#bExplode2')].forEach(b => b.classList.toggle('on', on));
  sfx('whoosh');
}
function setXray(on) {
  xray = on; xrayMats.forEach(m => { m.transparent = on; m.opacity = on ? 0.15 : 1; m.depthWrite = !on; m.needsUpdate = true; });
  $('#bXray').classList.toggle('on', on);
}
$('#bExplode').onclick = $('#bExplode2').onclick = () => setExplode(!exploded);
$('#bXray').onclick = () => setXray(!xray);
$('#bLabels').classList.add('on');
$('#bLabels').onclick = () => { labelsOn = !labelsOn; $('#bLabels').classList.toggle('on', labelsOn); parts.forEach(p => p.label.visible = exploded && labelsOn); };

let selected = null, infoSpeech = '';
function selectPart(key, fly, quiet = false) {
  const p = partMap[key]; if (!p) return;
  selected = p; sfx('click');
  const inner = ['asic', 'heatsink', 'cpu', 'ram', 'flash', 'phy', 'pcb', 'fans', 'psu', 'ports'];
  if (!exploded && inner.includes(key)) setExplode(true);
  selBox.setFromObject(p.obj); selBox.visible = true;
  $$('#partGrid button').forEach(b => b.classList.toggle('on', b.dataset.k === key));
  showInfo(`<h3>${p.name}</h3><div class="en">${p.en}</div><span class="chip">${p.layer}</span><p>${p.desc}</p><ul>${p.facts.map(f => `<li>${f}</li>`).join('')}</ul>`,
    `${p.name}。${p.desc} ${p.facts.join('。')}。`, quiet);
  if (fly) setTimeout(() => {
    const wp = new V3(); p.obj.getWorldPosition(wp);
    const dir = camera.position.clone().sub(wp).normalize(); dir.y = Math.max(dir.y, 0.45); dir.normalize();
    flyTo(wp.clone().add(dir.multiplyScalar(isMobile() ? 3.6 : 2.6)), wp, 1.3);
  }, exploded ? 0 : 500);
}
function showInfo(html, speech, quiet = false) {
  $('#infoBody').innerHTML = html; $('#info').classList.remove('hide');
  infoSpeech = speech || html;
  if (isMobile()) setPanel(false);          // 手機：避免資訊卡與面板重疊
  if (!quiet && !tourOn) narr.speak(infoSpeech);
}
function closeInfo() { $('#info').classList.add('hide'); selBox.visible = false; selected = null; }
$('#infoX').onclick = () => { closeInfo(); narr.stop(); };
$('#infoSpk').onclick = () => { if (!narr.enabled) narr.setEnabled(true); narr.speak(infoSpeech); };
{
  const grid = $('#partGrid');
  ['top', 'front', 'ports', 'sfp', 'phy', 'asic', 'heatsink', 'cpu', 'ram', 'flash', 'pcb', 'fans', 'psu', 'rear', 'chassis'].forEach(k => {
    const b = document.createElement('button'); b.dataset.k = k; b.innerHTML = `${INFO[k].name}<small>${INFO[k].en}</small>`;
    b.onclick = () => selectPart(k, true); grid.appendChild(b);
  });
}

/* ================= 人物互動 ================= */
function say(el, html, ms = 4500) {
  el.innerHTML = html; el.classList.add('show');
  clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('show'), ms);
}
function wave(P) {
  if (P.waving) return; P.waving = true;
  const a = P.armR;
  const tl = gsap.timeline({ onComplete: () => { P.waving = false; } });
  tl.to(a.sh.rotation, { z: -2.5, x: 0, duration: 0.35, ease: 'back.out' })
    .to(a.el.rotation, { z: -0.6, duration: 0.18, yoyo: true, repeat: 5, ease: 'sine.inOut' })
    .to(a.el.rotation, { z: 0, duration: 0.15 })
    .to(a.sh.rotation, { z: -0.08, duration: 0.4, ease: 'power2.inOut' });
  gsap.fromTo(P.body.position, { y: 0 }, { y: P.o.sit ? 0.03 : 0.12, duration: 0.18, yoyo: true, repeat: 1 });
}
function interactPerson(P) {
  const L = P.o.lines, i = P.line % L.length; P.line++;
  const ms = Math.max(4500, toSpeech(L[i]).length * 260);
  say(P.bEl, `<b>${P.o.name}：</b>${L[i]}`, ms);
  wave(P); sfx('wave');
  if (tourOn) pauseTour();
  people.forEach(q => q.talking = false); P.talking = true;
  narr.speak(L[i], { pitch: P.o.pitch }).then(() => { P.talking = false; });
  if (P === stuA) { const acts = [[0, 2], [0, 2], [0, 4]]; const [a, b] = acts[i % acts.length]; setTimeout(() => sendFrame(a, b), 500); }
  if (P === stuC) { const acts = [[2, 0], [2, -1], [2, 5]]; const [a, b] = acts[i % acts.length]; setTimeout(() => sendFrame(a, b), 500); }
  if (P === teacher && i === 2) setTimeout(() => setExplode(true), 600);
}

/* ================= 鏡頭 ================= */
function flyTo(pos, tgt, dur = 1.6) {
  gsap.killTweensOf(camera.position); gsap.killTweensOf(controls.target);
  return new Promise(res => {
    gsap.to(camera.position, { x: pos.x, y: pos.y, z: pos.z, duration: dur, ease: 'power2.inOut' });
    gsap.to(controls.target, { x: tgt.x, y: tgt.y, z: tgt.z, duration: dur, ease: 'power2.inOut', onComplete: res });
  });
}
function goHome() { const h = homePose(); return flyTo(h.pos, h.tgt); }
function focusSwitch() { const k = isMobile() ? 1.7 : 1; return flyTo(new V3(1.6 * k, 2.9 * k, 4.2 * k), new V3(0, exploded ? 1.6 : 1.15, 0)); }
$('#bHome').onclick = () => { stopTour(); goHome(); sfx('click'); };
$('#bFocus').onclick = $('#bFocus2').onclick = () => { focusSwitch(); sfx('click'); };
controls.addEventListener('start', () => { gsap.killTweensOf(camera.position); gsap.killTweensOf(controls.target); if (tourOn) pauseTour(); });

/* ================= 語音導覽（可暫停 / 上一步 / 下一步） ================= */
function caption(t) {
  const c = $('#caption');
  if (t) { c.innerHTML = t + (tourOn ? `<div class="bar" style="width:${(tourIdx + 1) / TOUR.length * 100}%"></div>` : ''); c.classList.remove('hide'); }
  else c.classList.add('hide');
}
const kk = () => isMobile() ? 1.6 : 1;
const TOUR = [
  { cap: '🏫 歡迎來到網路教室！中央展示台上是一台 <b>24 埠 Gigabit 交換器</b>，四台電腦、印表機和路由器都用網路線連到它。',
    go: async () => { showTab('role'); closeInfo(); if (exploded) setExplode(false); if (mode !== 'switch') setMode('switch'); await goHome(); } },
  { cap: '🔀 交換器是<b>區域網路的交通指揮中心</b>，屬於 OSI 第 2 層「資料連結層」。它會讀取訊框的 <b>MAC 位址</b>，只把資料送到正確的連接埠。',
    go: () => flyTo(new V3(4 * kk(), 3.2 * kk(), 6 * kk()), new V3(0, 1.2, 0)) },
  { cap: '🗄️ 左後方機櫃裡的<b>路由器</b>接在交換器第 24 埠，它看的是 <b>IP 位址</b>，負責連往網際網路，屬於第 3 層；而<b>集線器</b>只會複製電訊號，屬於第 1 層。',
    go: () => flyTo(new V3(-6.4, 2.8, -3.6), new V3(-10, 1.3, -7.7)) },
  { cap: '🔌 這是<b>前面板</b>：24 個 RJ45 連接埠，加上 4 個 SFP 光纖埠。綠燈恆亮代表已連線，閃爍代表正在傳輸資料。',
    go: () => flyTo(new V3(0.4 * kk(), 1.5 * kk() + 0.2, 2.3 * kk()), new V3(0, 1.1, 0.5)) },
  { cap: '🧩 現在把交換器<b>拆解</b>開來！上蓋、主機板、交換晶片、PHY、CPU、記憶體、電源和風扇一一分開。',
    go: async () => { showTab('struct'); setExplode(true); await flyTo(new V3(3.2 * kk(), 3.6 * kk(), 4.4 * kk()), new V3(0, 1.8, 0)); } },
  { cap: '🧠 <b>交換晶片 ASIC</b> 是交換器的大腦，內建 MAC 位址表與交換矩陣，用硬體電路以「線速」轉送每一個訊框。',
    go: async () => selectPart('asic', true, true) },
  { cap: '📡 一個訊框的旅程：從 <b>RJ45 埠</b>進來，經過網路變壓器，由 <b>PHY 晶片</b>把電訊號轉成數位位元，再交給 ASIC 查表，最後從目的埠送出。',
    go: async () => selectPart('phy', true, true) },
  { cap: '🧭 <b>管理 CPU</b> 屬於控制平面，負責 VLAN、生成樹和網頁管理介面；真正搬運資料的工作交給 ASIC，這叫做資料平面。',
    go: async () => selectPart('cpu', true, true) },
  { cap: '🌀 後方的<b>風扇</b>把熱空氣排出，<b>電源供應器</b>把交流電轉成直流電，讓交換器能 24 小時穩定運作。',
    go: async () => selectPart('fans', true, true) },
  { cap: '📺 牆上的<b>儀表板</b>顯示即時流量、MAC 位址表和每個連接埠的狀態，網管人員一看就知道網路是否正常。',
    go: async () => { closeInfo(); setExplode(false); await flyTo(new V3(0, 3.4, -1.5 * kk()), new V3(0, 3.0, -9)); } },
  { cap: '📤 示範開始：<b>PC-A</b> 傳資料給 <b>PC-C</b>。交換器先<b>學習</b>來源位址；因為還不知道 PC-C 在哪裡，只好<b>泛洪</b>給所有連接埠。',
    go: async () => { showTab('work'); if (mode !== 'switch') setMode('switch'); macTable.clear(); renderMacHtml(); await goHome(); await sendFrame(0, 2); } },
  { cap: '↩️ PC-C 回覆給 PC-A。這次交換器已經知道 PC-A 在第 1 埠，所以<b>只轉送</b>到那一個埠，其他電腦完全不受打擾！',
    go: () => sendFrame(2, 0) },
  { cap: '📢 PC-B 發出<b>廣播</b>，目的位址是全部 F。廣播訊框一定會被泛洪到所有其他連接埠。',
    go: () => sendFrame(1, -1) },
  { cap: '⚡ 切換成<b>集線器模式</b>比較看看：集線器不看 MAC 位址，每個訊框都複製到所有連接埠，浪費頻寬也容易碰撞。',
    go: async () => { setMode('hub'); await sendFrame(0, 2); } },
  { cap: '🎓 導覽結束！交換器靠<b>學習、泛洪、轉送、過濾、老化</b>五大動作運作。現在到「④ 測驗」挑戰看看吧！',
    go: async () => { setMode('switch'); showTab('quiz'); setPanel(true); } },
];
let tourOn = false, tourTok = 0, tourIdx = 0, tourPaused = false;
function minFor(s) { return narr.active ? (s.min ?? 1500) : Math.max(s.min ?? 3000, toSpeech(s.cap).length * 170); }
function updTourUI() {
  $('#tourBar').hidden = !tourOn;
  $('#bTour').classList.toggle('on', tourOn);
  document.body.classList.toggle('touring', tourOn);
  $('#tPlay').textContent = tourPaused ? '▶' : '⏸';
  $('#tPlay').setAttribute('aria-label', tourPaused ? '繼續' : '暫停');
  $('#tProg').textContent = `${tourIdx + 1} / ${TOUR.length}`;
}
async function tourFrom(i) {
  const tok = ++tourTok; tourOn = true; tourPaused = false;
  if (isMobile()) setPanel(false);
  for (; i < TOUR.length; i++) {
    tourIdx = i; updTourUI();
    const s = TOUR[i]; caption(s.cap);
    await Promise.all([narr.speak(s.cap), wait(minFor(s)), s.go ? Promise.resolve(s.go()).catch(() => { }) : 0]);
    if (tok !== tourTok) return;
    await wait(400);
    if (tok !== tourTok) return;
  }
  stopTour();
}
function pauseTour() { if (!tourOn || tourPaused) return; tourTok++; tourPaused = true; narr.stop(); updTourUI(); }
function stopTour() { if (!tourOn) return; tourTok++; tourOn = false; tourPaused = false; narr.stop(); caption(''); updTourUI(); }
$('#bTour').onclick = () => { if (tourOn) stopTour(); else tourFrom(0); sfx('click'); };
$('#tPlay').onclick = () => tourPaused ? tourFrom(tourIdx) : pauseTour();
$('#tPrev').onclick = () => tourFrom(Math.max(0, tourIdx - 1));
$('#tNext').onclick = () => tourFrom(Math.min(TOUR.length - 1, tourIdx + 1));
$('#tStop').onclick = stopTour;
$('#bSendQuick').onclick = () => { let a = Math.random() * 5 | 0, b; do { b = Math.random() * 6 | 0; } while (b === a); sendFrame(a, b); };

/* ================= 面板分頁 ================= */
function showTab(t) {
  $$('#tabs button[data-t]').forEach(b => { const on = b.dataset.t === t; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
  $$('.tab').forEach(s => s.classList.toggle('on', s.id === 't-' + t));
}
$$('#tabs button[data-t]').forEach(b => b.onclick = () => { showTab(b.dataset.t); sfx('click'); });
function setPanel(on) {
  $('#panel').classList.toggle('hide', !on); $('#bPanel').classList.toggle('on', on);
  if (on && isMobile()) $('#info').classList.add('hide');
}
$('#bPanel').onclick = () => setPanel($('#panel').classList.contains('hide'));
$('#panelX').onclick = () => setPanel(false);
if (isMobile()) setPanel(false);

/* ================= 測驗 ================= */
const QUIZ = [
  ['交換器主要依據哪一種位址來轉送訊框？', ['IP 位址', 'MAC 位址', '網址 URL', '埠號 Port Number'], 1, '交換器運作在第 2 層，看的是 MAC 位址；IP 位址是路由器（第 3 層）在看的。'],
  ['交換器屬於 OSI 模型的哪一層設備？', ['實體層', '資料連結層', '網路層', '傳輸層'], 1, '交換器＝第 2 層資料連結層；集線器＝第 1 層；路由器＝第 3 層。'],
  ['目的 MAC 位址不在 MAC 位址表中時，交換器會？', ['直接丟棄', '泛洪到除來源以外的所有埠', '退回給來源', '只送給路由器'], 1, '查不到就泛洪（Flooding），等目的端回覆時就能學到它的位置。'],
  ['交換器「學習」時，寫入 MAC 表的是？', ['目的 MAC 與目的埠', '來源 MAC 與進入的埠', '來源 IP 與網址', '訊框長度'], 1, '看「誰從哪個埠進來」，所以記錄來源 MAC 與進入埠。'],
  ['負責以硬體線速查表、轉送訊框的核心元件是？', ['電源供應器', '交換晶片 ASIC', 'Flash 記憶體', '散熱風扇'], 1, 'ASIC 內含交換矩陣與 MAC 表；管理 CPU 則負責控制平面。'],
  ['相較於集線器，交換器的優點是？', ['把訊號送給每一埠', '每埠獨立碰撞網域、可全雙工', '不需要電源', '只能半雙工'], 1, '交換器只送到目的埠，每埠獨立，可同時收送，效率高很多。'],
  ['斷電後不會消失、用來儲存韌體與開機設定的是？', ['DRAM', 'Flash', 'PHY', 'SFP'], 1, 'Flash 為非揮發性記憶體；DRAM 斷電資料就消失。'],
];
let qState = [];
function renderQuiz() {
  qState = QUIZ.map(() => null);
  $('#quiz').innerHTML = QUIZ.map((q, i) => `<div class="q" data-i="${i}"><p>${i + 1}. ${q[0]} <button class="btn qspk" style="display:inline-flex;width:auto;margin:0 0 0 4px;padding:1px 7px" aria-label="朗讀題目">🔊</button></p>${q[1].map((o, j) => `<button data-j="${j}">${'ABCD'[j]}. ${o}</button>`).join('')}<div class="fb"></div></div>`).join('');
  $$('.q .qspk').forEach(b => b.onclick = () => { const q = QUIZ[+b.closest('.q').dataset.i]; if (!narr.enabled) narr.setEnabled(true); narr.speak(`${q[0]} ${q[1].map((o, j) => `${'ABCD'[j]}，${o}。`).join('')}`); });
  $$('.q button[data-j]').forEach(b => b.onclick = () => {
    const qd = b.closest('.q'), i = +qd.dataset.i, j = +b.dataset.j; if (qState[i] !== null) return;
    const right = j === QUIZ[i][2]; qState[i] = right;
    b.classList.add(right ? 'right' : 'wrong'); if (!right) qd.querySelectorAll('button[data-j]')[QUIZ[i][2]].classList.add('right');
    const fb = (right ? '✅ 答對了！' : '❌ 再想想～') + QUIZ[i][3];
    qd.querySelector('.fb').innerHTML = fb;
    narr.speak(right ? `答對了！${QUIZ[i][3]}` : `答錯了，正確答案是 ${'ABCD'[QUIZ[i][2]]}。${QUIZ[i][3]}`);
    sfx(right ? 'recv' : 'drop'); updScore();
  });
  updScore();
}
function updScore() {
  const done = qState.filter(x => x !== null).length, sc = qState.filter(x => x).length;
  $('#score').innerHTML = `得分：<b>${sc}</b> / ${done}（共 ${QUIZ.length} 題）${done === QUIZ.length ? (sc === QUIZ.length ? ' 🏆 全對，太厲害了！' : ' 👍 再看看錯的題目吧！') : ''}`;
  if (done === QUIZ.length) setTimeout(() => narr.speak(`測驗完成，你答對了 ${sc} 題，共 ${QUIZ.length} 題。${sc === QUIZ.length ? '全對，太厲害了！' : '再看看錯的題目吧！'}`), 4200);
}
$('#bQuizReset').onclick = renderQuiz; renderQuiz();

/* ================= 點擊選取 ================= */
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
let downXY = null;
function pickAt(x, y) {
  ndc.set(x / innerWidth * 2 - 1, -(y / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera);
  const hit = ray.intersectObjects(pickables, false).find(h => h.object.visible);
  return hit ? hit.object.userData : null;
}
renderer.domElement.addEventListener('pointerdown', e => { downXY = [e.clientX, e.clientY, performance.now()]; });
renderer.domElement.addEventListener('pointerup', e => {
  if (!downXY) return; const [x, y, t] = downXY; downXY = null;
  if (Math.hypot(e.clientX - x, e.clientY - y) > 7 || performance.now() - t > 600) return;
  const d = pickAt(e.clientX, e.clientY); if (!d) return;
  if (d.partKey) selectPart(d.partKey, false);
  else if (d.person) interactPerson(d.person);
  else if (d.ep) {
    const i = EP.indexOf(d.ep); if (i === 5) return;
    let j; do { j = Math.random() * 6 | 0; } while (j === i);
    showInfo(`<h3>${d.ep.name}</h3><div class="en">連接於交換器 Port ${d.ep.port}</div><p>IP：<code>${d.ep.ip}</code><br>MAC：<code>${d.ep.mac}</code></p><p>已傳送一個訊框給 <b>${EP[j].name}</b>，觀察它如何經過交換器！</p>`,
      `${d.ep.name} 連接在交換器第 ${d.ep.port} 埠，現在傳送一個訊框給 ${EP[j].name}，觀察它如何經過交換器。`);
    sendFrame(i, j);
  }
  else if (d.robot) { const m = '<b>搬運機器人：</b>我正在運送 <b>Cat6 網路線</b>！網路線最長只能拉 100 公尺喔 🤖'; say(robot.userData.bEl, m); narr.speak(m, { pitch: 1.7, rate: 1.1 }); sfx('wave'); gsap.fromTo(robot.position, { y: 0 }, { y: 0.25, duration: 0.2, yoyo: true, repeat: 1 }); }
  else if (d.display) { const p = d.display.g.position; flyTo(new V3(p.x, p.y + 0.1, p.z + 4.2), new V3(p.x, p.y, p.z)); sfx('click'); }
  else if (d.rack) { showInfo('<h3>網路機櫃 Rack</h3><div class="en">19-inch Server Rack</div><p>標準 19 吋機櫃，以「U」為高度單位（1U＝4.445 cm）。內有<b>路由器</b>（連網際網路，接在交換器 Port 24）、配線面板、核心交換器、伺服器與 UPS 不斷電系統。</p>'); sfx('click'); }
});
let hoverPending = false;
renderer.domElement.addEventListener('pointermove', e => {
  if (e.pointerType !== 'mouse' || hoverPending) return; hoverPending = true;
  requestAnimationFrame(() => { hoverPending = false; renderer.domElement.style.cursor = pickAt(e.clientX, e.clientY) ? 'pointer' : 'grab'; });
});

/* ================= 鍵盤快捷鍵 ================= */
addEventListener('keydown', e => {
  if (e.target.closest('input,select,textarea') || e.ctrlKey || e.metaKey || e.altKey) return;
  if ($('#loading')) return;
  const k = e.key.toLowerCase();
  const act = {
    t: () => $('#bTour').click(), e: () => setExplode(!exploded), f: () => focusSwitch(), h: () => $('#bHome').click(),
    ' ': () => $('#bSendQuick').click(), v: () => $('#bVoice').click(), m: () => toggleSound(), p: () => $('#bPanel').click(),
    x: () => setXray(!xray), arrowright: () => tourOn && $('#tNext').click(), arrowleft: () => tourOn && $('#tPrev').click(),
    escape: () => { if (!$('#info').classList.contains('hide')) $('#infoX').click(); else if (tourOn) stopTour(); else narr.stop(); },
  }[k];
  if (act) { if (k === ' ' && e.target.tagName === 'BUTTON') return; e.preventDefault(); act(); }
});

/* ================= 動畫迴圈 ================= */
const clockT = new THREE.Clock();
let acc = 0, secAcc = 0, fpsN = 0, fpsT = 0, goodSecs = 0, firstFrame = true;
function animate() {
  requestAnimationFrame(animate);
  if (document.hidden) return;   // 分頁在背景時不運算
  const dt = Math.min(clockT.getDelta(), 0.05), t = clockT.elapsedTime, now = performance.now();
  controls.update();

  // 風扇與旋轉物
  const fanSpeed = 10 + (stats.temp - 40) * 0.6;
  fanRotors.forEach(r => r.rotation.z += dt * fanSpeed);
  holo.rotation.y += dt * 0.25; holo.children.forEach((c, i) => c.rotation.z += dt * (0.3 + i * 0.2) * (i % 2 ? -1 : 1));
  acLouver.rotation.x = 0.4 + Math.sin(t * 0.8) * 0.35;

  // 指示燈
  for (let p = 1; p <= 28; p++) {
    const m = ledMats[p]; if (!m) continue;
    const link = linkPorts.has(p), act = portAct[p] > now;
    if (act) { const on = (now / 60 | 0) % 2; m.emissive.setHex(on ? 0x84ff6b : 0x0a3d0a); m.emissiveIntensity = on ? 3 : 0.5; }
    else if (link) { m.emissive.setHex(0x22c55e); m.emissiveIntensity = 1.8; }
    else { m.emissive.setHex(0x000000); }
  }
  ledMats.sys[1].emissiveIntensity = (t * 2 | 0) % 2 ? 2.5 : 0.6;
  if (rnd() < 0.3) { const l = rackLeds[rnd() * rackLeds.length | 0]; l.color.setHex(rnd() < 0.8 ? 0x22c55e : rnd() < 0.5 ? 0xfbbf24 : 0x064e3b); }
  EP.forEach(e => { if (e.pcLed && e.pcLed.color) e.pcLed.color.setHex(portAct[e.port] > now && (now / 80 | 0) % 2 ? 0xfacc15 : 0x22c55e); });

  // 機器人
  const ra = t * 0.14, R = 3.1;
  robot.position.x = Math.cos(ra) * R; robot.position.z = Math.sin(ra) * R; robot.rotation.y = -ra - Math.PI;
  robotWheels.forEach(w => w.rotation.y += dt * 4); lidar.rotation.y += dt * 8;
  robotLight.color.setHSL((t * 0.2) % 1, 0.8, 0.55);

  // 人物
  people.forEach(P => {
    const s = Math.sin(t * 2 + P.phase);
    P.torso.scale.y = 1 + s * 0.01;
    P.head.rotation.y = Math.sin(t * 0.5 + P.phase) * 0.35;
    if (P.anim === 'type') {
      P.head.rotation.x = 0.15;
      if (!P.waving) { P.armR.sh.rotation.x = -0.9 + Math.sin(t * 16 + P.phase) * 0.07; P.armR.el.rotation.x = -0.6; }
      P.armL.sh.rotation.x = -0.9 + Math.sin(t * 16 + P.phase + 1.5) * 0.07; P.armL.el.rotation.x = -0.6;
    } else if (P.anim === 'teach') {
      if (!P.waving) { const g2 = Math.max(0, Math.sin(t * 0.6)); P.armR.sh.rotation.x = -1.3 * g2; P.armR.el.rotation.x = -0.2 * g2; }
      P.armL.sh.rotation.x = Math.sin(t * 1.2) * 0.1;
    } else if (P.anim === 'walk') {
      const ph = (t * 0.25) % 2, dir = ph < 1 ? 1 : -1;
      const x = -9.3 + (ph < 1 ? ph : 2 - ph) * 2.8;
      const edge = Math.min(ph % 1, 1 - ph % 1);
      P.g.position.x = x; P.g.rotation.y = edge < 0.06 ? 0.6 : dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      const stepA = Math.sin(t * 7) * 0.45 * (edge < 0.06 ? 0 : 1);
      P.legs[0].hip.rotation.x = stepA; P.legs[1].hip.rotation.x = -stepA;
      P.legs[0].knee.rotation.x = Math.max(0, -stepA) * 0.8; P.legs[1].knee.rotation.x = Math.max(0, stepA) * 0.8;
      P.armL.sh.rotation.x = -0.9; P.armL.el.rotation.x = -0.8;
      if (!P.waving) P.armR.sh.rotation.x = -stepA * 0.6;
      P.body.position.y = Math.abs(Math.sin(t * 7)) * 0.03;
    } else {
      P.head.rotation.x = -0.15;
      if (!P.waving) P.armR.sh.rotation.x = Math.sin(t * 1.1 + P.phase) * 0.08;
      P.armL.sh.rotation.x = Math.sin(t * 1.1 + P.phase + 2) * 0.08;
    }
    // 嘴型：正在朗讀或泡泡顯示時開合
    const talking = (P.talking && narr.speaking) || P.bEl.classList.contains('show');
    P.mouth.scale.x = talking ? 1 + Math.abs(Math.sin(t * 14)) * 0.8 : 1;
    P.mouth.scale.y = talking ? 1 + Math.abs(Math.sin(t * 11)) * 2.5 : 1;
  });

  if (selBox.visible && selected) selBox.setFromObject(selected.obj);

  // 狀態更新
  acc += dt; secAcc += dt;
  for (let p = 1; p <= 28; p++) portUtil[p] *= Math.pow(0.35, dt);
  stats.temp += (42 + inflight * 3 - stats.temp) * dt * 0.08;
  stats.cpu += (5 + inflight * 4 + Math.sin(t) * 2 - stats.cpu) * dt * 0.5;
  if (secAcc >= 1) {
    secAcc = 0;
    const d = new Date(); // 時鐘每秒更新一次即可
    sHand.rotation.z = -d.getSeconds() / 60 * Math.PI * 2; mHand.rotation.z = -(d.getMinutes() + d.getSeconds() / 60) / 60 * Math.PI * 2; hHand.rotation.z = -((d.getHours() % 12) + d.getMinutes() / 60) / 12 * Math.PI * 2;
    const bg = EP.reduce((s, e) => s + portUtil[e.port], 0) + 8 + Math.random() * 12;
    trafficHist.push(bg); trafficHist.shift();
    for (const [m, e] of macTable) { e.age += 1; if (e.age >= AGING) { macTable.delete(m); log(`⌛ <code>${m}</code> 超過 ${AGING} 秒未更新 → <b>老化刪除</b>`, 'bad'); flashStep('age'); } }
    renderMacHtml();
    EP.forEach(e => { if (e.state.kind !== 'idle' && e.state.kind !== 'send' && now - e.state.t > 3500) setState(e, 'idle', '待機中'); });
    $('#hFrames').textContent = stats.frames;
    $('#hTemp').textContent = `${stats.temp.toFixed(1)}°C`;
  }
  if (acc > 0.25) { acc = 0; drawTraffic(); drawMac(); drawStatus(now); }
  EP.forEach(e => e.dirty && drawPC(e));

  // FPS 與自動調整解析度（低於 28 fps 降解析度，穩定 60 fps 再慢慢升回）
  fpsN++; fpsT += dt;
  if (fpsT > 1) {
    const fps = Math.round(fpsN / fpsT); $('#hFps').textContent = fps; fpsN = 0; fpsT = 0;
    if (fps < 28 && dpr > 0.75) { dpr = Math.max(0.75, dpr - 0.25); renderer.setPixelRatio(dpr); goodSecs = 0; }
    else if (fps >= 55 && dpr < DPR_MAX) { if (++goodSecs > 6) { dpr = Math.min(DPR_MAX, dpr + 0.25); renderer.setPixelRatio(dpr); goodSecs = 0; } }
    else goodSecs = 0;
  }

  renderer.render(scene, camera);
  labelRenderer.render(scene, camera);
  if (firstFrame) { firstFrame = false; onReady(); }
}

/* ================= 視窗大小 / 方向變更（RWD） ================= */
let resizeRaf = 0, wasMobile = isMobile();
function onResize() {
  cancelAnimationFrame(resizeRaf);
  resizeRaf = requestAnimationFrame(() => {
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight); labelRenderer.setSize(innerWidth, innerHeight);
    const m = isMobile();
    if (m !== wasMobile) { wasMobile = m; setPanel(!m); }
  });
}
addEventListener('resize', onResize);
screen.orientation?.addEventListener?.('change', onResize);

/* ================= 啟動 ================= */
function onReady() {
  const l = $('#loading');
  $('#ldMsg').textContent = narr.supported ? '準備好了！建議開啟喇叭，跟著語音導覽一起學習 🎧' : '準備好了！（此瀏覽器不支援語音，導覽將以字幕呈現）';
  l.classList.add('ready');
  const close = () => { l.style.opacity = 0; setTimeout(() => l.remove(), 650); };
  $('#bStartTour').onclick = () => { close(); narr.setEnabled(narr.supported); setTimeout(() => tourFrom(0), 300); };
  $('#bStartFree').onclick = () => {
    close();
    const hi = '<b>林老師：</b>歡迎來到交換器教室！點我、點同學或點零件都能互動喔 👋';
    setTimeout(() => { say(teacher.bEl, hi, 6000); teacher.talking = true; narr.speak(hi).then(() => teacher.talking = false); }, 500);
  };
  $('#bStartTour').focus();
  // 閒置時預先載入 Tone.js，讓開啟音效時不用等待
  setTimeout(() => window.requestIdleCallback ? requestIdleCallback(() => loadTone(), { timeout: 8000 }) : loadTone(), 4000);
}

window.__app = { THREE, scene, camera, controls, sw, parts, narr, get exploded() { return exploded; }, setExplode, selectPart, sendFrame, flyTo, tourFrom, stopTour };
renderMacHtml();
log('👋 歡迎！點擊坐著的學生或電腦，就能傳送訊框。', 'send');
animate();
