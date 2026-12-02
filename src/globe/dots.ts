/**
 * The cams, drawn as points on the globe. One static buffer of Earth-frame positions, one draw
 * call; each dot glows gold while its cam is in golden hour, and the selected one gets a ring.
 */
import { createProgram } from './gl';

const VERTEX_SHADER = `#version 300 es
in vec3 a_place;            // Earth-frame unit vector
in float a_index;

uniform mat3 u_rotation;    // view frame to Earth frame
uniform vec2 u_center;      // device pixels, y up
uniform float u_radius;
uniform vec2 u_size;        // canvas, device pixels
uniform vec3 u_sun;
uniform float u_selected;   // index of the selected cam, or -1
uniform float u_pixelRatio;

out float v_golden;
out float v_facing;
out float v_selected;

void main() {
  // The inverse of a rotation is its transpose: Earth frame back to the view frame.
  vec3 view = transpose(u_rotation) * a_place;
  vec2 pixel = u_center + view.xy * u_radius;
  gl_Position = vec4(pixel / u_size * 2.0 - 1.0, 0.0, 1.0);

  float elevation = degrees(asin(clamp(dot(a_place, u_sun), -1.0, 1.0)));
  float x = (elevation - 0.5) / 5.5;
  v_golden = exp(-x * x);
  v_facing = smoothstep(0.0, 0.2, view.z);
  v_selected = 1.0 - step(0.5, abs(a_index - u_selected));
  float size = 7.0 + 7.0 * v_golden + 10.0 * v_selected;
  gl_PointSize = view.z > 0.0 ? size * u_pixelRatio : 0.0;
}
`;

const FRAGMENT_SHADER = `#version 300 es
precision mediump float;

in float v_golden;
in float v_facing;
in float v_selected;
out vec4 outColor;

const vec3 IDLE = vec3(0.95, 0.93, 0.88);
const vec3 GOLD = vec3(1.0, 0.74, 0.36);

void main() {
  float r = length(gl_PointCoord * 2.0 - 1.0);
  float core = 1.0 - smoothstep(0.32, 0.46, r);
  float glow = (1.0 - smoothstep(0.2, 1.0, r)) * 0.45 * v_golden;
  float ring = v_selected * (smoothstep(0.66, 0.74, r) - smoothstep(0.86, 0.96, r));
  float alpha = clamp(core + glow + ring, 0.0, 1.0) * v_facing;
  outColor = vec4(mix(IDLE, GOLD, v_golden) * alpha, alpha);
}
`;

/** Where each dot's attributes sit in the interleaved buffer: x, y, z, index. */
const STRIDE = 4 * Float32Array.BYTES_PER_ELEMENT;

export interface DotFrame {
  rotation: Float32Array;
  sun: Float32Array;
  cx: number;
  cy: number;
  radius: number;
  width: number;
  height: number;
  pixelRatio: number;
  selected: number;
}

interface Uniforms {
  rotation: WebGLUniformLocation | null;
  center: WebGLUniformLocation | null;
  radius: WebGLUniformLocation | null;
  size: WebGLUniformLocation | null;
  sun: WebGLUniformLocation | null;
  selected: WebGLUniformLocation | null;
  pixelRatio: WebGLUniformLocation | null;
}

export class DotLayer {
  private readonly program: WebGLProgram;
  private readonly vertexArray: WebGLVertexArrayObject;
  private readonly buffer: WebGLBuffer;
  private readonly uniforms: Uniforms;
  private count = 0;

  constructor(private readonly gl: WebGL2RenderingContext) {
    this.program = createProgram(gl, VERTEX_SHADER, FRAGMENT_SHADER);
    const at = (name: string) => gl.getUniformLocation(this.program, name);
    this.uniforms = {
      rotation: at('u_rotation'),
      center: at('u_center'),
      radius: at('u_radius'),
      size: at('u_size'),
      sun: at('u_sun'),
      selected: at('u_selected'),
      pixelRatio: at('u_pixelRatio'),
    };
    this.vertexArray = gl.createVertexArray();
    this.buffer = gl.createBuffer();
    gl.bindVertexArray(this.vertexArray);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    const place = gl.getAttribLocation(this.program, 'a_place');
    const index = gl.getAttribLocation(this.program, 'a_index');
    gl.enableVertexAttribArray(place);
    gl.vertexAttribPointer(place, 3, gl.FLOAT, false, STRIDE, 0);
    gl.enableVertexAttribArray(index);
    gl.vertexAttribPointer(index, 1, gl.FLOAT, false, STRIDE, 3 * Float32Array.BYTES_PER_ELEMENT);
    gl.bindVertexArray(null);
  }

  /** Uploads the dots' places, as Earth-frame unit vectors in the cams' order. */
  setPlaces(places: readonly { lat: number; lon: number }[]): void {
    const data = new Float32Array(places.length * 4);
    places.forEach(({ lat, lon }, i) => {
      const phi = (lat * Math.PI) / 180;
      const lambda = (lon * Math.PI) / 180;
      data.set(
        [Math.cos(phi) * Math.sin(lambda), Math.sin(phi), Math.cos(phi) * Math.cos(lambda), i],
        i * 4,
      );
    });
    const { gl } = this;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    this.count = places.length;
  }

  draw(frame: DotFrame): void {
    if (this.count === 0) return;
    const { gl, uniforms } = this;
    gl.useProgram(this.program);
    gl.bindVertexArray(this.vertexArray);
    gl.uniformMatrix3fv(uniforms.rotation, false, frame.rotation);
    gl.uniform2f(uniforms.center, frame.cx, frame.height - frame.cy);
    gl.uniform1f(uniforms.radius, frame.radius);
    gl.uniform2f(uniforms.size, frame.width, frame.height);
    gl.uniform3fv(uniforms.sun, frame.sun);
    gl.uniform1f(uniforms.selected, frame.selected);
    gl.uniform1f(uniforms.pixelRatio, frame.pixelRatio);
    gl.enable(gl.BLEND);
    // Premultiplied alpha, as the fragment shader writes it.
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArrays(gl.POINTS, 0, this.count);
    gl.disable(gl.BLEND);
  }

  dispose(): void {
    const { gl } = this;
    gl.deleteBuffer(this.buffer);
    gl.deleteVertexArray(this.vertexArray);
    gl.deleteProgram(this.program);
  }
}
