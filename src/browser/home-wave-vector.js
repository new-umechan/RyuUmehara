import { figmaStroke, originalWaveDepth } from './home-wave-palette.js';

export const waveHover = Object.freeze({ parallax: 2, thicken: 5, fold: 6, swirl: 7 });

const vertexSource = `
attribute vec4 before, point, after;
attribute vec2 sideLayer, curveMeta;
attribute vec4 currentStyle, figmaStyle, deltaPair;
attribute vec2 deltaAfter;
uniform vec2 viewport, origin, scale;
uniform float strength, density, palette;
uniform vec4 camera;
uniform vec4 turn;
uniform vec4 eye;
uniform vec3 rightAxis, downAxis, forwardAxis;
uniform vec4 pointerHover, pointerDrag, pointerBox;
uniform mediump float pixelRatio;
varying float across, halfWidth, weight;
varying vec3 tint;
vec4 position(vec4 p, vec2 delta) {
  vec2 warped = p.xy - delta * strength;
  float z = 0.;
  float visible = 1.;
  if (camera.x > 3.5) {
    // This branch projects an actual XYZ mesh; the camera moves, not the mesh.
    bool fitted = camera.x > 4.5;
    float depth = fitted ? p.w * (600. / 550.) : p.z;
    vec3 world = vec3((warped - vec2(550., 246.)) / 550., depth * camera.y);
    vec3 ray = world - eye.xyz;
    float distance = dot(ray, forwardAxis);
    vec2 axes = vec2(dot(ray, rightAxis), dot(ray, downAxis));
    visible = smoothstep(.32, .57, distance);
    vec2 projected = vec2(550., 246.) + 550. * axes * eye.w / max(.32, distance);
    warped = fitted ? mix(warped, projected, camera.z) : projected;
    z = (-.33 * distance + .52) * (fitted ? camera.z : 1.);
  } else if (camera.x > .5) {
    vec2 q = (warped - vec2(550., 246.)) / 550.;
    if (camera.x < 1.5) {
      // Rim approaches the viewer as the center recedes into a bend.
      vec2 r = q * vec2(1., 1.55);
      z = (.44 * dot(r, r) - .24 + .22 * camera.z) * camera.y;
      q += vec2(camera.w * z, -.20 * z);
    } else if (camera.x < 2.5) {
      // Put a curved sheet in 3D, then orbit it about two axes.
      z = .27 * (q.x * q.x - 1.7 * q.y * q.y) * camera.y;
      vec2 yaw = mat2(turn.x, -turn.y, turn.y, turn.x) * vec2(q.x, z);
      vec2 pitch = mat2(turn.z, -turn.w, turn.w, turn.z) * vec2(q.y, yaw.y);
      q = vec2(yaw.x, pitch.x);
      z = pitch.y;
    } else {
      // Cross-sections rotate by different amounts along the horizontal axis.
      float roll = q.x * camera.z + camera.w;
      z = .20 * (1. - 2. * q.x * q.x) * camera.y;
      vec2 twist = mat2(cos(roll), -sin(roll), sin(roll), cos(roll)) * vec2(q.y, z);
      q.y = twist.x + .14 * q.x * q.x * camera.y;
      z = twist.y;
    }
    warped = vec2(550., 246.) + 550. * q / max(.52, 1. - z * .70);
  }
    if (pointerDrag.z > .001 && pointerBox.w >= ${waveHover.thicken}.) {
        // Work in projected screen space so the deformation stays under the cursor.
        float halfWidth = max(1., pointerBox.z);
        vec2 fromPointer = (origin + warped * scale - pointerHover.xy) / halfWidth;
        vec2 trail = (pointerHover.xy - pointerHover.zw) / halfWidth;
        trail *= min(1., .20 / max(.001, length(trail)));
        if (pointerBox.w < ${waveHover.fold}.) {
            // Open the fitted depth of the curves locally and reveal it with a small turn.
            float press = pointerDrag.w;
            float radius = mix(.24, .34, press);
            float cap = max(0., 1. - dot(fromPointer, fromPointer) / (radius * radius));
            float amount = cap * cap * pointerDrag.z;
            float depth = p.w * mix(.28, .78, press);
            float yaw = .23 + .8 * trail.x;
            float pitch = .26 - .7 * trail.y;
            float cy = cos(yaw), sy = sin(yaw), cp = cos(pitch), sp = sin(pitch);
            vec2 rotatedX = mat2(cy, -sy, sy, cy) * vec2(fromPointer.x, depth);
            vec2 rotatedY = mat2(cp, sp, -sp, cp) * vec2(fromPointer.y, rotatedX.y);
            vec2 projected = vec2(rotatedX.x, rotatedY.x) / (1. - .44 * rotatedY.y);
            warped += (projected - fromPointer) * amount * halfWidth / scale;
            z += rotatedY.y * amount;
            return vec4(origin + warped * scale, z, visible);
        }

        float radius = length(fromPointer);
        float core = 1. - smoothstep(0., .44, radius);
        float rim = smoothstep(.08, .20, radius) * (1. - smoothstep(.20, .47, radius));
        vec2 displacement;
        float lift;

        if (pointerBox.w < ${waveHover.swirl}.) {
            // A diagonal ridge puts one lip in front of the other.
            vec2 normal = vec2(-.57, .82);
            float acrossFold = dot(fromPointer, normal);
            float crease = 1. - smoothstep(.016, .16, abs(acrossFold));
            float side = smoothstep(-.09, .09, acrossFold) * 2. - 1.;
            lift = .52 * side * crease * core;
            displacement = normal * (.32 * crease * core) + trail * (.36 * core);
        } else {
            float angle = 1.20 * core * pointerDrag.z;
            float c = cos(angle), s = sin(angle);
            vec2 rotated = vec2(c * fromPointer.x - s * fromPointer.y, s * fromPointer.x + c * fromPointer.y);
            displacement = fromPointer * (.28 * core) + trail * (.53 * core);
            lift = -.34 * core + .14 * rim;
            warped += (rotated - fromPointer) * halfWidth / scale;
        }
        // Project the deformation about the contact point.
        lift *= pointerDrag.z;
        vec2 perspective = fromPointer * (lift / (1.65 - lift));
        warped += (displacement * pointerDrag.z + perspective) * halfWidth / scale;
        z += lift;
    } else if (pointerDrag.z > .001 && pointerBox.w > .5) {
        float mode = pointerBox.w;
        float halfW = max(1., pointerBox.z);
        vec2 m = (pointerHover.xy - pointerBox.xy) / halfW;
        vec2 mSlow = (pointerHover.zw - pointerBox.xy) / halfW;
        float hoverMix = pointerDrag.z;
        float s = curveMeta.x;
        float phase = curveMeta.y;
        float ringIndex = floor(s * 66. + .5);
        float side = mod(ringIndex, 2.) * 2. - 1.;
        float band = mod(ringIndex, 5.) / 4. * 2. - 1.;
        vec2 q = (warped - vec2(550., 246.)) / 550.;
        vec2 q2 = q;
        float qz = 0.;
        float yaw = 0.;
        float pitch = 0.;

        if (mode < 1.5) {
            // 1: 3D Orbit — thick interlaced shell viewed from a moving camera
            qz = (.36 * side * pow(sin(3.14159 * s), .75) + .26 * (s - .5) + .18 * sin(phase * 2. + s * 2.4) + .12 * cos(phase - s * 2.)) * hoverMix;
            yaw = hoverMix * clamp(mSlow.x, -1., 1.) * .46;
            pitch = hoverMix * clamp(-mSlow.y, -1., 1.) * .38;
        } else if (mode < 2.5) {
            // 2: Multi-layer parallax ribbons — distinct depth strata sliding past each other
            float layerZ = (.48 * band + .28 * (s - .5) + .14 * sin(phase + band * 1.5)) * hoverMix;
            float layerW = clamp((layerZ + .75) / 1.5, 0., 1.);
            vec2 f = mix(mSlow, m, layerW);
            q2 += f * (layerZ * .28) + pointerDrag.xy * (.08 + .16 * layerW);
            qz = layerZ;
            yaw = hoverMix * clamp(f.x, -1., 1.) * .32;
            pitch = hoverMix * clamp(-f.y, -1., 1.) * .26;
        } else if (mode < 3.5) {
            // 3: Kinetic rings — each closed contour rotates independently in 3D near pointer
            float ringCenter = (s - .5) * 1.15;
            float ringDist = abs(ringCenter - m.x * .85);
            float influence = exp(-(ringDist * ringDist) / (2. * .11)) * hoverMix;
            float ringYaw = influence * (sign(ringCenter - m.x * .85 + .001) * .52 + pointerDrag.x * 1.2);
            float ringPitch = influence * (clamp(-m.y, -.6, .6) * .75 - pointerDrag.y * 1.1);
            float rBaseZ = .32 * side * sin(3.14159 * s) * hoverMix;
            float cyr = cos(ringYaw), syr = sin(ringYaw);
            float cpr = cos(ringPitch), spr = sin(ringPitch);
            float rx = q2.x * cyr + rBaseZ * syr;
            float rz1 = -q2.x * syr + rBaseZ * cyr;
            float ry = q2.y * cpr - rz1 * spr;
            float rz2 = q2.y * spr + rz1 * cpr;
            q2 = vec2(rx, ry);
            qz = rz2;
            yaw = hoverMix * clamp(mSlow.x, -1., 1.) * .18;
            pitch = hoverMix * clamp(-mSlow.y, -1., 1.) * .14;
        } else {
            // 4: Hollow shell — front shell opens gently away from cursor, revealing inner layers
            float shellZ = (.44 * side * pow(sin(3.14159 * s), .75) + .18 * sin(phase * 2. + s * 2.4)) * hoverMix;
            vec2 d = q - m * vec2(1., .45);
            float localW = exp(-dot(d, d) / (2. * .22)) * hoverMix;
            float openDir = max(0., side);
            q2 += d * (.14 * localW * openDir) - d * (.05 * localW * (1. - openDir));
            qz = shellZ + (.22 * openDir - .18 * (1. - openDir)) * localW;
            yaw = hoverMix * clamp(mSlow.x, -1., 1.) * .30;
            pitch = hoverMix * clamp(-mSlow.y, -1., 1.) * .24;
        }

        float cy = cos(yaw), sy = sin(yaw), cp = cos(pitch), sp = sin(pitch);
        float x1 = q2.x * cy + qz * sy;
        float z1 = -q2.x * sy + qz * cy;
        float y2 = q2.y * cp - z1 * sp;
        float z2 = q2.y * sp + z1 * cp;
        float persp = 2.45 / max(.85, 2.45 - z2);
        warped = vec2(550., 246.) + 550. * vec2(x1, y2) * persp;
        z += z2 * .95;
    }
    return vec4(origin + warped * scale, z, visible);
}
void main() {
  vec4 center = position(point, deltaPair.zw);
  vec4 previous = position(before, deltaPair.xy);
  vec4 following = position(after, deltaAfter);
  vec2 p = center.xy;
  vec2 a = normalize(p - previous.xy);
  vec2 b = normalize(following.xy - p);
  vec2 normal = vec2(-a.y, a.x);
  vec2 bisector = vec2(-b.y, b.x) + normal;
  vec2 miter = length(bisector) > .001 ? normalize(bisector) : normal;
  vec4 style = mix(currentStyle, figmaStyle, palette);
  halfWidth = style.a * .5;
  across = sideLayer.x * (halfWidth + 1. / pixelRatio);
  p += miter * across / max(.66, dot(miter, normal));
  vec2 ndc = p / viewport * 2. - 1.;
  gl_Position = vec4(ndc.x, -ndc.y, 0., 1.);
  tint = style.rgb;
  weight = mix(1., density, sideLayer.y) * (1. - min(camera.x > 3.5 ? .44 : .28, max(0., -center.z) * .62)) * min(center.w, min(previous.w, following.w));
}`;
const fragmentSource = `
precision mediump float;
uniform mediump float pixelRatio;
varying float across, halfWidth, weight;
varying vec3 tint;
void main() {
  float fringe = .65 / pixelRatio;
  float coverage = (1. - smoothstep(max(0., halfWidth - fringe), halfWidth + fringe, abs(across))) * weight;
  gl_FragColor = vec4(tint * coverage, coverage);
}`;

