/* Boutique Sunset FA : produits et prix lus sur Tebex, paiement sur la page Tebex.
   Le jeton est PUBLIC (lecture et paniers seulement). La clé secrète ne doit jamais être mise ici. */
const JETON = '140m0-b1b872a8d5e1e150cd5be7531c50b66cd83f8041';

// Numéros des packages Tebex. Les prix et les promos viennent de Tebex.
const VIP = [
  { id: 'premium', nom: 'VIP Premium', mois: { 1: 7933714, 3: 7933944, 6: 7933949, 12: 7933953 } },
  { id: 'ultra', nom: 'VIP Ultra', mois: { 1: 7933718, 3: 7933954, 6: 7933957, 12: 7933958 } },
];
const AVANTAGES = [   // les mêmes que Config.Vip en jeu
  { niveau: 0, nom: 'Jeux VIP', texte: 'Bras de fer, fléchettes, dés menteurs et quatre à la suite. Vos amis sans VIP peuvent vous rejoindre.' },
  { niveau: 0, nom: 'Corde de remorquage', texte: 'Attachez deux véhicules pour remorquer l\'un avec l\'autre.' },
  { niveau: 1, nom: 'Bâche', texte: 'Votre véhicule reste à sa place après un redémarrage, sans fourrière.' },
];
const COINS = [
  { id: 7933896, coins: 100, nom: 'Pack Découverte' },
  { id: 7933913, coins: 500, nom: 'Pack Bronze' },
  { id: 7933921, coins: 1200, nom: 'Pack Argent' },
  { id: 7933923, coins: 3000, nom: 'Pack Or' },
  { id: 7933924, coins: 5000, nom: 'Pack Diamant' },
  { id: 7933928, coins: 7000, nom: 'Pack Ultime' },
];
const CARTES = [7933966, 7933967, 7933968, 7933969];

const API = 'https://headless.tebex.io/api', COMPTE = `${API}/accounts/${JETON}`;
const PAGE = location.origin + location.pathname;
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const euros = (n, devise) => new Intl.NumberFormat('fr-FR', { style: 'currency', currency: devise || 'EUR' }).format(n);
const rond = (n, devise) => euros(n, devise).replace(/,00(?=\D*$)/, '');
const nombre = (n) => n.toLocaleString('fr-FR');
const lire = (c) => { try { return localStorage.getItem(`sfa-${c}`); } catch { return null; } };
const garder = (c, v) => { try { v == null ? localStorage.removeItem(`sfa-${c}`) : localStorage.setItem(`sfa-${c}`, v); } catch { /* navigation privée */ } };

let produits = {}, duree = 1, carte = CARTES[0], panier = null, attente = null, alerte = '', occupe = false;

