import { holdOpening, isWarming } from '@/app/warmup';
import { useEffect, useRef, useState } from 'react';
import { usePrefersReducedMotion } from './hooks';
import { cropOf, parsePosition } from './cremaShader';

export interface CremaPhoto {
  readonly src: string;
  /** CSS object-position, so the canvas crops exactly like the <img> under it. */
  readonly position?: string;
}

/** Seconds for one photograph to melt into the next (shortened further on fast multi-act jumps). */
const MELT_SECONDS = 0.48;
const FAST_MELT_SECONDS = 0.2;

const VERTEX = `
attribute vec2 aPosition;
varying vec2 vUv;
void main() {
  vUv = aPosition * 0.5 + 0.5;
  gl_Position = vec4(aPosition, 0.0, 1.0);
}`;

// The old photo melts away from the top like gelato dragged by a spatula: a front made of fbm noise
// travels down, both pictures are pushed along it, and the pointer leaves a slow ripple.
const FRAGMENT = `
precision mediump float;
varying vec2 vUv;
uniform sampler2D uFrom;
uniform sampler2D uTo;
uniform vec4 uFromCrop;
uniform vec4 uToCrop;
uniform float uMix;
uniform float uTime;
uniform float uRipple;
uniform vec2 uPointer;
uniform float uAspect;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0)), f.x), f.y);
}
float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p *= 2.03;
    a *= 0.5;
  }
  return v;
}

void main() {
  vec2 uv = vUv;
  vec2 d = vec2((uv.x - uPointer.x) * uAspect, uv.y - uPointer.y);
  float dist = length(d);
  uv += (d / max(dist, 0.001)) * sin(dist * 38.0 - uTime * 5.0) * exp(-dist * 7.0) * uRipple * 0.012;

  float n = fbm(vec2(uv.x * 3.2, uv.y * 2.1));
  float front = uMix * 1.7 - 0.35;
  float edge = (1.0 - uv.y) * 0.75 + n * 0.5;
  float reveal = smoothstep(edge - 0.16, edge + 0.16, front * 1.15 + 0.08);
  reveal = mix(reveal, 1.0, smoothstep(0.92, 1.0, uMix));
  reveal *= step(0.001, uMix);

  float swell = sin(3.14159 * clamp(uMix, 0.0, 1.0));
  vec2 push = vec2(fbm(uv * 4.0 + 3.7) - 0.5, -n) * swell * 0.11;
  vec2 fromUv = clamp(uv + push * uMix, 0.0, 1.0);
  vec2 toUv = clamp(uv - push * (1.0 - uMix), 0.0, 1.0);

  vec3 a = texture2D(uFrom, uFromCrop.xy + fromUv * uFromCrop.zw).rgb;
  vec3 b = texture2D(uTo, uToCrop.xy + toUv * uToCrop.zw).rgb;
  vec3 color = mix(a, b, reveal);
  // a creamy sheen riding the melting front
  float rim = reveal * (1.0 - reveal) * 4.0 * swell;
  color += vec3(0.16, 0.12, 0.07) * rim;
  gl_FragColor = vec4(color, 1.0);
}`;

interface Slide {
  readonly texture: WebGLTexture;
  readonly width: number;
  readonly height: number;
  readonly position: readonly [number, number];
}

/**
 * The montage photographs on a WebGL canvas laid over the <img> stack (which keeps the alt texts and
 * is what anyone without WebGL, or asking for less motion, sees). It draws only while something
 * moves.
 */
