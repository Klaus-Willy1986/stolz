'use strict';
/* ===== Start ===== */
let wasWide = isWide();
window.addEventListener('resize', () => { if (isWide() !== wasWide) { wasWide = isWide(); render(); } });
render();
if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
window.addEventListener('beforeunload', e => { if (cart.length) { e.preventDefault(); e.returnValue = ''; } });
setInterval(updateSub, 15000);
