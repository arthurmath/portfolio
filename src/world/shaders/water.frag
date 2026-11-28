precision highp float;

uniform float uTime;
uniform float uOpacity;

// Editor-exposed colours:
//   trough  = deep, open-sea colour
//   surface = shallow lagoon colour near the shore
//   peak    = foam / wave-crest colour
uniform vec3 uTroughColor;
uniform vec3 uSurfaceColor;
uniform vec3 uPeakColor;

uniform float uPeakThreshold;
uniform float uPeakTransition;
uniform float uTroughThreshold;
uniform float uTroughTransition;

// Schlick fresnel: uFresnelPower is the exponent (5 = physical),
// uFresnelScale scales the reflected amount.
uniform float uFresnelScale;
uniform float uFresnelPower;
uniform float uRadius;
uniform vec3 uHorizonColor;

uniform vec3 uSunDirection;
uniform vec3 uSunColor;

// Signed distance to the shoreline (world units, > 0 over water).
uniform sampler2D uShoreMap;
uniform float uShoreMapExtent;
uniform float uHasShoreMap;
uniform float uShallowDistance;

uniform vec3 uUnderwaterColor;
uniform float uUnderwaterFogDensity;

uniform samplerCube uEnvironmentMap;

varying vec3 vNormal;
varying vec3 vWorldPosition;

// Tileable ripple texture (see Water.createRippleTexture):
// RG = slope of a small-wave height field, B/A = two foam noise fields.
uniform sampler2D uRippleMap;

// Capillary ripples the vertex grid is too coarse to carry: two scrolling
// layers of a precomputed slope map (cheap, and mipmapped so it never sparkles).
vec2 rippleSlope(vec2 p) {
  vec2 a = texture2D(uRippleMap, p * 0.11 + vec2(uTime * 0.013, uTime * 0.008)).rg * 2.0 - 1.0;
  vec2 b = texture2D(uRippleMap, p * 0.29 - vec2(uTime * 0.010, -uTime * 0.015)).rg * 2.0 - 1.0;
  return (a + b * 0.6) * 0.1;
}

float shoreDistance(vec2 xz) {
  if (uHasShoreMap < 0.5) return 1000.0;
  vec2 uv = xz / uShoreMapExtent + 0.5;
  return texture2D(uShoreMap, uv).r;
}

