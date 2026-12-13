// Lathe UV carries the height relative to the rim. Passing the kiln
// finish in the whole-number offset leaves the packed prop data unchanged.
export const ceramicSurface = /* glsl */ `
    const float tau = 6.28318530718;
    float glazeKind = floor(vPUv.x * .5);
    float u = vPUv.x - glazeKind * 2.;
    float h = clamp(vPUv.y, 0., 1.2);
    vec2 ring = vec2(sin(tau * u),cos(tau * u));
    vec4 slip = texture2D(uNoiseTex, ring * .32 + vec2(.06, .25) * h + wp.xz * .075);
    vec4 grit = texture2D(uNoiseTex, ring * 2.03 + vec2(6.13, 8.47) * h + wp.zx * .138);
    float oxide = .54 * slip.r + .29 * nB.g + .17 * grit.a;
    c *= .62 + .68 * oxide + .38 * grit.r;
    c = mix(c, c * vec3(.77,.56,.54), .66 * smoothstep(.53,.76,slip.b));
    float wheel = h * 31. + (slip.r - .5) * .24;
    c *= 1. + cos(tau * wheel) * .040 * clamp(1. - 1.7 * fwidth(wheel), 0., 1.);
    float stain = smoothstep(.43,.67,slip.b + texture2D(uNoiseTex, ring * .89 + h * vec2(1.61, 2.59)).r * .31);
    float salt = smoothstep(.588,.682,.52 * grit.b + .22 * oxide + .10 * nA.a + .16 * stain);
    float grain = smoothstep(.54,.73,grit.a) * smoothstep(.34,.6,slip.a);
    float pore = smoothstep(.54,.78,grit.g) * smoothstep(.53,.68,texture2D(uNoiseTex, ring * 7.33 + h * vec2(16.19, 21.31)).r);
    c *= 1. - .42 * pore;
    c = mix(c, vec3(.53,.36,.216), clamp(salt * .64 + grain * .24, 0., .67));
    float rim = smoothstep(.918,.962,h + .021 * (grit.g - .5));
    float scoured = smoothstep(.56,.71,slip.b + grit.b * .2) * rim;
    c = mix(c, vec3(.53,.341,.189), scoured * .72);
    float wet = .08 + .24 * smoothstep(.42,.69,slip.a);
    if (glazeKind > 1.5) {
      // Coloured slip pools below a run of hand-drawn rim drips.
      float drip = pow(.5 + .5 * cos(tau * 19. * u), 2.2);
      float edge = .845 - drip * (.071 + .146 * slip.g) + .03 * (grit.r - .5);
      float glazed = smoothstep(edge - .014,edge + .009,h) * (1. - .64 * salt);
      vec3 slipDye = mix(vec3(.037,.091,.082),vec3(.169,.235,.182),oxide);
      c = mix(c, slipDye, glazed * .88);
      c += rim * .04 * vec3(.97,.77,.54);
      wet += glazed * .61;
    } else if (glazeKind > .5) {
      // Iron and blue-grey slip rubbed through at the shoulder and lip.
      float stroke = h + (slip.g - .5) * .015;
      float band = abs(stroke - .724);
      float rhombus = abs(fract(17.*u + .5) - .5) * 1.69 + band * 10.4;
      float line = 1. - smoothstep(.048,.13,abs(rhombus - .68));
      float rails = 1. - smoothstep(.008,.023,abs(band - .068));
      float pale = 1. - smoothstep(.042,.079,band);
      c = mix(c, vec3(.485,.319,.169), pale * (.52 + .29 * oxide));
      c = mix(c, vec3(.038,.077,.082), max(line,rails) * (1. - .72 * salt) * .74);
      wet += (line * .17 + rails * .28 + pale * .08) * (1. - salt);
    }
    vec3 reflected = reflect(-Vw,wN);
    float shine = pow(max(0.,dot(reflected,uSunDir)), mix(21.,95.,wet));
    float grazing = pow(1. - max(0.,dot(wN,Vw)), 3.);
    totalEmissiveRadiance += uSunColor * shine * (.032 + .155 * wet) * (1. - .73 * salt)
      + uSkyHorizon * (.021 + .054 * wet) * grazing;
    dustK = .31;
`;