async function appel(url, corps) {
  const r = await fetch(url, { method: corps ? 'POST' : 'GET', headers: corps ? { 'Content-Type': 'application/json', Accept: 'application/json' } : { Accept: 'application/json' }, body: corps && JSON.stringify(corps) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(d.detail || d.title || `code ${r.status}`), { code: r.status });
  return d.data ?? d;
}

/* ── Page ── */
const prix = (p) => (p ? `<div class="prix">${rond(p.total_price, p.currency)}${p.discount > 0 ? `<s>${rond(p.total_price + p.discount, p.currency)}</s>` : ''}</div>` : '<div class="prix"><i class="attend"></i></div>');
const acheter = (id, texte) => `<button type="button" class="bouton" data-achat="${id}" ${produits[id] ? '' : 'disabled'}>${texte}</button>`;
const delai = (m) => (m === 1 ? 'par mois' : m === 12 ? 'par an' : `tous les ${m} mois`);

function page() {
  $('#durees').innerHTML = [1, 3, 6, 12].map((m) => `<button type="button" data-duree="${m}" aria-pressed="${m === duree}">${m === 12 ? '1 an' : `${m} mois`}</button>`).join('');
  $('#vips').innerHTML = VIP.map((v, rang) => {
    const p = produits[v.mois[duree]], un = produits[v.mois[1]], remise = p && un ? Math.round(100 - p.total_price / duree / un.total_price * 100) : 0;
    return `<article class="vip ${v.id}"><img src="img/vip-${v.id}.webp" alt=""><h3>${v.nom}</h3>
      <div class="offre"><div>${prix(p)}<p>${delai(duree)}${duree > 1 && p ? `, soit ${euros(p.total_price / duree, p.currency)} par mois${remise > 0 ? ` <b>−${remise} %</b>` : ''}` : ''}</p></div>${acheter(v.mois[duree], 'S\'abonner')}</div>
      <ul class="plus">${AVANTAGES.map((a) => { const oui = a.niveau <= rang; return `<li class="${oui ? '' : 'non'}"><svg class="i" aria-hidden="true"><use href="#i-check"/></svg><strong>${a.nom}</strong>${oui ? a.texte : `Avec le ${VIP[a.niveau].nom}`}</li>`; }).join('')}</ul></article>`;
  }).join('');
  $('#packs').innerHTML = COINS.map((c, i) => `<article class="pack"><img src="img/coins-${i + 1}.webp" alt="" width="780" height="670" loading="lazy"><h3>${nombre(c.coins)} <small>coins</small></h3><p>${c.nom}</p>${prix(produits[c.id])}${acheter(c.id, 'Acheter')}</article>`).join('');
  $('#montants').innerHTML = CARTES.map((id) => `<button type="button" data-carte="${id}" aria-pressed="${id === carte}">${produits[id] ? rond(produits[id].total_price, produits[id].currency) : '…'}</button>`).join('');
  const c = produits[carte];
  $('#offrir').disabled = !c; $('#offrir').dataset.achat = carte;
  $('#offrir').textContent = c ? `Offrir ${rond(c.total_price, c.currency)}` : 'Offrir la carte';
}

/* ── Panier (gardé par Tebex, seul son numéro reste dans le navigateur) ── */
const articles = () => (panier && panier.packages) || [];
const connecte = () => !!(panier && panier.username_id);
const nomDe = (a) => {
  const c = COINS.find((x) => x.id === a.id), v = VIP.find((x) => Object.values(x.mois).includes(a.id));
  if (c) return [`${nombre(c.coins)} coins`, c.nom];
  if (v) return [v.nom, `Abonnement, ${delai(+Object.keys(v.mois).find((m) => v.mois[m] === a.id))}`];
  return [a.name, ''];
};

function dessiner() {
  const n = articles().reduce((t, a) => t + (a.in_basket?.quantity || 1), 0);
  $('#nombre').hidden = !n; $('#nombre').textContent = n;
  const rouge = alerte ? `<p class="alerte" role="alert">${esc(alerte)}</p>` : '';
  const sur = '<p class="sur"><svg class="i" aria-hidden="true"><use href="#i-lock"/></svg>Paiement sécurisé par Tebex</p>';
  let h;
  if (occupe) h = '<p>Un instant…</p>';
  else if (attente && !connecte()) h = `${rouge}<div class="ligne"><strong>${esc(nomDe({ id: attente, name: produits[attente]?.name })[0])}</strong><span>${produits[attente] ? euros(produits[attente].total_price, produits[attente].currency) : ''}</span></div>
    <p>Connectez-vous avec le compte Cfx.re relié à votre FiveM : c'est lui qui recevra l'achat en jeu.</p><button type="button" class="bouton" data-connexion>Se connecter avec FiveM</button>`;
  else if (!n) h = `${rouge}<p>Votre panier est vide.</p>${connecte() ? compte() : ''}`;
  else h = `${rouge}${articles().map((a) => { const [t, s] = nomDe(a), q = a.in_basket?.quantity || 1; return `<div class="ligne"><strong>${esc(t)}${q > 1 ? ` × ${q}` : ''}</strong><span>${euros(produits[a.id] ? produits[a.id].total_price * q : a.in_basket?.price ?? 0, panier.currency)}</span><small>${esc(s)}</small><button type="button" data-retirer="${a.id}">Retirer</button></div>`; }).join('')}
    ${panier.giftcards?.length ? '<p>Carte cadeau ajoutée. Ce qu\'il reste à payer s\'affiche sur la page de paiement.</p>' : '<form class="code" id="code"><input name="code" placeholder="Code de carte cadeau" aria-label="Code de carte cadeau" autocomplete="off" required><button>Ajouter</button></form>'}
    <div class="bas"><div class="total"><span>Total</span><span class="prix">${euros(panier.total_price, panier.currency)}</span></div><button type="button" class="bouton" data-payer>Payer</button>${compte()}${sur}</div>`;
  $('#contenuPanier').innerHTML = h;
}
const compte = () => `<div class="compte"><span>Compte : ${esc(panier.username)}</span><button type="button" class="lien" data-deconnexion>Changer</button></div>`;
const montrer = () => { dessiner(); if (!$('#panier').open) $('#panier').showModal(); };

// Une action à la fois ; une erreur de Tebex s'affiche dans le panier
async function faire(action) {
  if (occupe) return;
  occupe = true; alerte = ''; montrer();
  try { await action(); } catch (e) { alerte = e.code === undefined ? 'Tebex ne répond pas. Vérifiez votre connexion, puis réessayez.' : traduire(e.message); }
  occupe = false; dessiner();
}
const traduire = (t) => ({ 'Gift card not found': 'Ce code de carte cadeau n\'existe pas.' }[t] || `Tebex a refusé : ${t}`);

async function relire() {
  const num = lire('panier');
  panier = null;
  if (!num) return;
  try { panier = await appel(`${COMPTE}/baskets/${encodeURIComponent(num)}`); } catch (e) { if (e.code !== 404) throw e; }
  if (!panier || panier.complete) { panier = null; garder('panier'); }   // expiré ou déjà payé
}
async function assurer() {
  if (panier) return;
  panier = await appel(`${COMPTE}/baskets`, { complete_url: `${PAGE}?merci=1`, cancel_url: PAGE, complete_auto_redirect: true });
  garder('panier', panier.ident);
}
async function ajouter(id) {
  const vip = VIP.find((v) => Object.values(v.mois).includes(id));
  if (vip && articles().some((a) => a.id === id)) return;   // un seul abonnement
  panier = await appel(`${API}/baskets/${panier.ident}/packages`, { package_id: String(id), quantity: 1 });
}
const vouloir = (id) => faire(async () => {
  attente = id; garder('attente', id);
  await relire(); await assurer();
  if (connecte()) { await ajouter(id); attente = null; garder('attente'); }
});

/* ── Clics ── */
const menu = $('#menu'), burger = $('#burger');
function fermerMenu() {
  menu.classList.remove('ouvert'); burger.setAttribute('aria-expanded', 'false'); burger.querySelector('use').setAttribute('href', '#i-menu');
  menu.querySelectorAll('.groupe').forEach((g) => groupe(g, false));
}
function groupe(g, o) { g.classList.toggle('ouvert', o); g.querySelector('button')?.setAttribute('aria-expanded', o); }

document.addEventListener('click', (e) => {
  const b = e.target.closest('button'), d = b ? b.dataset : {};
  if (innerWidth > 1000) { const g = e.target.closest('.groupe'), etait = g?.classList.contains('ouvert'); menu.querySelectorAll('.groupe').forEach((x) => groupe(x, x === g && b && !etait)); }
  if (e.target === $('#panier') || 'fermer' in d) { $('#panier').close(); return; }
  if (!b) return;
  if (b === burger) { const o = !menu.classList.contains('ouvert'); fermerMenu(); if (o) { menu.classList.add('ouvert'); burger.setAttribute('aria-expanded', 'true'); burger.querySelector('use').setAttribute('href', '#i-x'); } }
  else if (b.id === 'ouvrirPanier') { fermerMenu(); faire(relire); }
  else if (d.duree) { duree = +d.duree; page(); $(`[data-duree="${duree}"]`).focus({ preventScroll: true }); }
  else if (d.carte) { carte = +d.carte; page(); $(`[data-carte="${carte}"]`).focus({ preventScroll: true }); }
  else if (d.achat) vouloir(+d.achat);
  else if (d.retirer) faire(async () => { panier = await appel(`${API}/baskets/${panier.ident}/packages/remove`, { package_id: d.retirer }); });
  else if ('connexion' in d) faire(async () => {
    await assurer();
    const [m] = await appel(`${COMPTE}/baskets/${panier.ident}/auth?returnUrl=${encodeURIComponent(`${PAGE}?retour=1`)}`);
    location.href = m.url; await new Promise(() => {});
  });
  else if ('deconnexion' in d) { panier = attente = null; garder('panier'); garder('attente'); alerte = ''; dessiner(); }
  else if ('payer' in d) faire(async () => {
    await relire();
    if (!panier?.links?.checkout) throw Object.assign(new Error('panier expiré, ajoutez vos articles à nouveau'), { code: 0 });
    location.href = panier.links.checkout; await new Promise(() => {});
  });
});
document.addEventListener('submit', (e) => {
  e.preventDefault();
  const code = new FormData(e.target).get('code').replace(/\s/g, '');
  faire(async () => { await appel(`${COMPTE}/baskets/${panier.ident}/giftcards`, { card_number: code }); await relire(); });
});
addEventListener('keydown', (e) => { if (e.key === 'Escape') fermerMenu(); });
addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });   // retour arrière depuis Tebex

