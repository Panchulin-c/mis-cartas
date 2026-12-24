'use strict';
/* Pinta el último Inicio guardado apenas abre, mientras se carga lo demás. Lo guarda saveSnap() en app.js; render() lo reemplaza. */
(() => {
  if (/^#[vk]=/.test(location.hash)) return;
  let s = null; try { s = localStorage.getItem('snap'); } catch {}
  if (!s) return;
  const m = document.getElementById('main'); m.innerHTML = s; m.inert = true; m.classList.add('snap');
  document.querySelector('#nav [data-v=home]').classList.add('on');
})();
