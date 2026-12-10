import { useEffect, useRef } from 'react';
import { holdOpening, isWarming } from '@/app/warmup';
import { coverContentBox, textureTransform } from './photoRippleMath';

/*
 * The cream ripple that follows the pointer over a photograph, as in Montagem.
 *
 * Built so it can never hide the photo:
 * - the <img> stays where it is and is always visible; the canvas only fades in over it after a
 *   frame has been drawn and checked, and fades out (or vanishes on context loss) otherwise;
 * - the canvas is transparent until drawn, so any failure shows the photo, never a blank;
 * - the texture is the very <img> on screen (no second src to drift apart), and every frame
 *   samples it through the img's live rect, so CSS zoom and scroll glide line up exactly;
 * - one WebGL context for the whole page, created on the first hover and moved from photo to
 *   photo, instead of a new context per hover.
 */

const VERTEX = `
attribute vec2 aPosition;
varying vec2 vUv;
void main() {
  vUv = aPosition * 0.5 + 0.5;
  gl_Position = vec4(aPosition, 0.0, 1.0);
}`;

const FRAGMENT = `
precision mediump float;
varying vec2 vUv;
uniform sampler2D uTex;
uniform vec4 uMap;
uniform float uTime;
uniform float uRipple;
uniform vec2 uPointer;
uniform float uAspect;

void main() {
  vec2 uv = vUv;
  vec2 d = vec2((uv.x - uPointer.x) * uAspect, uv.y - uPointer.y);
  float dist = length(d);
  float wave = sin(dist * 34.0 - uTime * 5.6) * exp(-dist * 5.2) * uRipple;
  uv += (d / max(dist, 0.001)) * wave * 0.022;
  vec3 color = texture2D(uTex, uMap.xy + clamp(uv, 0.0, 1.0) * uMap.zw).rgb;
  color += vec3(0.14, 0.10, 0.06) * max(0.0, wave);
  gl_FragColor = vec4(color, 1.0);
}`;

const MAX_TEXTURES = 8;
const FADE_MS = 320;

interface Engine {
  readonly canvas: HTMLCanvasElement;
  readonly gl: WebGLRenderingContext;
  program: WebGLProgram | null;
  uniforms: Record<'tex' | 'map' | 'time' | 'ripple' | 'pointer' | 'aspect', WebGLUniformLocation | null>;
  readonly textures: Map<string, WebGLTexture>;
  readonly failed: Set<string>;
  lost: boolean;
}

interface Session {
  readonly host: HTMLElement;
  readonly img: HTMLImageElement;
  readonly texture: WebGLTexture;
  readonly style: CSSStyleDeclaration;
  readonly pointer: [number, number];
  ripple: number;
  target: number;
  time: number;
  last: number;
  shown: boolean;
  restingSince: number;
}

let engine: Engine | null | undefined;
let session: Session | null = null;
let raf = 0;

function buildProgram(gl: WebGLRenderingContext, target: Engine): boolean {
  const compile = (type: number, source: string) => {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    return gl.getShaderParameter(shader, gl.COMPILE_STATUS) ? shader : null;
  };
  const vs = compile(gl.VERTEX_SHADER, VERTEX);
  const fs = compile(gl.FRAGMENT_SHADER, FRAGMENT);
  const program = gl.createProgram();
  if (!vs || !fs || !program) return false;
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return false;
  gl.useProgram(program);

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const aPosition = gl.getAttribLocation(program, 'aPosition');
  gl.enableVertexAttribArray(aPosition);
  gl.vertexAttribPointer(aPosition, 2, gl.FLOAT, false, 0, 0);

  const u = (name: string) => gl.getUniformLocation(program, name);
  target.program = program;
  target.uniforms = {
    tex: u('uTex'),
    map: u('uMap'),
    time: u('uTime'),
    ripple: u('uRipple'),
    pointer: u('uPointer'),
    aspect: u('uAspect'),
  };
  gl.uniform1i(target.uniforms.tex, 0);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  return true;
}

function getEngine(): Engine | null {
  if (engine !== undefined) return engine;
  engine = null;
  if (typeof window.WebGLRenderingContext !== 'function') return null;
  const canvas = document.createElement('canvas');
  canvas.className = 'photo-ripple-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl', {
    alpha: true,
    premultipliedAlpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: 'low-power',
  });
  if (!gl) return null;
  const created: Engine = {
    canvas,
    gl,
    program: null,
    uniforms: { tex: null, map: null, time: null, ripple: null, pointer: null, aspect: null },
    textures: new Map(),
    failed: new Set(),
    lost: false,
  };
  if (!buildProgram(gl, created)) return null;

  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    created.lost = true;
    created.textures.clear();
    canvas.classList.remove('is-on');
    stop();
    session = null;
  });
  canvas.addEventListener('webglcontextrestored', () => {
    created.lost = !buildProgram(gl, created);
  });
  engine = created;
  return engine;
}

function textureFor(target: Engine, img: HTMLImageElement): WebGLTexture | null {
  const key = img.currentSrc || img.src;
  if (target.failed.has(key)) return null;
  const cached = target.textures.get(key);
  if (cached) {
    // refresh its place in the eviction order
    target.textures.delete(key);
    target.textures.set(key, cached);
    return cached;
  }
  const { gl } = target;
  const texture = gl.createTexture();
  if (!texture) return null;
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  try {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
  } catch {
    gl.deleteTexture(texture);
    target.failed.add(key);
    return null;
  }
  if (gl.getError() !== gl.NO_ERROR) {
    gl.deleteTexture(texture);
    target.failed.add(key);
    return null;
  }
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  target.textures.set(key, texture);
  if (target.textures.size > MAX_TEXTURES) {
    const [oldestKey, oldest] = target.textures.entries().next().value!;
    target.textures.delete(oldestKey);
    gl.deleteTexture(oldest);
  }
  return texture;
}