void main() {
  vec3 toCamera = cameraPosition - vWorldPosition;
  float camDist = length(toCamera);
  vec3 V = toCamera / camDist;
  vec3 viewDirection = -V;

  // Fade the fine ripples out with distance to avoid shimmering/aliasing.
  float detail = 1.0 - smoothstep(8.0, 45.0, camDist);
  vec2 slope = rippleSlope(vWorldPosition.xz) * detail;
  vec3 N = normalize(vNormal + vec3(-slope.x, 0.0, -slope.y));
  // Far away, sub-pixel waves average out: flatten normals to kill horizon sparkle.
  N = normalize(mix(N, vec3(0.0, 1.0, 0.0), smoothstep(20.0, 55.0, camDist) * 0.7));

  float elevation = vWorldPosition.y;
  float dist = length(vWorldPosition.xz);
  vec3 L = normalize(uSunDirection);

  vec3 finalColor;

  if (cameraPosition.y >= elevation) {
    // ── Seen from above ────────────────────────────────────────────────────
    float shore = shoreDistance(vWorldPosition.xz);

    // Water colour by depth: lagoon turquoise near the island → deep blue.
    float depth = smoothstep(0.0, uShallowDistance, shore);
    vec3 body = mix(uSurfaceColor, uTroughColor, depth);
    // Grazing views look through more water → darker.
    body = mix(body, uTroughColor * 0.8, (1.0 - abs(dot(N, V))) * 0.35);
    // Troughs a touch darker, crests lit through (subsurface scattering).
    float troughFactor = smoothstep(uTroughThreshold - uTroughTransition, uTroughThreshold + uTroughTransition, elevation);
    body *= mix(0.85, 1.0, troughFactor);
    float crest = smoothstep(uPeakThreshold - uPeakTransition, uPeakThreshold + uPeakTransition, elevation);
    float sss = pow(max(dot(V, -L), 0.0), 3.0) * 0.4 + 0.25;
    body += uSurfaceColor * crest * sss * 0.5;
    // Sky + sun irradiance on the water body.
    body *= 0.55 + 0.45 * max(dot(N, L), 0.0);

    // Reflection of sky/island from the mirrored cube camera. Never let the
    // reflected ray dip below the horizon (that would sample the background).
    vec3 R = reflect(viewDirection, N);
    R.y = max(R.y, 0.02);
    vec3 reflection = textureCube(uEnvironmentMap, normalize(R)).rgb;

    float cosTheta = clamp(dot(N, V), 0.0, 1.0);
    float F0 = 0.02;
    float fresnel = F0 + (1.0 - F0) * pow(1.0 - cosTheta, max(uFresnelPower, 0.1));
    fresnel = clamp(fresnel * uFresnelScale, 0.0, 1.0);

    finalColor = mix(body, reflection, fresnel);

    // Sun glints: a tight hot core plus a broader sheen.
    vec3 H = normalize(L + V);
    float NdotH = max(dot(N, H), 0.0);
    float spec = pow(NdotH, 900.0) * 8.0 + pow(NdotH, 120.0) * 0.6;
    finalColor += uSunColor * spec * fresnel * 6.0 * detail + uSunColor * pow(NdotH, 120.0) * 0.08;

    // Foam: a broken line where the water meets the beach plus waves of foam
    // rolling in towards the shore.
    float n = smoothstep(0.25, 0.75, texture2D(uRippleMap, vWorldPosition.xz * 0.21 + uTime * 0.02).b);
    float n2 = smoothstep(0.25, 0.75, texture2D(uRippleMap, vWorldPosition.xz * 0.23 - uTime * 0.025).a);
    float edgeFoam = 1.0 - smoothstep(0.0, 0.35 + n * 0.35, shore);
    float wave = sin(shore * 5.0 + uTime * 1.6 + n * 3.0) * 0.5 + 0.5;
    float waveFoam = smoothstep(0.82, 0.97, wave) * (1.0 - smoothstep(0.3, 1.8, shore));
    // Sparse whitecaps on the highest crests only, faded with distance (aliasing).
    float crestFoam = crest * smoothstep(0.9, 1.0, n2) * 0.2 * detail;
    float foam = clamp(max(edgeFoam, waveFoam * smoothstep(0.3, 0.7, n2)) + crestFoam, 0.0, 1.0);
    foam *= smoothstep(0.25, 0.6, n2 + edgeFoam * 0.5);
    vec3 foamColor = uPeakColor * (0.75 + 0.35 * max(dot(N, L), 0.0));
    finalColor = mix(finalColor, foamColor, foam * 0.9);

    // Fade into the sky at the edge of the disc (aerial perspective).
    float colorFade = smoothstep(uRadius * 0.55, uRadius, dist);
    finalColor = mix(finalColor, uHorizonColor, colorFade);
  } else {
    // ── Seen from below (camera underwater) ────────────────────────────────
    // Snell's window: rays steeper than the critical angle (~48.6°) refract out
    // and show the bright world above; shallower ones are totally reflected.
    vec3 I = viewDirection; // pointing up towards the surface
    float cosI = dot(I, N);
    float window = smoothstep(0.62, 0.74, cosI);
    vec3 T = refract(I, -N, 1.33);
    vec3 above = textureCube(uEnvironmentMap, normalize(T + vec3(0.0, 0.001, 0.0))).rgb;
    above = mix(above, uUnderwaterColor * 2.2, 0.35); // seen through a few metres of water
    vec3 tir = uUnderwaterColor * (0.9 + 0.4 * max(cosI, 0.0));
    finalColor = mix(tir, above, window);
    // Rippling caustic-like highlights.
    finalColor += uSurfaceColor * pow(max(dot(N, vec3(0.0, 1.0, 0.0)), 0.0), 60.0) * 0.15;

    float fog = 1.0 - exp(-pow(camDist * uUnderwaterFogDensity, 2.0));
    finalColor = mix(finalColor, uUnderwaterColor, fog);
  }

  // Soft opacity fade over the outer 25% of the disc radius.
  float mask = smoothstep(uRadius, uRadius * 0.75, dist);
  if (mask < 0.01) discard;

  gl_FragColor = vec4(finalColor, uOpacity * mask);

  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
