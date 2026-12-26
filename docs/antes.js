'use strict';
/* Pinta el último Inicio guardado apenas abre, mientras se carga lo demás. Lo guarda saveSnap() en app.js; render() lo reemplaza. */
(() => {
  if (/^#[vk]=/.test(location.hash)) return;
  try { const p = (localStorage.getItem('pal') || '').split(','); if (p.length === 4) ['--blue', '--b2', '--b3', '--yel'].forEach((n, i) => document.documentElement.style.setProperty(n, p[i])); } catch {}
  try { const t = localStorage.getItem('tema'); if (t) document.documentElement.style.colorScheme = t; } catch {}
  let s = null; try { s = localStorage.getItem('snap'); } catch {}
  try { if (!s && !/(^|\.)github\.io$/.test(location.hostname) && !['nube', 'prueba', 'nbout'].some(k => localStorage.getItem(k))) document.body.classList.add('land'); } catch {} // portada pública: sin barra que aparezca y desaparezca
  if (!s) return;
  const m = document.getElementById('main'); m.innerHTML = s; m.inert = true; m.classList.add('snap');
  document.querySelector('#nav [data-v=home]').classList.add('on');
})();
