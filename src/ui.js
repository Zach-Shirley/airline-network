// Helpers for the page: formatting, icons, and updating HTML in place so a tap never lands on a replaced button.
export const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const int = n => Math.round(n).toLocaleString('en-US');
export const money = n => { const a = Math.abs(n), s = n < 0 ? '−$' : '$'; return a < 1e5 ? s + int(a) : a < 1e6 ? s + Math.floor(a / 1e3) + 'K' : a < 1e9 ? s + (a / 1e6).toFixed(a < 1e8 ? 2 : 1) + 'M' : s + (a / 1e9).toFixed(2) + 'B'; };
export const short = n => n < 1e4 ? int(n) : n < 1e6 ? (n / 1e3).toFixed(n < 1e5 ? 1 : 0) + 'K' : (n / 1e6).toFixed(2) + 'M';
export const plural = (n, w) => `${int(n)} ${w}${Math.round(n) === 1 ? '' : 's'}`;
const P = {
  link: '<circle cx="5" cy="18" r="2.6"/><circle cx="19" cy="7" r="2.6"/><path d="M6 15.5C8 9 12 6.500 16.400 6.800"/>', list: '<path d="M4 6h16M4 12h16M4 18h10"/>', globe: '<circle cx="12" cy="12" r="8.500"/><path d="M3.500 12h17M12 3.500c5 5.500 5 11.500 0 17M12 3.500c-5 5.500-5 11.500 0 17"/>', office: '<path d="M5 20V5l8-2v17M13 9h6v11M3 20h18M8 8h2M8 12h2M8 16h2M16 13h0M16 16h0"/>', flag: '<path d="M6 21V4M6 5c4-2.500 7 2 12 0v8c-5 2-8-2.500-12 0"/>',
  pause: '<path d="M9 6v12M15 6v12"/>', play: '<path d="M8 5.500v13l10-6.500z" fill="currentColor"/>', menu: '<path d="M4 7h16M4 12h16M4 17h16"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>', fit: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
};
export const icon = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${P[n]}</svg>`;
export const star = on => `<svg viewBox="0 0 24 24" class="${on ? 'on' : ''}"><path d="M12 2.500l2.900 6.200 6.800.8-5 4.600 1.300 6.700L12 17.500l-6 3.300 1.300-6.700-5-4.600 6.800-.8z"/></svg>`;
const tpl = document.createElement('template');
export function put(el, html) { if (el._h === html) return; el._h = html; tpl.innerHTML = html; morph(el, tpl.content); }
function morph(a, b) {
  const A = [...a.childNodes], B = [...b.childNodes];
  B.forEach((n, i) => { const o = A[i]; if (!o) a.appendChild(n); else if (o.nodeType !== n.nodeType || o.nodeName !== n.nodeName || (o.dataset?.key || '') !== (n.dataset?.key || '')) a.replaceChild(n, o); else if (o.nodeType === 3) { if (o.data !== n.data) o.data = n.data; } else { for (const { name } of [...o.attributes]) if (!n.hasAttribute(name)) o.removeAttribute(name); for (const { name, value } of [...n.attributes]) if (o.getAttribute(name) !== value) o.setAttribute(name, value); if (o.nodeName !== 'INPUT') morph(o, n); } });
  for (let i = B.length; i < A.length; i++) A[i].remove();
}
