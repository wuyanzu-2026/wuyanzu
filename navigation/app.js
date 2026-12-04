// Each project button controls only its own date-version panel.
const projectButtons = document.querySelectorAll('.project-toggle');

projectButtons.forEach((button) => {
  button.addEventListener('click', () => {
    const panelId = button.getAttribute('aria-controls');
    const panel = document.getElementById(panelId);
    const isExpanded = button.getAttribute('aria-expanded') === 'true';

    if (!panel) return;

    button.setAttribute('aria-expanded', String(!isExpanded));
    panel.hidden = isExpanded;
  });
});
// Deep Space Mars Background: 8K Reference-Graded Mars (Creamy Apricot + Terracotta + Dusty Mauve, 30% SE Shadow) + Cosmic Particles & Slow Rays
// Requires <canvas id="spaceCanvas" aria-hidden="true"></canvas> inside <body>.
(function initSpaceCanvas() {
  const fxCanvas = document.getElementById('spaceCanvas');
  if (!fxCanvas) return;

  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const marsCanvas = document.createElement('canvas');
  marsCanvas.setAttribute('aria-hidden', 'true');
  marsCanvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:0;pointer-events:none;';
  fxCanvas.parentNode.insertBefore(marsCanvas, fxCanvas);

  // ================= 1. WebGL 8K Cinema-Graded Mars =================
  const gl = marsCanvas.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: false });
  let resizeMars = () => {};

  if (gl) {
    const anisoExt =
      gl.getExtension('EXT_texture_filter_anisotropic') ||
      gl.getExtension('MOZ_EXT_texture_filter_anisotropic') ||
      gl.getExtension('WEBKIT_EXT_texture_filter_anisotropic');
    const maxAniso = anisoExt ? gl.getParameter(anisoExt.MAX_TEXTURE_MAX_ANISOTROPY_EXT) : 1;
    const maxTexSize = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 4096;

    const vsSource = `
      attribute vec2 a_pos;
      varying vec2 v_uv;
      void main() {
        v_uv = a_pos * 0.5 + 0.5;
        gl_Position = vec4(a_pos, 0.0, 1.0);
      }
    `;

    const fsSource = `
      precision highp float;
      varying vec2 v_uv;
      uniform vec2 u_res;
      uniform vec2 u_center;
      uniform float u_radius;
      uniform float u_rot;
      uniform float u_ready;
      uniform sampler2D u_texMars;

      const float PI = 3.14159265359;

      float getLuma(vec3 col) {
        return dot(col, vec3(0.299, 0.587, 0.114));
      }

      vec3 sampleCrispMars(sampler2D tex, vec2 uv, out vec2 grad) {
        vec2 fine = vec2(1.0 / 6144.0, 1.0 / 3072.0);
        vec2 mid  = vec2(1.0 / 1600.0, 1.0 / 800.0);

        vec3 c  = texture2D(tex, uv).rgb;
        vec3 fR = texture2D(tex, uv + vec2(fine.x, 0.0)).rgb;
        vec3 fL = texture2D(tex, uv - vec2(fine.x, 0.0)).rgb;
        vec3 fU = texture2D(tex, uv + vec2(0.0, fine.y)).rgb;
        vec3 fD = texture2D(tex, uv - vec2(0.0, fine.y)).rgb;

        vec3 mR = texture2D(tex, uv + vec2(mid.x, 0.0)).rgb;
        vec3 mL = texture2D(tex, uv - vec2(mid.x, 0.0)).rgb;
        vec3 mU = texture2D(tex, uv + vec2(0.0, mid.y)).rgb;
        vec3 mD = texture2D(tex, uv - vec2(0.0, mid.y)).rgb;

        vec3 fineBlur = (fR + fL + fU + fD) * 0.25;
        vec3 midBlur  = (mR + mL + mU + mD) * 0.25;

        grad = vec2(
          (getLuma(fL) - getLuma(fR)) * 1.25 + (getLuma(mL) - getLuma(mR)) * 0.85,
          (getLuma(fD) - getLuma(fU)) * 1.25 + (getLuma(mD) - getLuma(mU)) * 0.85
        );

        vec3 sharp = c + (c - fineBlur) * 0.68 + (c - midBlur) * 0.32;
        return clamp(sharp, 0.0, 1.2);
      }

      vec3 gradeReferenceMars(vec3 rawCol) {
        float luma = getLuma(rawCol);
        float t = smoothstep(0.14, 0.84, luma);

        vec3 dustyMauveDark = vec3(0.34, 0.24, 0.29);
        vec3 warmTerracotta = vec3(0.76, 0.43, 0.28);
        vec3 creamyApricot  = vec3(0.93, 0.74, 0.54);

        vec3 paletteCol;
        if (t < 0.46) {
          paletteCol = mix(dustyMauveDark, warmTerracotta, smoothstep(0.0, 0.46, t));
        } else {
          paletteCol = mix(warmTerracotta, creamyApricot, smoothstep(0.46, 1.0, t));
        }

        vec3 softRaw = mix(vec3(luma), rawCol, 1.05) * vec3(1.06, 0.92, 0.82);
        return mix(paletteCol, softRaw, 0.28);
      }

      void main() {
        if (u_ready < 0.5) {
          gl_FragColor = vec4(0.0);
          return;
        }

        vec2 fragPx = vec2(v_uv.x * u_res.x, (1.0 - v_uv.y) * u_res.y);
        vec2 p = (fragPx - u_center) / u_radius;
        float dist = length(p);

        vec3 sunDir = normalize(vec3(-0.62, 0.54, 0.57));

        if (dist > 1.0) {
          float d = dist - 1.0;
          if (d > 0.18) {
            gl_FragColor = vec4(0.0);
            return;
          }
          vec3 edgeN = normalize(vec3(p.x, -p.y, 0.05));
          float sunRim = smoothstep(0.0, 0.85, dot(edgeN, sunDir));
          float glow = exp(-d * 24.0) * 0.18 * sunRim;
          vec3 haloCol = vec3(0.92, 0.68, 0.48);
          gl_FragColor = vec4(haloCol, clamp(glow, 0.0, 0.35));
          return;
        }

        float z = sqrt(max(0.0, 1.0 - dist * dist));
        vec3 n = vec3(p.x, -p.y, z);
        float edgeAA = smoothstep(1.0, 1.0 - (1.5 / u_radius), dist);

        float tilt = 0.22;
        float ct = cos(tilt);
        float st = sin(tilt);
        vec3 q = vec3(n.x * ct - n.y * st, n.x * st + n.y * ct, n.z);

        float latV = acos(clamp(q.y, -1.0, 1.0)) / PI;
        float lon = atan(q.x, q.z);
        vec2 uv = vec2(lon / (2.0 * PI) + 0.53 - u_rot, latV);

        vec2 detailGrad;
        vec3 sharpRaw = sampleCrispMars(u_texMars, uv, detailGrad);
        vec3 albedo = gradeReferenceMars(sharpRaw);

        vec3 bumpN = normalize(n + vec3(detailGrad.x * 1.45, detailGrad.y * 1.45, 0.0));
        float smoothNdl = dot(n, sunDir);
        float bumpNdl = dot(bumpN, sunDir);

        float seDiag = dot(p, normalize(vec2(0.74, 0.67)));
        float seMask = 1.0 - smoothstep(0.14, 0.50, seDiag);
        float diffuse = smoothstep(-0.08, 0.72, smoothNdl) * seMask;

        float grazingBoost = smoothstep(-0.05, 0.25, smoothNdl) * (1.0 - smoothstep(0.45, 0.90, smoothNdl));
        float relief = clamp(1.0 + (bumpNdl - smoothNdl) * (1.1 + 0.9 * grazingBoost), 0.58, 1.36);

        vec3 sunWarmth = mix(vec3(0.82, 0.36, 0.20), vec3(1.04, 0.96, 0.88), smoothstep(0.05, 0.68, smoothNdl));
        vec3 lit = albedo * sunWarmth * diffuse * relief * 1.12;

        float fresnel = pow(1.0 - z, 3.2);
        float rimLight = smoothstep(0.05, 0.85, smoothNdl) * seMask;
        lit += vec3(0.96, 0.78, 0.58) * fresnel * rimLight * 0.26;

        vec3 finalCol = 1.0 - exp(-lit * 1.18);
        gl_FragColor = vec4(finalCol, edgeAA);
      }
    `;

    function compileShader(type, src) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
    }

    const vs = compileShader(gl.VERTEX_SHADER, vsSource);
    const fs = compileShader(gl.FRAGMENT_SHADER, fsSource);
    if (vs && fs) {
      const prog = gl.createProgram();
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      gl.useProgram(prog);

      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
      const posLoc = gl.getAttribLocation(prog, 'a_pos');
      gl.enableVertexAttribArray(posLoc);
      gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

      const uRes = gl.getUniformLocation(prog, 'u_res');
      const uCenter = gl.getUniformLocation(prog, 'u_center');
      const uRadius = gl.getUniformLocation(prog, 'u_radius');
      const uRot = gl.getUniformLocation(prog, 'u_rot');
      const uReady = gl.getUniformLocation(prog, 'u_ready');

      let isReady = false;
      const tex = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
      gl.uniform1i(gl.getUniformLocation(prog, 'u_texMars'), 0);

      const dynamicLink = document.querySelector('[data-project*="app-ads"] .version-item a');
      const dynamicMarsUrl = dynamicLink ? dynamicLink.getAttribute('href').replace(/\/?$/, '/textures/mars-8k.jpg') : null;
      const fallbackUrls = [
        '/app-ads/2026-12-03/textures/mars-8k.jpg',
        ...(dynamicMarsUrl ? [dynamicMarsUrl] : []),
        '/app-ads-manager/2026-12-03/textures/mars-8k.jpg',
        '/textures/mars-8k.jpg',
        './textures/mars-8k.jpg',
        'https://raw.githubusercontent.com/wuyanzu-2026/wuyanzu/main/app-ads/2026-12-03/textures/mars-8k.jpg'
      ];

      let urlIdx = 0;
      function tryLoadMars() {
        if (urlIdx >= fallbackUrls.length) return;
        const url = fallbackUrls[urlIdx++];
        const img = new Image();
        if (/^https?:/i.test(url)) img.crossOrigin = 'anonymous';
        img.onload = () => {
          let source = img;
          const isPot = (v) => (v & (v - 1)) === 0;
          if (img.width > maxTexSize || !isPot(img.width) || !isPot(img.height)) {
            const targetW = Math.min(maxTexSize, 4096);
            const down = document.createElement('canvas');
            down.width = targetW;
            down.height = Math.floor(targetW / 2);
            down.getContext('2d').drawImage(img, 0, 0, down.width, down.height);
            source = down;
          }
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, tex);
          gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          gl.generateMipmap(gl.TEXTURE_2D);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
          if (anisoExt && maxAniso > 1) {
            gl.texParameterf(gl.TEXTURE_2D, anisoExt.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(16, maxAniso));
          }
          isReady = true;
        };
        img.onerror = tryLoadMars;
        img.src = url;
      }
      tryLoadMars();

      let mw = 0;
      let mh = 0;
      resizeMars = () => {
        mw = window.innerWidth;
        mh = window.innerHeight;
        const mdpr = Math.min(window.devicePixelRatio || 1, 3);
        marsCanvas.width = Math.floor(mw * mdpr);
        marsCanvas.height = Math.floor(mh * mdpr);
        gl.viewport(0, 0, marsCanvas.width, marsCanvas.height);
      };
      resizeMars();

      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

      let rot = 0;
      (function renderMars() {
        if (!reduceMotion) rot = (rot + 0.00005) % 1.0;

        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);

        const radius = Math.max(240, Math.min(540, Math.min(mw, mh) * 0.56));
        gl.uniform2f(uRes, mw, mh);
        gl.uniform2f(uCenter, mw * 0.78, mh * 0.55);
        gl.uniform1f(uRadius, radius);
        gl.uniform1f(uRot, rot);
        gl.uniform1f(uReady, isReady ? 1.0 : 0.0);

        gl.drawArrays(gl.TRIANGLES, 0, 6);
        requestAnimationFrame(renderMars);
      })();
    }
  }

  // ================= 2. 2D Cosmic Particles & Slow Rays =================
  const ctx = fxCanvas.getContext('2d');
  let width = 0;
  let height = 0;
  let dpr = 1;
  const mouse = { x: -9999, y: -9999 };
  const particles = [];
  const rays = [];
  const PARTICLE_COUNT = 55;
  const LINK_DIST = 115;

  function resizeAll() {
    width = window.innerWidth;
    height = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    fxCanvas.width = Math.floor(width * dpr);
    fxCanvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    resizeMars();
  }

  function createParticle() {
    return {
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.3,
      vy: (Math.random() - 0.5) * 0.3,
      r: Math.random() * 0.8 + 0.5,
      alpha: Math.random() * 0.35 + 0.28,
      phase: Math.random() * Math.PI * 2,
      tint: Math.random() > 0.35 ? '165, 180, 252' : '192, 132, 252'
    };
  }

  function spawnRay() {
    const fromLeft = Math.random() > 0.3;
    const startX = fromLeft ? Math.random() * width * 0.75 : width * (0.35 + Math.random() * 0.65);
    const startY = -30;
    const angle = fromLeft ? Math.PI * (0.2 + Math.random() * 0.16) : Math.PI * (0.64 + Math.random() * 0.16);
    const speed = 4.5 + Math.random() * 3;
    rays.push({
      x: startX,
      y: startY,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      len: 150 + Math.random() * 130,
      life: 0,
      maxLife: 130 + Math.random() * 80,
      tint: Math.random() > 0.45 ? '165, 180, 252' : '192, 132, 252'
    });
  }

  resizeAll();
  for (let i = 0; i < PARTICLE_COUNT; i += 1) particles.push(createParticle());

  window.addEventListener('resize', resizeAll);
  window.addEventListener('mousemove', (e) => { mouse.x = e.clientX; mouse.y = e.clientY; });
  window.addEventListener('mouseleave', () => { mouse.x = -9999; mouse.y = -9999; });

  if (reduceMotion) return;

  let frame = 0;
  let nextRayFrame = 45;

  (function tickFx() {
    frame += 1;
    ctx.clearRect(0, 0, width, height);

    for (let i = 0; i < particles.length; i += 1) {
      const p = particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.phase += 0.03;

      if (p.x < -10) p.x = width + 10;
      if (p.x > width + 10) p.x = -10;
      if (p.y < -10) p.y = height + 10;
      if (p.y > height + 10) p.y = -10;

      const twinkle = p.alpha * (0.7 + 0.3 * Math.sin(p.phase));
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${p.tint}, ${twinkle.toFixed(3)})`;
      ctx.fill();

      for (let j = i + 1; j < particles.length; j += 1) {
        const q = particles[j];
        const dist = Math.hypot(p.x - q.x, p.y - q.y);
        if (dist < LINK_DIST) {
          const lineAlpha = (1 - dist / LINK_DIST) * 0.14;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(q.x, q.y);
          ctx.strokeStyle = `rgba(165, 180, 252, ${lineAlpha.toFixed(3)})`;
          ctx.lineWidth = 0.6;
          ctx.stroke();
        }
      }

      const mdist = Math.hypot(p.x - mouse.x, p.y - mouse.y);
      if (mdist < 145) {
        const mAlpha = (1 - mdist / 145) * 0.25;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(mouse.x, mouse.y);
        ctx.strokeStyle = `rgba(199, 210, 254, ${mAlpha.toFixed(3)})`;
        ctx.lineWidth = 0.75;
        ctx.stroke();
      }
    }

    if (frame >= nextRayFrame && rays.length < 2) {
      spawnRay();
      nextRayFrame = frame + 150 + Math.floor(Math.random() * 120);
    }

    for (let i = rays.length - 1; i >= 0; i -= 1) {
      const r = rays[i];
      r.x += r.vx;
      r.y += r.vy;
      r.life += 1;

      const progress = r.life / r.maxLife;
      const fade = progress < 0.2 ? progress / 0.2 : Math.max(0, 1 - (progress - 0.2) / 0.8);
      const mag = Math.hypot(r.vx, r.vy);
      const tailX = r.x - (r.vx / mag) * r.len;
      const tailY = r.y - (r.vy / mag) * r.len;

      const grad = ctx.createLinearGradient(tailX, tailY, r.x, r.y);
      grad.addColorStop(0, `rgba(${r.tint}, 0)`);
      grad.addColorStop(0.65, `rgba(${r.tint}, ${(0.45 * fade).toFixed(3)})`);
      grad.addColorStop(1, `rgba(248, 250, 252, ${(0.95 * fade).toFixed(3)})`);

      ctx.beginPath();
      ctx.moveTo(tailX, tailY);
      ctx.lineTo(r.x, r.y);
      ctx.strokeStyle = grad;
      ctx.lineWidth = 2.4;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(r.x, r.y, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${r.tint}, ${(0.35 * fade).toFixed(3)})`;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(r.x, r.y, 2.2, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(248, 250, 252, ${(0.95 * fade).toFixed(3)})`;
      ctx.fill();

      if (r.life >= r.maxLife || r.x < -250 || r.x > width + 250 || r.y > height + 250) {
        rays.splice(i, 1);
      }
    }

    requestAnimationFrame(tickFx);
  })();
})();