const color = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
function figmaStyle(index) {
  const [fill, width] = figmaStroke(index);
  return [...color(fill), width];
}

function mesh(art, sampleField) {
  const vertices = [], indices = [];
  let start = 0;
  const planarStudies = !!art.closest('.scroll-depth');
  for (const [layer, selector] of ['.density-0', '.density-extra'].entries()) {
    let curve = 0;
    for (const path of art.querySelectorAll(`${selector} path`)) {
      const original = [...color(path.getAttribute('stroke')), Number(path.getAttribute('stroke-width'))];
      const lanes = path.getAttribute('data-wave-lanes')?.split(' ').map(Number);
      for (const [index, subpath] of path.getAttribute('d').split('Z').filter(Boolean).entries()) {
        const positions = [...subpath.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)];
        const lane = lanes?.[index];
        const points = positions.map(([, x, y], i) => {
          const s = (lane ?? 0) / 198;
          const phase = i / positions.length * 2 * Math.PI;
          const side = Math.floor((lane ?? 0) / 3) % 2 ? 1 : -1;
          // Neighboring rings are on opposite sides of an open shell. Each also twists in Z.
          const z = !planarStudies || lane === undefined ? 0 : side * .42 * Math.sin(Math.PI * s) ** .75
            + .14 * Math.sin(phase * 2 + s * 2.4) + .10 * Math.cos(phase - s * 2);
          return [Number(x), Number(y), z, lane === undefined ? 0 : originalWaveDepth(s, phase)];
        });
        if (points.length < 3) continue;
        const alternate = figmaStyle(curve++);
        const deltas = points.map(sampleField);
        points.forEach((point, i) => {
          const j = (i + 1) % points.length;
          const prev = points.at(i - 1), next = points[j];
          const s = (lane ?? 0) / 198;
          const phase = i / points.length * 2 * Math.PI;
          for (const side of [-1, 1]) vertices.push(...prev, ...point, ...next, side, layer, ...original, ...alternate, ...deltas.at(i - 1), ...deltas[i], ...deltas[j], s, phase);
          const a = start + i * 2, b = start + ((i + 1) % points.length) * 2;
          indices.push(a, a + 1, b, b, a + 1, b + 1);
        });
        start += points.length * 2;
      }
    }
  }
  if (!start || start > 65535) throw new Error('Unsupported curve mesh');
  return [new Float32Array(vertices), new Uint16Array(indices)];
}

