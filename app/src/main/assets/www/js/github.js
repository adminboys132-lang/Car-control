/* GitHub में सीधे प्रकाशित करना। token सिर्फ़ इस फ़ोन में रहता है और सिर्फ़ api.github.com को जाता है। */
(function () {
  'use strict';
  const API = 'https://api.github.com/repos/adminboys132-lang/Car/contents/';
  let token = '';
  try { token = localStorage.getItem('pfc_token') || ''; } catch (e) { /* खाली */ }
  async function call(path, method, body) {
    const r = await fetch(API + path + (method ? '' : '?ref=main&t=' + Date.now()), {
      method: method || 'GET', cache: 'no-store',
      headers: Object.assign({ Accept: 'application/vnd.github+json' }, token ? { Authorization: 'Bearer ' + token } : {}),
      body: body ? JSON.stringify(Object.assign({ branch: 'main' }, body)) : undefined
    });
    if (!r.ok) {
      const e = new Error(r.status === 401 ? 'token गलत या ख़त्म है' : r.status === 403 || r.status === 404 ? 'अनुमति नहीं: token को Car पर Contents: Read and write दें (' + r.status + ')' : 'GitHub ने मना किया (' + r.status + ')');
      e.status = r.status; throw e;
    }
    return r.json();
  }
  const toB64 = buf => { const a = new Uint8Array(buf); let s = ''; for (let i = 0; i < a.length; i += 32768) s += String.fromCharCode.apply(null, a.subarray(i, i + 32768)); return btoa(s); };
  const text = b64 => new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\s/g, '')), c => c.charCodeAt(0)));
  let chain = Promise.resolve();
  const GH = {
    hasToken: () => !!token,
    setToken(t) { token = t.trim(); try { localStorage.setItem('pfc_token', token); } catch (e) { /* खाली */ } },
    async read() { const f = await call('config/admin.json'); return { sha: f.sha, config: JSON.parse(text(f.content)) }; },
    /* पढ़ो → बदलो → लिखो; बीच में कोई और लिख दे तो दोबारा */
    update(op) {
      const job = chain.then(async () => {
        if (!token) throw new Error('पहले सेटिंग में GitHub token डालें');
        for (let n = 0; ; n++) {
          const { sha, config } = await GH.read(), next = Logic.apply(config, op);
          try {
            await call('config/admin.json', 'PUT', { message: 'controller: ' + op.kind, sha, content: toB64(new TextEncoder().encode(JSON.stringify(next, null, 2) + '\n')) });
            return next;
          } catch (e) { if (n >= 3 || (e.status !== 409 && e.status !== 422)) throw e; }
        }
      });
      chain = job.catch(() => {});
      return job;
    },
    upload: (path, buf) => call(path, 'PUT', { message: 'controller: upload ' + path, content: toB64(buf) }),
    async remove(path) { const f = await call(path); await call(path, 'DELETE', { message: 'controller: delete ' + path, sha: f.sha }); }
  };
  window.GH = GH;
})();
