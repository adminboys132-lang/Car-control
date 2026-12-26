/* छोटा WebGL रेंडरर (कोई बाहरी लाइब्रेरी नहीं) */
(function () {
  'use strict';
  const VS = 'attribute vec3 p,n,c;uniform mat4 vp,m;uniform vec3 t,eye;uniform float far;varying vec3 col;varying float fog;' +
    'void main(){vec4 w=m*vec4(p,1.0);gl_Position=vp*w;vec3 N=normalize(mat3(m[0].xyz,m[1].xyz,m[2].xyz)*n);' +
    'col=c*t*(0.58+0.42*max(dot(N,normalize(vec3(0.4,1.0,0.3))),0.0));fog=clamp((distance(w.xyz,eye)-far*0.5)/(far*0.5),0.0,1.0);}';
  const FS = 'precision mediump float;varying vec3 col;varying float fog;void main(){gl_FragColor=vec4(mix(col,vec3(0.55,0.72,0.9),fog),1.0);}';

  function persp(fov, asp, near, far) {
    const f = 1 / Math.tan(fov / 2), d = near - far;
    return [f / asp, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / d, -1, 0, 0, 2 * far * near / d, 0];
  }
  function look(eye, dir) {
    const l = Math.hypot(...dir), z = [-dir[0] / l, -dir[1] / l, -dir[2] / l];
    let x = [z[2], 0, -z[0]]; const xl = Math.hypot(...x) || 1; x = [x[0] / xl, 0, x[2] / xl];
    const y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
    const d = v => -(v[0] * eye[0] + v[1] * eye[1] + v[2] * eye[2]);
    return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, d(x), d(y), d(z), 1];
  }
  function mul(a, b) {
    const o = new Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++)
      o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    return o;
  }

  /* मेश बिल्डर: हर वर्टेक्स = स्थिति, नॉर्मल, रंग */
  function Mesh() { this.v = []; }
  Mesh.prototype.tri = function (a, b, c, col) {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    for (const p of [a, b, c]) this.v.push(p[0], p[1], p[2], n[0], n[1], n[2], col[0], col[1], col[2]);
  };
  Mesh.prototype.quad = function (a, b, c, d, col) { this.tri(a, b, c, col); this.tri(a, c, d, col); };
  Mesh.prototype.box = function (x1, y1, z1, x2, y2, z2, col) {
    const p = (i, j, k) => [i ? x2 : x1, j ? y2 : y1, k ? z2 : z1];
    this.quad(p(0, 1, 0), p(0, 1, 1), p(1, 1, 1), p(1, 1, 0), col);
    this.quad(p(0, 0, 0), p(1, 0, 0), p(1, 0, 1), p(0, 0, 1), col);
    this.quad(p(0, 0, 1), p(1, 0, 1), p(1, 1, 1), p(0, 1, 1), col);
    this.quad(p(1, 0, 0), p(0, 0, 0), p(0, 1, 0), p(1, 1, 0), col);
    this.quad(p(1, 0, 1), p(1, 0, 0), p(1, 1, 0), p(1, 1, 1), col);
    this.quad(p(0, 0, 0), p(0, 0, 1), p(0, 1, 1), p(0, 1, 0), col);
  };
  Mesh.prototype.cone = function (x, y, z, r, h, col) {
    const top = [x, y + h, z];
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2, b = (i + 1) / 6 * Math.PI * 2;
      this.tri([x + Math.cos(b) * r, y, z + Math.sin(b) * r], [x + Math.cos(a) * r, y, z + Math.sin(a) * r], top, col);
    }
  };

  function Renderer(canvas) {
    const gl = canvas.getContext('webgl', { antialias: true });
    if (!gl) throw new Error('WebGL उपलब्ध नहीं है');
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    const pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(pr); gl.useProgram(pr);
    const A = ['p', 'n', 'c'].map(n => gl.getAttribLocation(pr, n));
    const U = {}; ['vp', 'm', 't', 'eye', 'far'].forEach(n => U[n] = gl.getUniformLocation(pr, n));
    A.forEach(a => gl.enableVertexAttribArray(a));
    gl.enable(gl.DEPTH_TEST);
    this.upload = mesh => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh.v), gl.STATIC_DRAW); return { b, n: mesh.v.length / 9 }; };
    this.free = o => o && gl.deleteBuffer(o.b);
    const unit = new Mesh(); unit.box(-0.5, -0.5, -0.5, 0.5, 0.5, 0.5, [1, 1, 1]);
    const cube = this.upload(unit), I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    const draw = (o, m, t) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, o.b);
      A.forEach((a, i) => gl.vertexAttribPointer(a, 3, gl.FLOAT, false, 36, i * 12));
      gl.uniformMatrix4fv(U.m, false, m); gl.uniform3fv(U.t, t); gl.drawArrays(gl.TRIANGLES, 0, o.n);
    };
    /* टेक्सचर वाले मॉडल के लिए दूसरा शेडर */
    const mv = 'attribute vec3 p,n;attribute vec2 u;uniform mat4 vp,m;varying vec2 uv;varying float l;void main(){gl_Position=vp*m*vec4(p,1.0);uv=u;' +
      'l=0.7+0.35*max(dot(normalize(mat3(m[0].xyz,m[1].xyz,m[2].xyz)*n),normalize(vec3(0.4,1.0,0.5))),0.0);}';
    const mf = 'precision mediump float;uniform sampler2D s;uniform vec3 t;varying vec2 uv;varying float l;void main(){vec4 c=texture2D(s,uv);gl_FragColor=vec4(c.rgb*t*l,1.0);}';
    const mp = gl.createProgram();
    gl.attachShader(mp, sh(gl.VERTEX_SHADER, mv)); gl.attachShader(mp, sh(gl.FRAGMENT_SHADER, mf));
    ['p', 'n', 'u'].forEach((n, i) => gl.bindAttribLocation(mp, i, n));
    gl.linkProgram(mp);
    const MU = {}; ['vp', 'm', 's', 't'].forEach(n => MU[n] = gl.getUniformLocation(mp, n));
    let viewProj = null;
    const pot = n => Math.min(1024, Math.pow(2, Math.round(Math.log2(n))));
    this.loadModel = async parsed => {
      const parts = [];
      for (const p of parsed.prims) {
        const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));
        if (p.image) {
          const bmp = await createImageBitmap(p.image), cv = document.createElement('canvas');
          cv.width = pot(bmp.width); cv.height = pot(bmp.height); cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
          gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, cv); gl.generateMipmap(gl.TEXTURE_2D);
        } else gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, p.data, gl.STATIC_DRAW);
        parts.push({ b, n: p.data.length / 8, tex, color: p.image ? [1, 1, 1] : p.color });
      }
      return { parts, min: parsed.min, max: parsed.max };
    };
    /* मॉडल को (x,y,z) पर खड़ा करता है; size = ऊँचाई, या long हो तो सबसे लंबी भुजा (बंदूक के लिए) */
    this.model = (mdl, o) => {
      const d = [0, 1, 2].map(i => mdl.max[i] - mdl.min[i]), k = o.size / ((o.long ? Math.max(...d) : d[1]) || 1);
      const turn = o.long && d[0] > d[2] ? -Math.PI / 2 : 0; // बंदूक की नली आगे की ओर
      const rot = (axis, a) => { const c = Math.cos(a), s = Math.sin(a); return axis === 0 ? [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1] : axis === 1 ? [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1] : [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; };
      const move = (a, b, c) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, a, b, c, 1];
      let m = mul(move(o.x, o.y, o.z), rot(1, o.yaw || 0));
      m = mul(m, rot(0, o.pitch || 0)); m = mul(m, rot(2, o.roll || 0)); m = mul(m, rot(1, turn));
      m = mul(m, [k, 0, 0, 0, 0, k * (o.sy || 1), 0, 0, 0, 0, k, 0, 0, 0, 0, 1]);
      m = mul(m, move(-(mdl.min[0] + mdl.max[0]) / 2, -mdl.min[1], -(mdl.min[2] + mdl.max[2]) / 2));
      gl.useProgram(mp);
      for (let i = 0; i < 3; i++) gl.enableVertexAttribArray(i);
      gl.uniformMatrix4fv(MU.vp, false, viewProj); gl.uniformMatrix4fv(MU.m, false, m); gl.uniform3fv(MU.t, o.tint || [1, 1, 1]); gl.uniform1i(MU.s, 0);
      for (const p of mdl.parts) {
        gl.bindTexture(gl.TEXTURE_2D, p.tex); gl.bindBuffer(gl.ARRAY_BUFFER, p.b);
        gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 32, 0); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 32, 12); gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 32, 24);
        gl.uniform3fv(MU.t, (o.tint || [1, 1, 1]).map((v, i) => v * p.color[i])); gl.drawArrays(gl.TRIANGLES, 0, p.n);
      }
      gl.useProgram(pr); A.forEach(a => gl.enableVertexAttribArray(a));
    };
    this.begin = (eye, dir, fov, far, scale, bg) => {
      const w = Math.round(canvas.clientWidth * scale), h = Math.round(canvas.clientHeight * scale);
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      gl.viewport(0, 0, w, h); const k = bg || [0.55, 0.72, 0.9]; gl.clearColor(k[0], k[1], k[2], 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      viewProj = mul(persp(fov, w / h, 0.2, far * 1.6), look(eye, dir));
      gl.uniformMatrix4fv(U.vp, false, viewProj);
      gl.uniform3fv(U.eye, eye); gl.uniform1f(U.far, far);
    };
    this.mesh = o => draw(o, I, [1, 1, 1]);
    /* जोड़ (jx,jy,jz) से लटका अंग: pitch से आगे-पीछे झूलता है */
    this.limb = (x, y, z, yaw, jx, jy, jz, pitch, off, sx, sy, sz, col) => {
      const c = Math.cos(yaw), s = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
      const ly = jy + cp * off, lz = jz + sp * off;
      draw(cube, [c * sx, 0, -s * sx, 0, s * sp * sy, cp * sy, c * sp * sy, 0, s * cp * sz, -sp * sz, c * cp * sz, 0,
        x + c * jx + s * lz, y + ly, z - s * jx + c * lz, 1], col);
    };
    /* (x,y,z) पर yaw घुमाए गए ढांचे में स्थानीय (lx,ly,lz) पर sx,sy,sz का डिब्बा */
    this.box = (x, y, z, yaw, lx, ly, lz, sx, sy, sz, col) => {
      const c = Math.cos(yaw), s = Math.sin(yaw);
      draw(cube, [c * sx, 0, -s * sx, 0, 0, sy, 0, 0, s * sz, 0, c * sz, 0, x + c * lx + s * lz, y + ly, z - s * lx + c * lz, 1], col);
    };
  }
  window.GL = { Renderer, Mesh };
})();
