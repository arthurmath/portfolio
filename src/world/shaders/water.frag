precision highp float;

uniform float uOpacity;

uniform vec3 uTroughColor;
uniform vec3 uSurfaceColor;
uniform vec3 uPeakColor;

uniform float uPeakThreshold;
uniform float uPeakTransition;
uniform float uTroughThreshold;
uniform float uTroughTransition;

uniform float uFresnelScale;
uniform float uFresnelPower;
uniform float uRadius;

varying vec3 vNormal;
varying vec3 vWorldPosition;

uniform sampler2D uEnvironmentMap;

#define PI 3.14159265359

void main() {
  // Calculate vector from camera to the vertex
  vec3 viewDirection = normalize(vWorldPosition - cameraPosition);
  vec3 reflectedDirection = reflect(viewDirection, vNormal);

  // Spherical UV mapping of the reflected direction into the sky texture,
  // with the same non-linear remap applied to the sky dome geometry:
  // v' = v + v² × 1.4  so the horizon maps to texture v≈0.85 (gradient)
  // and clouds appear at moderate angles above the horizon.
  float u = 0.5 + atan(reflectedDirection.z, reflectedDirection.x) / (2.0 * PI);
  float v = 0.5 - asin(clamp(reflectedDirection.y, -1.0, 1.0)) / PI;
  v = clamp(v + v * v * 1.4, 0.0, 1.0);
  vec4 reflectionColor = texture2D(uEnvironmentMap, vec2(u, v));

  // Calculate fresnel effect
  float fresnel = uFresnelScale * pow(1.0 - clamp(dot(viewDirection, vNormal), 0.0, 1.0), uFresnelPower);

  // Calculate elevation-based color
  float elevation = vWorldPosition.y;

  // Calculate transition factors using smoothstep
  float peakFactor = smoothstep(uPeakThreshold - uPeakTransition, uPeakThreshold + uPeakTransition, elevation);
  float troughFactor = smoothstep(uTroughThreshold - uTroughTransition, uTroughThreshold + uTroughTransition, elevation);

  // Mix between trough and surface colors based on trough transition
  vec3 mixedColor1 = mix(uTroughColor, uSurfaceColor, troughFactor);

  // Mix between surface and peak colors based on peak transition 
  vec3 mixedColor2 = mix(mixedColor1, uPeakColor, peakFactor);

  // Mix the final color with the reflection color
  vec3 finalColor = mix(mixedColor2, reflectionColor.rgb, fresnel);

  // Calculate circular mask
  float distance = length(vWorldPosition.xz);
  float mask = smoothstep(uRadius, uRadius - 0.1, distance);

  if (mask < 0.01) discard;

  gl_FragColor = vec4(finalColor, uOpacity * mask);
}
