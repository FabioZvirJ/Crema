import { useEffect, useRef, useState } from 'react';
import { cropOf, parsePosition } from '@/features/landing/cremaShader';
import { usePrefersReducedMotion } from '@/features/landing/hooks';

const VERTEX = `
attribute vec2 aPosition;
varying vec2 vUv;
void main() {
  vUv = aPosition * 0.5 + 0.5;
  gl_Position = vec4(aPosition, 0.0, 1.0);
}`;

// Same viscous gelato ripple physics as Montagem's CremaShaderCanvas, tuned for single-image hover.
const FRAGMENT = `
precision mediump float;
varying vec2 vUv;
uniform sampler2D uTex;
uniform vec4 uCrop;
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
  vec3 color = texture2D(uTex, uCrop.xy + clamp(uv, 0.0, 1.0) * uCrop.zw).rgb;
  color += vec3(0.14, 0.10, 0.06) * max(0.0, wave);
  gl_FragColor = vec4(color, 1.0);
}`;

function RippleCanvas({
  src,
  position,
  initialPointer,
  host,
  onRest,
}: {
  readonly src: string;
  readonly position?: string;
  readonly initialPointer: readonly [number, number];
  readonly host: HTMLElement;
  readonly onRest: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const onRestRef = useRef(onRest);
  onRestRef.current = onRest;
  const initialRef = useRef(initialPointer);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof window.WebGLRenderingContext !== 'function') return;
    const gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' });
    if (!gl) return;

    const compile = (type: number, source: string) => {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      return shader;
    };
    const program = gl.createProgram()!;
    const vs = compile(gl.VERTEX_SHADER, VERTEX);
    const fs = compile(gl.FRAGMENT_SHADER, FRAGMENT);
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
    gl.useProgram(program);

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const aPosition = gl.getAttribLocation(program, 'aPosition');
    gl.enableVertexAttribArray(aPosition);
    gl.vertexAttribPointer(aPosition, 2, gl.FLOAT, false, 0, 0);

    const u = (name: string) => gl.getUniformLocation(program, name);
    const uniforms = {
      tex: u('uTex'),
      crop: u('uCrop'),
      time: u('uTime'),
      ripple: u('uRipple'),
      pointer: u('uPointer'),
      aspect: u('uAspect'),
    };
    gl.uniform1i(uniforms.tex, 0);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);

    let cancelled = false;
    let raf = 0;
    let last = performance.now();
    let time = 0;
    let ripple = 0.65;
    let rippleTarget = 1;
    const pointer = [initialRef.current[0], initialRef.current[1]];
    const pos = parsePosition(position);
    let texture: WebGLTexture | null = null;
    let imgW = 1;
    let imgH = 1;

    const draw = () => {
      if (!texture) return;
      const aspect = canvas.width / Math.max(1, canvas.height);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.uniform4fv(uniforms.crop, cropOf(imgW / imgH, aspect, pos));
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
      ripple += (rippleTarget - ripple) * (1 - Math.exp(-dt * 4));
      draw();
      if (rippleTarget > 0 || ripple > 0.015) {
        if (!cancelled) raf = requestAnimationFrame(tick);
      } else if (!cancelled) {
        onRestRef.current();
      }
    };

    const wake = () => {
      if (!raf && !cancelled) {
        last = performance.now();
        raf = requestAnimationFrame(tick);
      }
    };

    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.max(1, Math.round(canvas.clientWidth * ratio));
      canvas.height = Math.max(1, Math.round(canvas.clientHeight * ratio));
      draw();
    };
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(resize) : null;
    observer?.observe(canvas);

    const onMove = (event: globalThis.PointerEvent) => {
      if (event.pointerType === 'touch') return;
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      pointer[0] = (event.clientX - rect.left) / rect.width;
      pointer[1] = 1 - (event.clientY - rect.top) / rect.height;
      rippleTarget = 1;
      wake();
    };
    const onLeave = () => {
      rippleTarget = 0;
      wake();
    };
    host.addEventListener('pointermove', onMove, { passive: true });
    host.addEventListener('pointerleave', onLeave);

    const upload = (source: HTMLImageElement) => {
      if (cancelled) return;
      imgW = source.naturalWidth || 1;
      imgH = source.naturalHeight || 1;
      texture = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, source);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      resize();
      setReady(true);
      wake();
    };

    // Fast path: reuse the already-decoded <img> inside the frame for instant 0ms first-frame ripple
    const existing = host.querySelector<HTMLImageElement>('img');
    if (existing && existing.complete && existing.naturalWidth > 0) {
      try {
        upload(existing);
      } catch {
        const img = new Image();
        img.decoding = 'async';
        img.onload = () => upload(img);
        img.src = src;
      }
    } else {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => upload(img);
      img.src = src;
    }

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      observer?.disconnect();
      host.removeEventListener('pointermove', onMove);
      host.removeEventListener('pointerleave', onLeave);
      if (texture) gl.deleteTexture(texture);
      gl.deleteBuffer(buffer);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      gl.deleteProgram(program);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    };
  }, [src, position, host]);

  return (
    <canvas
      ref={canvasRef}
      className={`crema-ripple-canvas ${ready ? 'is-ready' : ''}`.trim()}
      aria-hidden="true"
    />
  );
}

/**
 * Drop inside any `position: relative; overflow: hidden` photo container to give its image the
 * same liquid-cream WebGL pointer ripple as Montagem, while allocating a WebGL context ONLY while
 * hovered (0 idle GPU cost, never hits browser WebGL context limits).
 */
export function CremaRippleOverlay({
  src,
  position,
}: {
  readonly src: string;
  readonly position?: string;
}) {
  const reduced = usePrefersReducedMotion();
  const probeRef = useRef<HTMLSpanElement>(null);
  const [host, setHost] = useState<HTMLElement | null>(null);
  const [entryPointer, setEntryPointer] = useState<readonly [number, number] | null>(null);

  useEffect(() => {
    if (reduced || typeof window === 'undefined') return;
    const parent = probeRef.current?.parentElement;
    if (!parent) return;

    const activate = (event: globalThis.PointerEvent) => {
      if (event.pointerType === 'touch') return;
      const rect = parent.getBoundingClientRect();
      const px = rect.width > 0 ? (event.clientX - rect.left) / rect.width : 0.5;
      const py = rect.height > 0 ? 1 - (event.clientY - rect.top) / rect.height : 0.5;
      setHost(parent);
      setEntryPointer((cur) => cur ?? [px, py]);
    };

    parent.addEventListener('pointerenter', activate);
    parent.addEventListener('pointermove', activate, { passive: true });
    return () => {
      parent.removeEventListener('pointerenter', activate);
      parent.removeEventListener('pointermove', activate);
    };
  }, [reduced]);

  if (reduced) return null;

  return (
    <>
      <span ref={probeRef} className="crema-ripple-probe" aria-hidden="true" />
      {host && entryPointer ? (
        <RippleCanvas
          src={src}
          position={position}
          initialPointer={entryPointer}
          host={host}
          onRest={() => setEntryPointer(null)}
        />
      ) : null}
    </>
  );
}
