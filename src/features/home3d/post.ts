import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

/**
 * What makes the house read as a model on a table: a tilt-shift band (sharp in a strip, blurred
 * above and below), a soft bloom only on the lit parts (lamps, sign), and a little film grain with
 * a vignette to hold it together. On phones the tilt-shift goes and the bloom is smaller.
 */

const TiltShiftShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    amount: { value: 1 },
    focus: { value: 0.52 },
    band: { value: 0.2 },
    texel: { value: new THREE.Vector2(1 / 1024, 1 / 768) },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float amount;
    uniform float focus;
    uniform float band;
    uniform vec2 texel;
    varying vec2 vUv;
    void main() {
      float d = max(0.0, abs(vUv.y - focus) - band);
      float radius = smoothstep(0.0, 0.32, d) * 5.5 * amount;
      vec4 base = texture2D(tDiffuse, vUv);
      if (radius < 0.15) { gl_FragColor = base; return; }
      // 12 taps on a golden-angle spiral: a round, cheap blur
      vec4 sum = base;
      float total = 1.0;
      for (int i = 1; i < 12; i++) {
        float fi = float(i);
        float r = sqrt(fi / 12.0) * radius;
        float a = fi * 2.399963;
        vec2 o = vec2(cos(a), sin(a)) * r * texel;
        sum += texture2D(tDiffuse, vUv + o);
        total += 1.0;
      }
      gl_FragColor = sum / total;
    }
  `,
};

const FinishShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    time: { value: 0 },
    grain: { value: 0.028 },
    vignette: { value: 0.08 },
    chroma: { value: 0.0012 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float time;
    uniform float grain;
    uniform float vignette;
    uniform float chroma;
    varying vec2 vUv;
    float hash(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }
    void main() {
      vec2 dir = vUv - vec2(0.5);
      float dist = length(dir);
      vec2 shift = dir * dist * chroma;
      float r = texture2D(tDiffuse, vUv + shift).r;
      float g = texture2D(tDiffuse, vUv).g;
      float b = texture2D(tDiffuse, vUv - shift).b;
      vec4 c = vec4(r, g, b, 1.0);
      float n = hash(vUv * 900.0 + fract(time) * 37.0) - 0.5;
      c.rgb += n * grain;
      float v = smoothstep(0.95, 0.26, dist);
      c.rgb *= mix(1.0 - vignette, 1.0, v);
      gl_FragColor = c;
    }
  `,
};

export interface PostOptions {
  readonly lowPower: boolean;
}

export class Post {
  private readonly composer: EffectComposer;
  private readonly bloom: UnrealBloomPass;
  private readonly tilt: ShaderPass | null;
  private readonly finish: ShaderPass;
  private readonly lowPower: boolean;
  private bloomStrength = 0.35;
  private reduced = false;

  constructor(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.Camera,
    options: PostOptions
  ) {
    this.lowPower = options.lowPower;
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    const target = new THREE.WebGLRenderTarget(size.x, size.y, {
      type: THREE.HalfFloatType,
      samples: options.lowPower ? 0 : 4,
    });
    this.composer = new EffectComposer(renderer, target);
    this.composer.addPass(new RenderPass(scene, camera));
    this.bloom = new UnrealBloomPass(
      new THREE.Vector2(size.x / 2, size.y / 2),
      this.bloomStrength,
      0.5,
      1.7
    );
    this.composer.addPass(this.bloom);
    if (!options.lowPower) {
      this.tilt = new ShaderPass(TiltShiftShader);
      this.composer.addPass(this.tilt);
    } else {
      this.tilt = null;
    }
    this.composer.addPass(new OutputPass());
    this.finish = new ShaderPass(FinishShader);
    this.composer.addPass(this.finish);
  }

  setSize(width: number, height: number, pixelRatio: number): void {
    this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(width, height);
    // the composer hands every pass the full buffer size, overriding the bloom's own resolution;
    // the glow is a wide blur of the lamps, so it is drawn from a half-size (phones: quarter) copy
    const glow = this.lowPower ? 4 : 2;
    this.bloom.setSize(Math.round((width * pixelRatio) / glow), Math.round((height * pixelRatio) / glow));
    this.tilt?.uniforms.texel!.value.set(1 / (width * pixelRatio), 1 / (height * pixelRatio));
  }

  /**
   * One step down when the machine cannot hold the frame rate (after the resolution has already
   * gone to 1): the tilt-shift blur, the costliest full-screen pass, is dropped. False when there
   * is nothing left to drop.
   */
  reduce(): boolean {
    if (!this.tilt || this.reduced) return false;
    this.reduced = true;
    this.tilt.enabled = false;
    return true;
  }

  /** 0 = off (close shots stay sharp), 1 = full miniature blur & subtle lens chroma. */
  setTilt(amount: number): void {
    if (this.tilt) {
      this.tilt.uniforms.amount!.value = amount;
      // inside the house the band is gone: skip the whole full-screen pass, not just its taps
      this.tilt.enabled = !this.reduced && amount > 0.001;
    }
    this.finish.uniforms.chroma!.value = this.lowPower ? 0 : amount * 0.0012;
  }

  /** Softly deepens edge framing as the camera crosses from street light into the salon. */
  setVignette(amount: number): void {
    this.finish.uniforms.vignette!.value = amount;
  }

  /** The evening: more bloom from the lamps. */
  setBloom(strength: number): void {
    this.bloom.strength = strength;
  }

  render(time: number, still: boolean): void {
    this.finish.uniforms.time!.value = still ? 0 : time;
    this.composer.render();
  }

  dispose(): void {
    this.composer.dispose();
    this.bloom.dispose();
  }
}