function volumeCamera(mode, progress, time, intensity) {
  if (!['volume-orbit', 'volume-pass'].includes(mode) && !mode.startsWith('fitted-')) return null;
  const p = Math.min(1, Math.max(0, progress));
  const arc = Math.sin(p * Math.PI);
  const drift = Math.sin(time * Math.PI * 2 / 18000);
  const fitted = mode.startsWith('fitted-');
  const orbit = mode.endsWith('-orbit');
  if (fitted) {
    const lift = Math.min(1, p / .19);
    const ease = lift * lift * (3 - 2 * lift);
    const bend = mode === 'fitted-straight' ? 0 : mode === 'fitted-soft-pass' ? .28 : 1;
    const yaw = orbit ? (.98 * p + .13 * drift * arc) : .13 * arc * bend;
    const pitch = orbit ? .24 * arc + .10 * p : -.13 * arc * bend;
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    const radial = [sy * cp, sp, cy * cp];
    const eye = orbit ? radial.map(n => n * 2.65) : [-.26 * arc * bend, -.12 * arc * bend, 2.65 - 3.06 * p ** 1.27];
    return {
      camera: [5, intensity, ease, 0], eye: [...eye, 2.65],
      right: [cy, 0, -sy], down: [-sy * sp, cp, -cy * sp], forward: radial.map(n => -n),
    };
  }
  const yaw = orbit ? -.08 + 1.61 * p + .13 * drift : .08 * arc;
  const pitch = orbit ? .19 + .29 * arc : -.06 * arc;
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  const radial = [sy * cp, sp, cy * cp];
  const eye = orbit ? radial.map(n => n * 2.78) : [.15 * arc, -.11 * arc, 2.78 - 3.73 * p ** 1.08];
  return {
    camera: [4, intensity, 0, 0], eye: [...eye, 2.65],
    right: [cy, 0, -sy], down: [-sy * sp, cp, -cy * sp], forward: radial.map(n => -n),
  };
}