/* ── Démarrage ── */
(async () => {
  const q = new URLSearchParams(location.search);
  page();
  try {
    for (const c of await appel(`${COMPTE}/categories?includePackages=1`)) for (const p of c.packages) produits[p.id] = p;
  } catch {
    $('#panne').hidden = false; $('#panne').textContent = 'Les prix ne se chargent pas : Tebex ne répond pas. Rechargez la page dans quelques minutes.';
  }
  CARTES.sort((a, b) => (produits[a]?.total_price || 0) - (produits[b]?.total_price || 0)); carte = CARTES[0];
  page();
  if (location.search) history.replaceState(null, '', PAGE + location.hash);
  if (q.has('merci')) {
    garder('panier'); garder('attente');
    $('#titrePanier').textContent = 'Merci !'; montrer();
    $('#contenuPanier').innerHTML = '<p>Votre paiement est validé. VIP et coins arrivent en jeu dans quelques minutes, ou à votre prochaine connexion. Le code d\'une carte cadeau arrive par e-mail.</p><button type="button" class="bouton" data-fermer>Fermer</button>';
    $('#panier').addEventListener('close', () => { $('#titrePanier').textContent = 'Votre panier'; }, { once: true });
  } else if (q.has('retour') && +lire('attente')) await vouloir(+lire('attente'));
  else if (produits[q.get('achat')]) await vouloir(+q.get('achat'));   // lien direct : /boutique/?achat=7933714
  else { await relire().catch(() => {}); dessiner(); }
})();
