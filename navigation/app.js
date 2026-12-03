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

// Deep Space Background: 4K Sharp Night Earth + Cosmic Particles & Slow Rays
(function initSpaceCanvas() {
  const fxCanvas = document.getElementById('spaceCanvas');
  if (!fxCanvas) return;

  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const earthCanvas = document.createElement('canvas');
  earthCanvas.setAttribute('aria-hidden', 'true');
  earthCanvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:0;pointer-events:none;';
  fxCanvas.parentNode.insertBefore(earthCanvas, fxCanvas);

  // ================= 1. WebGL 4K Sharp Night Earth =================
  const gl = earthCanvas.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: false });
  let resizeEarth = () => {};

  if (gl) {
    const anisoExt =
      gl.getExtension('EXT_texture_filter_anisotropic') ||
      gl.getExtension('MOZ_EXT_texture_filter_anisotropic') ||
      gl.getExtension('WEBKIT_EXT_texture_filter_anisotropic');
    const maxAniso = anisoExt ? gl.getParameter(anisoExt.MAX_TEXTURE_MAX_ANISOTROPY_EXT) : 1;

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
      uniform sampler2D u_texDay;
      uniform sampler2D u_texNight;
      uniform sampler2D u_texBump;

      const float PI = 3.14159265359;

      vec3 sampleSharp(sampler2D tex, vec2 uv) {
        vec2 stepPx = vec2(1.0 / 4096.0, 1.0 / 2048.0);
        vec3 c = texture2D(tex, uv).rgb;
        vec3 n1 = texture2D(tex, uv + vec2(stepPx.x, 0.0)).rgb;
        vec3 n2 = texture2D(tex, uv - vec2(stepPx.x, 0.0)).rgb;
        vec3 n3 = texture2D(tex, uv + vec2(0.0, stepPx.y)).rgb;
        vec3 n4 = texture2D(tex, uv - vec2(0.0, stepPx.y)).rgb;
        vec3 blur = (n1 + n2 + n3 + n4) * 0.25;
        return max(vec3(0.0), c + (c - blur) * 0.65);
      }

      void main() {
        if (u_ready < 0.5) {
          gl_FragColor = vec4(0.0);
          return;
        }

        vec2 fragPx = vec2(v_uv.x * u_res.x, (1.0 - v_uv.y) * u_res.y);
        vec2 p = (fragPx - u_center) / u_radius;
        float dist = length(p);

        vec3 sunDir = normalize(vec3(-0.76, 0.46, -0.44));

        if (dist > 1.0) {
          float d = dist - 1.0;
          if (d > 0.40) {
            gl_FragColor = vec4(0.0);
            return;
          }
          vec3 edgeN = normalize(vec3(p.x, -p.y, 0.05));
          float sunRim = smoothstep(-0.45, 0.75, dot(edgeN, sunDir));
          float glow = exp(-d * 10.5) * (0.10 + 0.58 * sunRim);
          vec3 haloCol = mix(vec3(0.07, 0.18, 0.48), vec3(0.32, 0.70, 1.0), sunRim);
          gl_FragColor = vec4(haloCol, clamp(glow, 0.0, 0.85));
          return;
        }

        float z = sqrt(max(0.0, 1.0 - dist * dist));
        vec3 n = vec3(p.x, -p.y, z);
        float edgeAA = smoothstep(1.0, 1.0 - (1.4 / u_radius), dist);

        float tilt = 0.34;
        float ct = cos(tilt);
        float st = sin(tilt);
        vec3 q = vec3(n.x * ct - n.y * st, n.x * st + n.y * ct, n.z);

        float latV = acos(clamp(q.y, -1.0, 1.0)) / PI;
        float lon = atan(q.x, q.z);
        vec2 uv = vec2(lon / (2.0 * PI) + 0.82 - u_rot, latV);

        vec3 dayCol = sampleSharp(u_texDay, uv);
        vec3 nightCol = sampleSharp(u_texNight, uv);

        vec2 bStep = vec2(1.0 / 2048.0, 1.0 / 1024.0);
        float hL = texture2D(u_texBump, uv - vec2(bStep.x, 0.0)).r;
        float hR = texture2D(u_texBump, uv + vec2(bStep.x, 0.0)).r;
        float hD = texture2D(u_texBump, uv - vec2(0.0, bStep.y)).r;
        float hU = texture2D(u_texBump, uv + vec2(0.0, bStep.y)).r;
        vec3 bumpN = normalize(n + vec3((hL - hR) * 0.45, (hD - hU) * 0.45, 0.0));

        float ndl = dot(bumpN, sunDir);
        float smoothNdl = dot(n, sunDir);
        float dayFactor = smoothstep(-0.10, 0.46, smoothNdl);
        float twilight = smoothstep(-0.24, 0.08, smoothNdl) * (1.0 - smoothstep(0.08, 0.40, smoothNdl));

        float lum = dot(nightCol, vec3(0.299, 0.587, 0.114));
        float lightMask = smoothstep(0.14, 0.65, lum);
        vec3 deepNightTerrain = nightCol * vec3(0.82, 0.95, 1.22) * 1.12;
        vec3 crispCityGlow = pow(nightCol, vec3(0.92)) * vec3(1.32, 1.08, 0.78) * 1.55;
        vec3 finalNight = mix(deepNightTerrain, crispCityGlow, lightMask);
        finalNight *= (0.92 + 0.18 * clamp((hL - hR) * 3.0 + 0.5, 0.0, 1.0));

        float topoShade = clamp(0.75 + 0.45 * ndl, 0.25, 1.25);
        vec3 finalDay = pow(dayCol, vec3(0.92)) * 1.18 * topoShade
                      + vec3(0.90, 0.45, 0.22) * twilight * 0.22;

        vec3 surface = mix(finalNight, finalDay, dayFactor);

        float fresnel = pow(1.0 - z, 3.8);
        float rimSun = smoothstep(-0.45, 0.65, smoothNdl);
        vec3 rimCol = mix(vec3(0.10, 0.26, 0.65), vec3(0.35, 0.75, 1.0), rimSun);
        surface += rimCol * fresnel * (0.26 + 0.78 * rimSun);

        gl_FragColor = vec4(surface, edgeAA);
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

      let loadedCount = 0;
      function loadTextureWithFallback(unit, urls, uniformName) {
        const tex = gl.createTexture();
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
        gl.uniform1i(gl.getUniformLocation(prog, uniformName), unit);

        let index = 0;
        function tryNext() {
          if (index >= urls.length) return;
          const url = urls[index++];
          const img = new Image();
          if (/^https?:/i.test(url)) img.crossOrigin = 'anonymous';
          img.onload = () => {
            gl.activeTexture(gl.TEXTURE0 + unit);
            gl.bindTexture(gl.TEXTURE_2D, tex);
            gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
            gl.generateMipmap(gl.TEXTURE_2D);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
            if (anisoExt && maxAniso > 1) {
              gl.texParameterf(gl.TEXTURE_2D, anisoExt.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(16, maxAniso));
            }
            loadedCount += 1;
          };
          img.onerror = tryNext;
          img.src = url;
        }
        tryNext();
      }

      loadTextureWithFallback(
        0,
        [
          '/app-ads-manager/2026-12-03-earth/textures/earth-blue-marble.jpg',
          '/textures/earth-blue-marble.jpg',
          'https://unpkg.com/three-globe@2.31.1/example/img/earth-blue-marble.jpg'
        ],
        'u_texDay'
      );
      loadTextureWithFallback(
        1,
        [
          '/app-ads-manager/2026-12-03-earth/textures/earth-night.jpg',
          '/textures/earth-night.jpg',
          'https://unpkg.com/three-globe@2.31.1/example/img/earth-night.jpg'
        ],
        'u_texNight'
      );
      loadTextureWithFallback(
        2,
        [
          '/app-ads-manager/2026-12-03-earth/textures/earth-topology.png',
          '/textures/earth-topology.png',
          'https://unpkg.com/three-globe@2.31.1/example/img/earth-topology.png'
        ],
        'u_texBump'
      );

      let ew = 0;
      let eh = 0;
      resizeEarth = () => {
        ew = window.innerWidth;
        eh = window.innerHeight;
        const edpr = Math.min(window.devicePixelRatio || 1, 3);
        earthCanvas.width = Math.floor(ew * edpr);
        earthCanvas.height = Math.floor(eh * edpr);
        gl.viewport(0, 0, earthCanvas.width, earthCanvas.height);
      };
      resizeEarth();

      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

      let rot = 0;

      (function renderEarth() {
        if (!reduceMotion) {
          rot = (rot + 0.00005) % 1.0;
        }

        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);

        const radius = Math.max(240, Math.min(540, Math.min(ew, eh) * 0.56));
        gl.uniform2f(uRes, ew, eh);
        gl.uniform2f(uCenter, ew * 0.78, eh * 0.55);
        gl.uniform1f(uRadius, radius);
        gl.uniform1f(uRot, rot);
        gl.uniform1f(uReady, loadedCount >= 3 ? 1.0 : 0.0);

        gl.drawArrays(gl.TRIANGLES, 0, 6);
        requestAnimationFrame(renderEarth);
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
    resizeEarth();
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
  for (let i = 0; i < PARTICLE_COUNT; i += 1) {
    particles.push(createParticle());
  }

  window.addEventListener('resize', resizeAll);
  window.addEventListener('mousemove', (e) => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
  });
  window.addEventListener('mouseleave', () => {
    mouse.x = -9999;
    mouse.y = -9999;
  });

  if (reduceMotion) return;

  let frame = 0;
  let nextRayFrame = 45;

  function tickFx() {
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
  }

  requestAnimationFrame(tickFx);
})();
