/* GLB (glTF 2.0) मॉडल पढ़ना और दिखाना। सिर्फ़ स्थिर मेश और रंग वाला टेक्सचर; कंकाल-एनीमेशन नहीं। */
(function () {
  'use strict';
  const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  const mul = (a, b) => { const o = new Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; };
  function local(n) {
    if (n.matrix) return n.matrix;
    const [x, y, z, w] = n.rotation || [0, 0, 0, 1], [sx, sy, sz] = n.scale || [1, 1, 1], t = n.translation || [0, 0, 0];
    return [(1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0,
      2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
      2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0, t[0], t[1], t[2], 1];
  }
  const SIZE = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }, COUNT = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };

  function parse(buf, maxVerts) {
    const dv = new DataView(buf);
    if (buf.byteLength < 20 || dv.getUint32(0, true) !== 0x46546c67) throw new Error('यह GLB फ़ाइल नहीं है');
    const jlen = dv.getUint32(12, true), json = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, jlen))), bin = 20 + jlen + 8;
    if ((json.extensionsRequired || []).some(e => /draco|meshopt|basisu/i.test(e))) throw new Error('कंप्रेस्ड GLB नहीं चलेगी, बिना Draco के एक्सपोर्ट करें');
    function read(index) {
      const a = json.accessors[index], v = json.bufferViews[a.bufferView], n = COUNT[a.type], s = SIZE[a.componentType];
      const stride = v.byteStride || n * s, start = bin + (v.byteOffset || 0) + (a.byteOffset || 0), out = new Float64Array(a.count * n);
      const get = { 5120: 'getInt8', 5121: 'getUint8', 5122: 'getInt16', 5123: 'getUint16', 5125: 'getUint32', 5126: 'getFloat32' }[a.componentType];
      const norm = a.normalized ? { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 }[a.componentType] || 1 : 1;
      for (let i = 0; i < a.count; i++) for (let k = 0; k < n; k++) out[i * n + k] = dv[get](start + i * stride + k * s, true) / norm;
      return out;
    }
    const prims = [], min = [1e9, 1e9, 1e9], max = [-1e9, -1e9, -1e9];
    let total = 0;
    function visit(i, parent, depth) {
      if (depth > 64) return;
      const node = json.nodes[i], m = mul(parent, local(node));
      if (node.mesh !== undefined) for (const p of json.meshes[node.mesh].primitives) {
        if (p.mode !== undefined && p.mode !== 4) continue;
        const pos = read(p.attributes.POSITION), nor = p.attributes.NORMAL !== undefined ? read(p.attributes.NORMAL) : null;
        const uv = p.attributes.TEXCOORD_0 !== undefined ? read(p.attributes.TEXCOORD_0) : null;
        const idx = p.indices !== undefined ? read(p.indices) : null, count = idx ? idx.length : pos.length / 3;
        total += count / 3;
        if (total > (maxVerts || 120000)) throw new Error('मॉडल बहुत भारी है (त्रिभुज कम करें)');
        const data = new Float32Array(count * 8);
        for (let k = 0; k < count; k++) {
          const v = idx ? idx[k] : k, x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2];
          const w = [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];
          const a = nor ? nor[v * 3] : 0, b = nor ? nor[v * 3 + 1] : 1, c = nor ? nor[v * 3 + 2] : 0;
          data.set([w[0], w[1], w[2], m[0] * a + m[4] * b + m[8] * c, m[1] * a + m[5] * b + m[9] * c, m[2] * a + m[6] * b + m[10] * c, uv ? uv[v * 2] : 0, uv ? uv[v * 2 + 1] : 0], k * 8);
          for (let q = 0; q < 3; q++) { min[q] = Math.min(min[q], w[q]); max[q] = Math.max(max[q], w[q]); }
        }
        const mat = (json.materials || [])[p.material] || {}, pbr = mat.pbrMetallicRoughness || {};
        let image = null;
        if (pbr.baseColorTexture) {
          const im = json.images[json.textures[pbr.baseColorTexture.index].source];
          if (im && im.bufferView !== undefined) { const v = json.bufferViews[im.bufferView]; image = new Blob([new Uint8Array(buf, bin + (v.byteOffset || 0), v.byteLength)], { type: im.mimeType }); }
        }
        prims.push({ data, image, color: (pbr.baseColorFactor || [1, 1, 1]).slice(0, 3) });
      }
      for (const c of node.children || []) visit(c, m, depth + 1);
    }
    const scene = json.scenes[json.scene || 0];
    for (const n of scene.nodes) visit(n, I, 0);
    if (!prims.length) throw new Error('मॉडल में कोई मेश नहीं है');
    return { prims, min, max };
  }

  /* इमोट = पूरे शरीर की हरकत (बिना कंकाल वाले मॉडल पर भी चलती है) */
  function motion(name, t) {
    const s = Math.sin, m = { dy: 0, yaw: 0, roll: 0, pitch: 0, sy: 1 };
    if (name === 'dance') { m.dy = Math.abs(s(t * 7)) * 0.18; m.roll = s(t * 7) * 0.18; m.yaw = s(t * 3.5) * 0.5; }
    else if (name === 'spin') { m.yaw = t * 7; m.dy = 0.05; }
    else if (name === 'jump') { m.dy = Math.abs(s(t * 5)) * 0.6; m.sy = 1 - Math.max(0, 0.15 - m.dy); }
    else if (name === 'bow') { m.pitch = Math.max(0, s(t * 3)) * 0.8; }
    else if (name === 'wave') { m.roll = s(t * 8) * 0.12; }
    else if (name === 'push') { m.pitch = 1.35 + s(t * 8) * 0.12; m.dy = 0.05; }
    return m;
  }
  const MOTIONS = ['dance', 'spin', 'jump', 'bow', 'wave', 'push'];
  window.GLB = { parse, motion, MOTIONS };
})();