function depthCamera(mode, progress, time, intensity) {
  const phase = time * Math.PI * 2 / 18000;
  const sweep = Math.sin(Math.PI * Math.min(1, Math.max(0, progress)));
  if (mode === 'tunnel') return [[1, intensity * (.28 + .72 * sweep), Math.sin(phase), .32 + .12 * Math.sin(phase)], [1, 0, 1, 0]];
  if (mode === 'orbit') {
    const yaw = intensity * ((progress - .42) * 1.75 + .14 * Math.sin(phase));
    const pitch = intensity * (.15 + .53 * sweep);
    return [[2, intensity, 0, 0], [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)]];
  }
  if (mode === 'twist') return [[3, intensity, intensity * (1.7 + .65 * sweep), intensity * ((progress - .5) * 1.3 + .20 * Math.sin(phase))], [1, 0, 1, 0]];
  return [[0, 0, 0, 0], [1, 0, 1, 0]];
}

export async function createWaveVector(canvas, art, onLoss) {
  const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false });
  if (!gl) throw new Error('Vector WebGL unavailable');
  canvas.addEventListener('webglcontextlost', event => { event.preventDefault(); onLoss(); });
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertexSource], [gl.FRAGMENT_SHADER, fragmentSource]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const field = new Image();
  field.src = new URL('./home-wave-field.svg', import.meta.url).href;
  await field.decode();
  if (gl.isContextLost()) throw new Error('WebGL context lost');
  // The deformation field is static; sample it once instead of fetching it in every frame.
  const lookup = document.createElement('canvas');
  lookup.width = field.naturalWidth;
  lookup.height = field.naturalHeight;
  const ctx = lookup.getContext('2d');
  ctx.drawImage(field, 0, 0);
  const pixels = ctx.getImageData(0, 0, lookup.width, lookup.height).data;
  const [vertices, indices] = mesh(art, ([x, y]) => {
    const u = Math.max(0, Math.min(lookup.width - 1, Math.floor(x * lookup.width / 1100)));
    const v = Math.max(0, Math.min(lookup.height - 1, Math.floor(y * lookup.height / 492)));
    const i = (v * lookup.width + u) * 4;
    return [pixels[i] / 255 - .5, pixels[i + 1] / 255 - .5];
  });
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
  const attributes = [['before', 4], ['point', 4], ['after', 4], ['sideLayer', 2], ['currentStyle', 4], ['figmaStyle', 4], ['deltaPair', 4], ['deltaAfter', 2], ['curveMeta', 2]];
  let offset = 0;
  for (const [name, size] of attributes) {
    const location = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, size, gl.FLOAT, false, 30 * 4, offset * 4);
    offset += size;
  }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const uniforms = Object.fromEntries(['viewport', 'origin', 'scale', 'strength', 'pixelRatio', 'density', 'palette', 'camera', 'turn', 'eye', 'rightAxis', 'downAxis', 'forwardAxis', 'pointerHover', 'pointerDrag', 'pointerBox'].map(name => [name, gl.getUniformLocation(program, name)]));
  return {
    draw({ width, height, x, y, scaleX, scaleY, time, frozen, extraOpacity, dockWeight, moreRed, intensity, depth = 'flat', depthProgress = 0, depthIntensity = 1, fittedAmbient = 0, pointerHover = [0, 0, 0, 0], pointerDrag = [0, 0, 0, 0], pointerBox = [0, 0, 1, 2] }) {
      const ratio = Math.min(devicePixelRatio || 1, 2);
      const w = Math.round(width * ratio), h = Math.round(height * ratio);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
      }
      gl.uniform2f(uniforms.viewport, width, height);
      gl.uniform2f(uniforms.origin, x, y);
      gl.uniform2f(uniforms.scale, scaleX, scaleY);
      // Keep the comparison geometry fixed; Home can blend its idle motion out before entering.
      const ambientWeight = depth.startsWith('fitted-') ? fittedAmbient : 1;
      gl.uniform1f(uniforms.strength, frozen ? 0 : ambientWeight * intensity * (62 - 18 * dockWeight) * Math.sin(time * Math.PI * 2 / 15000));
      gl.uniform1f(uniforms.pixelRatio, ratio);
      gl.uniform1f(uniforms.density, extraOpacity);
      gl.uniform1f(uniforms.palette, moreRed ? 1 : 0);
      const cameraTime = frozen ? 0 : time;
      const volume = volumeCamera(depth, depthProgress, cameraTime, depthIntensity);
      if (volume) {
        gl.uniform4fv(uniforms.camera, volume.camera);
        gl.uniform4fv(uniforms.eye, volume.eye);
        gl.uniform3fv(uniforms.rightAxis, volume.right);
        gl.uniform3fv(uniforms.downAxis, volume.down);
        gl.uniform3fv(uniforms.forwardAxis, volume.forward);
      } else {
        const [camera, turn] = depthCamera(depth, depthProgress, cameraTime, depthIntensity);
        gl.uniform4fv(uniforms.camera, camera);
        gl.uniform4fv(uniforms.turn, turn);
      }
      gl.uniform4fv(uniforms.pointerHover, pointerHover);
      gl.uniform4fv(uniforms.pointerDrag, pointerDrag);
      gl.uniform4fv(uniforms.pointerBox, pointerBox);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_SHORT, 0);
    },
  };
}
