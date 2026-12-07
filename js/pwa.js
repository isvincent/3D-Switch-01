/* =========================================================
   PWA：Service Worker 註冊、更新提示、安裝按鈕、連線狀態
   ========================================================= */

let toastTimer;
/** 底部提示訊息；可附一個動作按鈕 */
export function toast(msg, actionText, onAction, ms = 4500) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.innerHTML = '';
  const span = document.createElement('span'); span.innerHTML = msg; el.appendChild(span);
  if (actionText) {
    const b = document.createElement('button'); b.textContent = actionText;
    b.onclick = () => { el.classList.remove('show'); onAction && onAction(); };
    el.appendChild(b);
  }
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), actionText ? Math.max(ms, 9000) : ms);
}

/* ---------- Service Worker ---------- */
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  let userAskedReload = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (userAskedReload) location.reload();
  });
  window.addEventListener('load', async () => {
    try {
      const reg = await navigator.serviceWorker.register('./sw.js', { scope: './' });
      const promptUpdate = w => toast('🆕 教室有新版本可用', '立即更新', () => { userAskedReload = true; w.postMessage('SKIP_WAITING'); });
      if (reg.waiting && navigator.serviceWorker.controller) promptUpdate(reg.waiting);
      reg.addEventListener('updatefound', () => {
        const w = reg.installing;
        w && w.addEventListener('statechange', () => {
          if (w.state === 'installed') {
            if (navigator.serviceWorker.controller) promptUpdate(w);
            else toast('✅ 已可離線使用：下次沒有網路也能開啟教室');
          }
        });
      });
      // 每小時檢查一次更新（教室電腦常整天開著）
      setInterval(() => reg.update().catch(() => { }), 60 * 60 * 1000);
    } catch (e) {
      console.warn('[PWA] Service Worker 註冊失敗', e);
    }
  });
}

/* ---------- 安裝到主畫面 ---------- */
const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isStandalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
let deferred = null;

function installBtn() { return document.getElementById('bInstall'); }

window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  deferred = e;
  const b = installBtn(); if (b) b.hidden = false;
});
window.addEventListener('appinstalled', () => {
  deferred = null;
  const b = installBtn(); if (b) b.hidden = true;
  toast('🎉 已安裝！可以從桌面或主畫面直接開啟');
});

document.addEventListener('DOMContentLoaded', () => {
  const b = installBtn(); if (!b) return;
  if (isIOS && !isStandalone) b.hidden = false; // iOS 沒有 beforeinstallprompt，改顯示教學
  b.addEventListener('click', async () => {
    if (deferred) {
      deferred.prompt();
      const { outcome } = await deferred.userChoice;
      if (outcome === 'accepted') b.hidden = true;
      deferred = null;
    } else if (isIOS) {
      toast('📲 在 Safari 點下方「分享」<b>⬆︎</b>，再選「<b>加入主畫面</b>」', null, null, 8000);
    } else {
      toast('請使用瀏覽器選單中的「安裝應用程式」或「加到主畫面」');
    }
  });
});

/* ---------- 連線狀態 ---------- */
window.addEventListener('offline', () => toast('📴 目前離線：已快取的教室內容仍可使用'));
window.addEventListener('online', () => toast('🌐 已恢復網路連線'));
