import * as T from 'three'

// The arms move independently of the torso and the heads. Compute the
// small shadows between them from this frame's depth, in metres. The room
// behind the canvas must stay transparent, including at antialiased edges.
export function makeSalonLight(renderer, camera) {
  const small = window.matchMedia('(max-width: 700px)').matches
  const floating = !small && renderer.extensions.has('EXT_color_buffer_float')
  const target = new T.WebGLRenderTarget(1, 1, {
    samples: Math.min(small ? 2 : 4, renderer.capabilities.maxSamples),
    type: floating ? T.HalfFloatType : T.UnsignedByteType,
    colorSpace: floating ? T.LinearSRGBColorSpace : T.SRGBColorSpace,
    minFilter: T.NearestFilter,
    magFilter: T.NearestFilter,
    depthTexture: new T.DepthTexture(1, 1, T.UnsignedIntType),
  })
  const uniforms = {
    image: { value: target.texture },
    depth: { value: target.depthTexture },
    texel: { value: new T.Vector2() },
    clip: { value: new T.Vector2(camera.near, camera.far) },
    // Scale and shift of the lens. The view moves aside for the controls.
    lens: { value: new T.Vector4() },
  }
  const material = new T.ShaderMaterial({
    uniforms,
    defines: { SAMPLES: small ? 10 : 18 },
    depthTest: false,
    depthWrite: false,
    blending: T.NoBlending,
    vertexShader: `
      varying vec2 at;
      void main() {
        at = uv;
        gl_Position = vec4(position.xy, 0., 1.);
      }`,
    fragmentShader: `
      varying vec2 at;
      uniform vec2 texel, clip;
      uniform vec4 lens;
      uniform sampler2D image, depth;
      float hash(vec2 p) {
        return fract(52.982 * fract(dot(p,vec2(0.06711056,0.00583715))));
      }
      vec3 positionAt(vec2 p) {
        float d = textureLod(depth, p, 0.).r;
        float z = clip.x * clip.y / (clip.y - d * (clip.y - clip.x));
        return vec3((p * 2. - 1. + lens.zw) / lens.xy, -1.) * z;
      }
      // Of both neighbours take the one on the same surface, so outlines
      // of the arms do not turn into dark teeth.
      vec3 slopeAt(vec3 p, vec2 s) {
        vec3 a = positionAt(at + s) - p, b = p - positionAt(at - s);
        return abs(a.z) < abs(b.z) ? a : b;
      }
      float contact(vec3 p, vec3 n, float seed) {
        float shadow = 0.;
        float angle = seed * 6.28318;
        vec2 axis = vec2(cos(angle), sin(angle));
        vec2 radius = 0.036 * lens.xy / -p.z;
        for(int i = 0; i < SAMPLES; i++) {
          float s = (float(i)+0.85)/float(SAMPLES);
          vec2 offset = round(axis * (0.02 + s*s) * radius / texel) * texel;
          vec3 delta = positionAt(at + offset) - p;
          float dist2 = dot(delta,delta);
          float toward = (dot(n,delta)-0.0006)*inversesqrt(dist2+0.000001);
          shadow += max(0.,toward-0.095) * max(0.,1.-dist2/0.009);
          axis = mat2(-0.73737,0.67549,-0.67549,-0.73737)*axis;
        }
        return exp(-shadow * (3.4 / float(SAMPLES)));
      }
      void main() {
        vec3 p = positionAt(at);
        vec3 normal = normalize(cross(slopeAt(p, vec2(texel.x, 0.)), slopeAt(p, vec2(0., texel.y))));
        normal = normalize(normal + vec3(0., 0., max(0., .25 - normal.z)));
        vec4 sampleColor = texture2D(image, at);
        if (sampleColor.a <= 0.) { gl_FragColor = vec4(0.); return; }
        vec3 lit = sampleColor.rgb/sampleColor.a;
        float seed = hash(gl_FragCoord.xy);
        if(p.z > -clip.y + .1 && sampleColor.a > .98 && normal.z > .04) {
          float ao = contact(p,normal,seed);
          lit *= mix(vec3(0.1,0.045,0.024),vec3(1.),ao);
        }
        // Soft shoulder on the sunlit shirt and scissors. Retain cool
        // reflected light in the darks and warm highlights from the window.
        vec3 excess = max(lit - 0.68, 0.);
        lit -= excess*excess / (excess + 0.35);
        lit = max(vec3(0.), (lit - .14)*1.043 + vec3(.139,.141,.142));
        gl_FragColor = vec4(lit,sampleColor.a);
        #include <colorspace_fragment>
        gl_FragColor.rgb = clamp(gl_FragColor.rgb+(seed-.5)*.014,0.,1.)*sampleColor.a;
      }`,
  })
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), material)
  quad.frustumCulled = false
  const flat = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  return {
    /** Build the shaders side by side, without holding up the page. */
    async prepare(scene) {
      renderer.setRenderTarget(target)
      const ready = renderer.compileAsync(scene, camera)
      renderer.setRenderTarget(null)
      await Promise.all([ready, renderer.compileAsync(quad, flat)])
    },
    render(scene) {
      const { width, height } = renderer.domElement
      target.setSize(width, height)
      uniforms.texel.value.set(1 / width, 1 / height)
      const m = camera.projectionMatrix.elements
      uniforms.lens.value.set(m[0], m[5], m[8], m[9])
      renderer.setRenderTarget(target)
      renderer.render(scene, camera)
      renderer.setRenderTarget(null)
      renderer.render(quad, flat)
    },
    dispose() {
      target.dispose()
      material.dispose()
      quad.geometry.dispose()
    },
  }
}