function stop() {
  if (raf) cancelAnimationFrame(raf);
  raf = 0;
}

function wake() {
  if (raf || !session) return;
  session.last = performance.now();
  raf = requestAnimationFrame(tick);
}

/** Draws one frame; false when the frame could not be trusted. */
function draw(target: Engine, current: Session): boolean {
  const { gl, canvas } = target;
  const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
  const width = Math.max(1, Math.round(canvas.clientWidth * ratio));
  const height = Math.max(1, Math.round(canvas.clientHeight * ratio));
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  const box = canvas.getBoundingClientRect();
  const imgBox = current.img.getBoundingClientRect();
  if (box.width <= 0 || box.height <= 0 || imgBox.width <= 0 || imgBox.height <= 0) return false;
  const content = coverContentBox(
    imgBox,
    [current.img.naturalWidth, current.img.naturalHeight],
    current.style.objectPosition,
  );

  gl.viewport(0, 0, width, height);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, current.texture);
  gl.uniform4fv(target.uniforms.map, textureTransform(box, content));
  gl.uniform1f(target.uniforms.time, current.time);
  gl.uniform1f(target.uniforms.ripple, current.ripple);
  gl.uniform2f(target.uniforms.pointer, current.pointer[0], current.pointer[1]);
  gl.uniform1f(target.uniforms.aspect, box.width / box.height);
  gl.drawArrays(gl.TRIANGLES, 0, 3);

  if (current.shown) return true;
  // first frame on this photo: only reveal it if the GPU really painted an opaque picture
  if (gl.getError() !== gl.NO_ERROR || gl.isContextLost()) return false;
  const pixel = new Uint8Array(4);
  gl.readPixels(width >> 1, height >> 1, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
  return pixel[3] === 255;
}

function tick(now: number) {
  raf = 0;
  const target = engine;
  const current = session;
  if (!target || target.lost || !current) return;
  const dt = Math.min(0.05, Math.max(0, (now - current.last) / 1000));
  current.last = now;
  current.time += dt;
  current.ripple += (current.target - current.ripple) * (1 - Math.exp(-dt * 4));

  if (!draw(target, current)) {
    target.canvas.classList.remove('is-on');
    current.shown = false;
    return;
  }
  if (!current.shown) {
    current.shown = true;
    target.canvas.classList.add('is-on');
  }

  if (current.target === 0 && current.ripple < 0.015) {
    // fade the canvas out while still tracking the img, then rest
    if (!current.restingSince) {
      current.restingSince = now;
      target.canvas.classList.remove('is-on');
    }
    if (now - current.restingSince > FADE_MS) return;
  } else {
    current.restingSince = 0;
  }
  raf = requestAnimationFrame(tick);
}

function rippleMove(host: HTMLElement, img: HTMLImageElement, x: number, y: number) {
  if (session?.host === host) {
    session.pointer[0] = x;
    session.pointer[1] = y;
    session.target = 1;
    wake();
    return;
  }
  if (!img.complete || img.naturalWidth === 0) return;
  const target = getEngine();
  if (!target || target.lost) return;
  const texture = textureFor(target, img);
  if (!texture) return;

  stop();
  const { canvas } = target;
  canvas.classList.remove('is-on');
  if (canvas.parentElement !== host) host.appendChild(canvas);
  const style = getComputedStyle(img);
  canvas.style.filter = style.filter === 'none' ? '' : style.filter;
  session = {
    host,
    img,
    texture,
    style,
    pointer: [x, y],
    ripple: 0.65,
    target: 1,
    time: 0,
    last: performance.now(),
    shown: false,
    restingSince: 0,
  };
  wake();
}

function rippleLeave(host: HTMLElement) {
  if (session?.host !== host) return;
  session.target = 0;
  wake();
}

function rippleDetach(host: HTMLElement) {
  if (session?.host === host) {
    stop();
    session = null;
  }
  const canvas = engine?.canvas;
  if (canvas?.parentElement === host) {
    canvas.classList.remove('is-on');
    canvas.remove();
  }
}

/** Behind the opening: the shared context is made and the photo is already on the GPU at first hover. */
async function prewarm(img: HTMLImageElement): Promise<void> {
  img.loading = 'eager';
  try {
    if (typeof img.decode === 'function') await img.decode();
    else if (!img.complete) await new Promise((resolve) => img.addEventListener('load', resolve, { once: true }));
  } catch {
    return;
  }
  if (!img.complete || img.naturalWidth === 0) return;
  const target = getEngine();
  if (target && !target.lost) textureFor(target, img);
}

/**
 * Put it inside a `position: relative; overflow: hidden` photo box, after its <img>. Mouse and
 * pen only (touch is ignored per event, so touch laptops still get it), nothing under reduced motion.
 */
export function PhotoRipple() {
  const probeRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const host = probeRef.current?.parentElement;
    const img = host?.querySelector('img');
    if (!host || !img || typeof window.matchMedia !== 'function') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (isWarming()) holdOpening(prewarm(img));

    const onMove = (event: globalThis.PointerEvent) => {
      if (event.pointerType === 'touch') return;
      const rect = host.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      rippleMove(host, img, (event.clientX - rect.left) / rect.width, 1 - (event.clientY - rect.top) / rect.height);
    };
    const onLeave = () => rippleLeave(host);
    host.addEventListener('pointermove', onMove, { passive: true });
    host.addEventListener('pointerleave', onLeave);
    return () => {
      host.removeEventListener('pointermove', onMove);
      host.removeEventListener('pointerleave', onLeave);
      rippleDetach(host);
    };
  }, []);

  return <span ref={probeRef} className="photo-ripple-probe" hidden />;
}
