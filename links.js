// Reads links.txt. Bad lines are skipped, so one typo cannot break the other QRs.
async function loadLinks() {
  const r = await fetch('links.txt?t=' + Date.now(), { cache: 'no-store' });
  if (!r.ok) throw new Error('links.txt ' + r.status);
  const map = new Map(), bad = [];
  (await r.text()).replace(/^\uFEFF/, '').split(/\r?\n/).forEach((line, i) => {
    line = line.trim();
    if (!line || line[0] === '#') return;
    const m = line.match(/^([A-Za-z0-9_-]+)\s+(\S+)$/);
    let url = null;
    try { url = new URL(m[2]); } catch (e) {}
    if (!url || !/^https?:$/.test(url.protocol) || map.has(m[1].toLowerCase())) bad.push(i + 1);
    else map.set(m[1].toLowerCase(), url.href);
  });
  return { map, bad };
}