export function CremaShaderCanvas({
  photos,
  active,
}: {
  readonly photos: ReadonlyArray<CremaPhoto>;
  readonly active: number;
}) {
  const reduced = usePrefersReducedMotion();
  const isPhone =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse), (max-width: 900px)').matches;
  const skip = reduced || isPhone;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const showRef = useRef<(index: number) => void>(() => undefined);
  const activeRef = useRef(active);
  activeRef.current = active;
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    const host = canvas?.parentElement;
    if (skip || !canvas || !host || typeof window.WebGLRenderingContext !== 'function') return;
    // Creating a context and linking a program both wait on the GPU, which the 3D house above may
    // be keeping busy: the context is made in an idle moment, the program links in the background
    // (KHR_parallel_shader_compile) and the photos stay on screen until it is ready.
    let stopped = false;
    let idle = 0;
    let poll = 0;
    let teardown: (() => void) | undefined;
    // behind the opening awning it is built at once and holds the awning until the first photo is up
    const warming = isWarming();
    const hasIdle = !warming && typeof window.requestIdleCallback === 'function';
    let settle: () => void = () => undefined;
    holdOpening(new Promise<void>((resolve) => (settle = resolve)));

    const begin = () => {
      if (stopped) return;
      const gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' });
      if (!gl) {
        settle();
        return;
      }
      const compile = (type: number, source: string) => {
        const shader = gl.createShader(type)!;
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        return shader;
      };
      const program = gl.createProgram()!;
      gl.attachShader(program, compile(gl.VERTEX_SHADER, VERTEX));
      gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAGMENT));
      gl.linkProgram(program);
      const parallel = gl.getExtension('KHR_parallel_shader_compile');
      const whenLinked = () => {
        poll = 0;
        if (stopped) return;
        if (parallel && !gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR)) {
          poll = requestAnimationFrame(whenLinked);
          return;
        }
        teardown = setup(gl, program, canvas, host);
        if (!teardown) settle();
      };
      whenLinked();
    };
    if (hasIdle) idle = window.requestIdleCallback(begin, { timeout: 1200 });
    else idle = window.setTimeout(begin, warming ? 0 : 120);

    return () => {
      stopped = true;
      settle();
      if (hasIdle) window.cancelIdleCallback(idle);
      else window.clearTimeout(idle);
      cancelAnimationFrame(poll);
      teardown?.();
    };

    function setup(
      gl: WebGLRenderingContext,
      program: WebGLProgram,
      canvas: HTMLCanvasElement,
      host: HTMLElement,
    ): (() => void) | undefined {
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return undefined;
      gl.useProgram(program);
      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const aPosition = gl.getAttribLocation(program, 'aPosition');
      gl.enableVertexAttribArray(aPosition);
      gl.vertexAttribPointer(aPosition, 2, gl.FLOAT, false, 0, 0);
      const u = (name: string) => gl.getUniformLocation(program, name);
      const uniforms = {
        from: u('uFrom'),
        to: u('uTo'),
        fromCrop: u('uFromCrop'),
        toCrop: u('uToCrop'),
        mix: u('uMix'),
        time: u('uTime'),
        ripple: u('uRipple'),
        pointer: u('uPointer'),
        aspect: u('uAspect'),
      };
      gl.uniform1i(uniforms.from, 0);
      gl.uniform1i(uniforms.to, 1);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);

      let cancelled = false;
      let raf = 0;
      let last = 0;
      let time = 0;
      let mix = 1;
      let meltDur = MELT_SECONDS;
      let from = 0;
      let to = activeRef.current;
      let ripple = 0;
      let rippleTarget = 0;
      const pointer = [0.5, 0.5];
      const slides: Array<Slide | undefined> = [];

      const draw = () => {
        const a = slides[from] ?? slides[to];
        const b = slides[to] ?? slides[from];
        if (!a || !b) return;
        const aspect = canvas.width / canvas.height;
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, a.texture);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, b.texture);
        gl.uniform4fv(uniforms.fromCrop, cropOf(a.width / a.height, aspect, a.position));
        gl.uniform4fv(uniforms.toCrop, cropOf(b.width / b.height, aspect, b.position));
        gl.uniform1f(uniforms.mix, mix * mix * (3 - 2 * mix));
        gl.uniform1f(uniforms.time, time);
        gl.uniform1f(uniforms.ripple, ripple);
        gl.uniform2f(uniforms.pointer, pointer[0]!, pointer[1]!);
        gl.uniform1f(uniforms.aspect, aspect);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      };

      const tick = (now: number) => {
        raf = 0;
        const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
        last = now;
        time += dt;
        mix = Math.min(1, mix + dt / meltDur);
        ripple += (rippleTarget - ripple) * (1 - Math.exp(-dt * 3));
        draw();
        if (mix < 1 || ripple > 0.01 || rippleTarget > 0) wake();
      };
      const wake = () => {
        if (!raf && !cancelled) raf = requestAnimationFrame(tick);
      };

      showRef.current = (index: number) => {
        if (index === to) return;
        const jump = Math.abs(index - to);
        // Fast scroll jumping across chapters or interrupting mid-melt uses a brisk clean transition
        meltDur = jump > 1 || mix < 0.75 ? FAST_MELT_SECONDS : MELT_SECONDS;
        if (mix > 0.45) from = to;
        to = index;
        mix = 0;
        last = performance.now();
        wake();
      };

      const resize = () => {
        const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
        canvas.width = Math.max(1, Math.round(canvas.clientWidth * ratio));
        canvas.height = Math.max(1, Math.round(canvas.clientHeight * ratio));
        draw();
      };
      const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(resize) : null;
      observer?.observe(canvas);

      const move = (event: globalThis.PointerEvent) => {
        if (event.pointerType === 'touch') return;
        const rect = canvas.getBoundingClientRect();
        pointer[0] = (event.clientX - rect.left) / rect.width;
        pointer[1] = 1 - (event.clientY - rect.top) / rect.height;
        rippleTarget = 1;
        last = raf ? last : performance.now();
        wake();
      };
      const leave = () => {
        rippleTarget = 0;
        wake();
      };
      host.addEventListener('pointermove', move);
      host.addEventListener('pointerleave', leave);
      const lost = () => setReady(false);
      canvas.addEventListener('webglcontextlost', lost);

      photos.forEach((photo, index) => {
        const image = new Image();
        image.decoding = 'async';
        image.onload = () => {
          if (cancelled) return;
          const texture = gl.createTexture()!;
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, texture);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
          slides[index] = {
            texture,
            width: image.naturalWidth,
            height: image.naturalHeight,
            position: parsePosition(photo.position),
          };
          if (index === to) {
            from = index;
            mix = 1;
            resize();
            setReady(true);
            settle();
          }
        };
        image.onerror = () => {
          if (index === to) settle();
        };
        image.src = photo.src;
      });

      return () => {
        cancelled = true;
        cancelAnimationFrame(raf);
        observer?.disconnect();
        host.removeEventListener('pointermove', move);
        host.removeEventListener('pointerleave', leave);
        canvas.removeEventListener('webglcontextlost', lost);
        for (const slide of slides) if (slide) gl.deleteTexture(slide.texture);
        gl.deleteBuffer(buffer);
        gl.deleteProgram(program);
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        showRef.current = () => undefined;
        setReady(false);
      };
    }
  }, [photos, skip]);

  useEffect(() => {
    showRef.current(active);
  }, [active]);

  if (skip) return null;
  return <canvas ref={canvasRef} className={`montagem-canvas ${ready ? 'is-ready' : ''}`.trim()} aria-hidden="true" />;
}
