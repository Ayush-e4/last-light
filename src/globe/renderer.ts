/**
 * Draws the globe and its cam dots. The globe is one program, one triangle and two textures;
 * everything per frame goes through uniforms written from preallocated arrays, so drawing never
 * allocates.
 */
import { DotLayer, type DotFrame } from './dots';
import { createMapTexture, createProgram, uploadMap } from './gl';
import { FRAGMENT_SHADER, VERTEX_SHADER } from './shaders';
import type { MapKind } from './textures';
import { writeDirection, writeRotation } from './view';

/** Everything a frame depends on. The caller owns it and mutates it in place. */
export interface Scene {
  /** Canvas size in device pixels. */
  width: number;
  height: number;
  /** Disc centre and radius in device pixels, y down (as the DOM measures). */
  cx: number;
  cy: number;
  radius: number;
  /** The place facing the viewer. */
  lat: number;
  lon: number;
  /** The point where the sun is overhead. */
  sunLat: number;
  sunLon: number;
  /** 0 to 1: how far each map has faded in. */
  dayMix: number;
  nightMix: number;
  /** Device pixels per CSS pixel. */
  pixelRatio: number;
  /** Index of the selected cam, or -1. */
  selected: number;
}

interface Uniforms {
  center: WebGLUniformLocation | null;
  radius: WebGLUniformLocation | null;
  rotation: WebGLUniformLocation | null;
  sun: WebGLUniformLocation | null;
  dayMix: WebGLUniformLocation | null;
  nightMix: WebGLUniformLocation | null;
}

export class GlobeRenderer {
  private readonly rotation = new Float32Array(9);
  private readonly sun = new Float32Array(3);
  private readonly maps: Record<MapKind, WebGLTexture>;
  private readonly uniforms: Uniforms;
  private readonly dots: DotLayer;
  private readonly dotFrame: DotFrame;

  private constructor(
    private readonly gl: WebGL2RenderingContext,
    private readonly program: WebGLProgram,
    private readonly vertexArray: WebGLVertexArrayObject,
  ) {
    const at = (name: string) => gl.getUniformLocation(program, name);
    this.uniforms = {
      center: at('u_center'),
      radius: at('u_radius'),
      rotation: at('u_rotation'),
      sun: at('u_sun'),
      dayMix: at('u_dayMix'),
      nightMix: at('u_nightMix'),
    };
    gl.useProgram(program);
    gl.uniform1i(at('u_day'), 0);
    gl.uniform1i(at('u_night'), 1);
    this.maps = { day: createMapTexture(gl), night: createMapTexture(gl) };
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.maps.day);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.maps.night);
    this.dots = new DotLayer(gl);
    this.dotFrame = {
      rotation: this.rotation,
      sun: this.sun,
      cx: 0,
      cy: 0,
      radius: 1,
      width: 1,
      height: 1,
      pixelRatio: 1,
      selected: -1,
    };
  }

  /** A renderer for [canvas], or null if the browser can't do WebGL2. */
  static create(canvas: HTMLCanvasElement): GlobeRenderer | null {
    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'default',
    });
    if (!gl) return null;
    const program = createProgram(gl, VERTEX_SHADER, FRAGMENT_SHADER);
    const vertexArray = gl.createVertexArray();
    return new GlobeRenderer(gl, program, vertexArray);
  }

  get maxTextureSize(): number {
    return this.gl.getParameter(this.gl.MAX_TEXTURE_SIZE) as number;
  }

  get contextLost(): boolean {
    return this.gl.isContextLost();
  }

  /** Replaces the placeholder for [kind] with the real map. */
  setMap(kind: MapKind, image: ImageBitmap): void {
    const { gl } = this;
    gl.activeTexture(kind === 'day' ? gl.TEXTURE0 : gl.TEXTURE1);
    uploadMap(gl, this.maps[kind], image);
  }

  /** Places a dot for each of [places], in order; [Scene.selected] indexes into them. */
  setPlaces(places: readonly { lat: number; lon: number }[]): void {
    this.dots.setPlaces(places);
  }

  draw(scene: Scene): void {
    const { gl, uniforms } = this;
    const canvas = gl.canvas;
    if (canvas.width !== scene.width || canvas.height !== scene.height) {
      canvas.width = scene.width;
      canvas.height = scene.height;
    }
    gl.viewport(0, 0, scene.width, scene.height);
    gl.useProgram(this.program);
    gl.bindVertexArray(this.vertexArray);
    gl.uniform2f(uniforms.center, scene.cx, scene.height - scene.cy);
    gl.uniform1f(uniforms.radius, scene.radius);
    gl.uniformMatrix3fv(
      uniforms.rotation,
      false,
      writeRotation(scene.lat, scene.lon, this.rotation),
    );
    gl.uniform3fv(uniforms.sun, writeDirection(scene.sunLat, scene.sunLon, this.sun));
    gl.uniform1f(uniforms.dayMix, scene.dayMix);
    gl.uniform1f(uniforms.nightMix, scene.nightMix);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    const dots = this.dotFrame;
    dots.cx = scene.cx;
    dots.cy = scene.cy;
    dots.radius = scene.radius;
    dots.width = scene.width;
    dots.height = scene.height;
    dots.pixelRatio = scene.pixelRatio;
    dots.selected = scene.selected;
    this.dots.draw(dots);
  }

  dispose(): void {
    const { gl } = this;
    this.dots.dispose();
    gl.deleteTexture(this.maps.day);
    gl.deleteTexture(this.maps.night);
    gl.deleteVertexArray(this.vertexArray);
    gl.deleteProgram(this.program);
  }
}
