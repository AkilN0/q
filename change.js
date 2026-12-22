const $ = i => document.getElementById(i), base = new URL('.', location.href);
const gh = location.hostname.split('.')[0], repo = base.pathname.split('/')[1] || location.hostname;
const api = 'https://api.github.com/repos/' + gh + '/' + repo + '/contents/links.txt';
const say = (t, c) => { $('msg').textContent = t; $('msg').className = 'c ' + (c || '') };
const getKey = () => { try { return localStorage.getItem('qrkey') || '' } catch (e) { return '' } };
const showKey = () => { $('ks').textContent = getKey() ? '(added)' : '(not added yet)' };
$('ksave').onclick = () => { const k = $('key').value.trim(); if (k) localStorage.setItem('qrkey', k); $('key').value = ''; showKey() };
$('kdel').onclick = () => { localStorage.removeItem('qrkey'); showKey() };
showKey();

async function decode(file) {
  const src = URL.createObjectURL(file), img = new Image();
  try { img.src = src; await img.decode() } catch (e) { return null } finally { URL.revokeObjectURL(src) }
  const w = img.naturalWidth || 800, h = img.naturalHeight || 800;
  for (const size of [800, 500, 1400, 300]) { // small and large tries, white margin added
    const k = size / Math.max(w, h), c = document.createElement('canvas'), x = c.getContext('2d');
    c.width = w * k + 60; c.height = h * k + 60;
    x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 30, 30, w * k, h * k);
    const r = jsQR(x.getImageData(0, 0, c.width, c.height).data, c.width, c.height);
    if (r && r.data) return r.data;
  }
  return null;
}
function ownCode(text) { // short code if this QR belongs to this site
  let u; try { u = new URL(text) } catch (e) { return null }
  if (u.host !== base.host || u.pathname.replace(/index\.html$/, '') !== base.pathname) return null;
  return u.search.slice(1).split(/[&=]/)[0].toLowerCase() || null;
}
async function read(file) {
  if (!file) return;
  $('f').hidden = true; say('Reading…');
  const text = await decode(file);
  if (!text) return say('No QR found in this image. Try a sharper, straight picture.', 'no');
  const code = ownCode(text);
  $('code').readOnly = !!code; $('code').value = code || ''; $('url').value = '';
  if (code) {
    const { map } = await loadLinks();
    say(map.has(code) ? 'This QR now opens ' + map.get(code) : 'This QR has no destination yet. Add one below.');
  } else {
    say('This QR was not made here. It contains: ' + text + ' — that is fixed inside the image and cannot be changed from this page. To get a QR you can change, enter a new short code below, save, then download the new QR.', 'no');
    if (/^https?:/i.test(text)) $('url').value = text;
  }
  $('f').hidden = false;
}
const run = f => read(f).catch(() => say('Something went wrong. Reload and try again.', 'no'));
$('file').onchange = e => { run(e.target.files[0]); e.target.value = '' };
['dragover', 'dragleave', 'drop'].forEach(n => $('drop').addEventListener(n, e => { e.preventDefault(); $('drop').classList.toggle('on', n === 'dragover'); if (n === 'drop') run(e.dataTransfer.files[0]) }));

function setLine(text, code, url) {
  const L = text.split('\n'), i = L.findIndex(l => l.trim().split(/\s+/)[0].toLowerCase() === code);
  if (i >= 0) L[i] = code + ' ' + url;
  else { while (L.length && !L[L.length - 1].trim()) L.pop(); L.push(code + ' ' + url, '') }
  return L.join('\n');
}
async function call(opt) {
  const r = await fetch(api + (opt ? '' : '?ref=main&t=' + Date.now()), { cache: 'no-store', ...opt, headers: { Authorization: 'Bearer ' + getKey(), Accept: 'application/vnd.github+json' } });
  if (r.ok) return r.json();
  throw new Error(r.status === 409 ? 'The list changed meanwhile. Save again.' : [401, 403, 404].includes(r.status) ? 'GitHub did not accept the key. Check that it covers this repository with Contents: Read and write.' : 'GitHub error ' + r.status + '. Try again.');
}
$('f').onsubmit = async e => {
  e.preventDefault();
  const code = $('code').value.trim().toLowerCase(), isNew = !$('code').readOnly;
  let u; try { u = new URL($('url').value.trim()) } catch (x) {}
  if (!u || !/^https?:$/.test(u.protocol)) return say('Enter a full link starting with https://', 'no');
  if (ownCode(u.href)) return say('That link is one of your own QR links. Enter the final destination.', 'no');
  if (!getKey()) { $('keybox').open = true; return say('Add your GitHub key below first, then save again.', 'no') }
  $('go').disabled = true; say('Saving…');
  try {
    const f = await call(), old = new TextDecoder().decode(Uint8Array.from(atob(f.content.replace(/\s/g, '')), c => c.charCodeAt(0)));
    if (isNew && old.split('\n').some(l => l.trim().split(/\s+/)[0].toLowerCase() === code)) throw new Error('That short code is already used. Choose another.');
    const bytes = new TextEncoder().encode(setLine(old, code, u.href));
    await call({ method: 'PUT', body: JSON.stringify({ message: 'Update ' + code, branch: 'main', sha: f.sha, content: btoa(Array.from(bytes, b => String.fromCharCode(b)).join('')) }) });
    say('Saved. This QR will open ' + u.href + ' in a few minutes.' + (isNew ? ' Then download it from All QRs.' : ' No need to print again.'), 'ok');
    $('code').readOnly = true;
  } catch (x) { say(x.message === 'Failed to fetch' ? 'No connection to GitHub. Try again.' : x.message, 'no') }
  $('go').disabled = false;
};
