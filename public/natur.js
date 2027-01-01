// Sand, Meer und Himmel. Am Handy mit der Hälfte der Bildzugriffe. Alle drei teilen sich ein kachelbares Rauschbild, das von drei Seiten auf die Kugel gelegt wird (keine Nähte).
import * as T from 'three';
import { LOW } from './stil.js';
const N = 256, noise = (() => { // rg = Neigung, b = Höhe, a = Lichtnetz
  let s = 3; const r = () => (s = s * 16807 % 2147483647) / 2147483647, lat = n => { const g = Float32Array.from({ length: n * n }, r), f = t => t * t * (3 - 2 * t); return (x, y) => { x *= n; y *= n; const a = Math.floor(x), b = Math.floor(y), u = f(x - a), v = f(y - b), q = (i, j) => g[(j % n + n) % n * n + (i % n + n) % n]; return (q(a, b) * (1 - u) + q(a + 1, b) * u) * (1 - v) + (q(a, b + 1) * (1 - u) + q(a + 1, b + 1) * u) * v; }; };
  const o = [lat(7), lat(13), lat(29)], p = [lat(9), lat(10)], H = new Float32Array(N * N), d = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) H[y * N + x] = o[0](x / N, y / N) * .55 + o[1](x / N, y / N) * .3 + o[2](x / N, y / N) * .15;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x, h = H[i], k = i * 4; d[k] = 128 + Math.max(-127, Math.min(127, (h - H[y * N + (x + 1) % N]) * 1500)); d[k + 1] = 128 + Math.max(-127, Math.min(127, (h - H[(y + 1) % N * N + x]) * 1500)); d[k + 2] = h * 255; d[k + 3] = 255 * Math.max(0, 1 - Math.abs(p[0](x / N, y / N) - p[1](x / N, y / N)) * 9); }
  const t = new T.DataTexture(d, N, N); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
})();
export const U = { uT: { value: 0 }, uR: { value: 1 }, uLevel: { value: 0 }, uSun: { value: new T.Vector3(0, 1, 0) }, uNoise: { value: noise }, uFar: { value: 0 } };
const TRI = `uniform float uT,uR,uLevel,uFar;uniform vec3 uSun;uniform sampler2D uNoise;
// xyz = Neigung in der Welt, w = Höhe
vec4 tri(vec3 p,vec3 b,out float net){vec4 x=texture2D(uNoise,p.yz),y=texture2D(uNoise,p.xz),z=texture2D(uNoise,p.xy);net=x.a*b.x+y.a*b.y+z.a*b.z;vec2 X=x.xy*2.-1.,Y=y.xy*2.-1.,Z=z.xy*2.-1.;return vec4(Y.x*b.y+Z.x*b.z,X.x*b.x+Z.y*b.z,X.y*b.x+Y.y*b.y,x.b*b.x+y.b*b.y+z.b*b.z);}
vec3 blend3(vec3 n){vec3 b=pow(abs(n),vec3(4.));return b/(b.x+b.y+b.z);}
`;

// ---------- Boden: nasser Saum und Schaum genau an der Wasserlinie, unter Wasser blauer und mit Lichtnetz
export const landM = LOW ? new T.MeshLambertMaterial({ vertexColors: true }) : new T.MeshStandardMaterial({ vertexColors: true, roughness: .95 });
landM.onBeforeCompile = s => {
  Object.assign(s.uniforms, U); s.vertexShader = 'varying vec3 vW;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=position;');
  s.fragmentShader = 'varying vec3 vW;\n' + TRI + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
   vec3 nn=normalize(vW),bb=blend3(nn);float net,net2,hh=length(vW)-uR-uLevel;vec4 g1=tri(vW*.045,bb,net),g2=${LOW ? 'g1;net2=net' : 'tri(vW*.31,bb,net2)'};
   diffuseColor.rgb*=.8+.24*g1.w+.2*g2.w;
   float dry=smoothstep(.02,.7,hh+(g1.w-.5)*.5);diffuseColor.rgb*=mix(vec3(.74,.67,.6),vec3(1.),dry);
   if(hh<.3&&uFar<.5){float w2=smoothstep(0.,-.35,hh);vec3 deep=mix(vec3(.13,.5,.52),vec3(.02,.13,.25),smoothstep(1.,12.,-hh));
    diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.62,.95,.95)*.6+deep*.4,w2*(.35+.65*smoothstep(0.,6.,-hh)));
    vec4 g3=tri(vW*.13+vec3(uT*.012,-uT*.009,uT*.01),bb,net);diffuseColor.rgb+=net*net*.3*w2*smoothstep(7.,.3,-hh)*vec3(.8,1.,.9);
    float wash=.05+.07*sin(uT*.9+g1.w*22.);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.95,1.,.97),.85*smoothstep(.07,.0,abs(hh-wash))*smoothstep(.3,.55,g2.w+.12));}`)
  .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=normalize(normal+(viewMatrix*vec4(g2.xyz*.38+g1.xyz*.22,0.)).xyz);');
};

// ---------- Meer: Wellen, Spiegelung von Himmel und Sonne, am Ufer klar und türkis, draußen tief blau. ground = Bodenhöhe unter der Stelle
export const seaM = new T.ShaderMaterial({ transparent: true, side: T.DoubleSide, fog: true, uniforms: { ...T.UniformsUtils.clone(T.UniformsLib.fog), ...U },
  vertexShader: `attribute float ground;varying float vG;varying vec3 vW;uniform float uT,uR,uLevel;
#include <fog_pars_vertex>
void main(){vec3 w=position*(uR+uLevel);w+=position*(.055*sin(w.x*.6+uT*1.4)+.055*sin(w.z*.7-uT*1.1+w.y*.5));vW=w;vG=ground;vec4 mvPosition=viewMatrix*vec4(w,1.);gl_Position=projectionMatrix*mvPosition;
#include <fog_vertex>
}`,
  fragmentShader: `varying float vG;varying vec3 vW;
${TRI}
#include <fog_pars_fragment>
void main(){
 vec3 n=normalize(vW),b=blend3(n),ry=normalize(vW-cameraPosition);float d=max(0.,uLevel-vG),view=length(vW-cameraPosition),net,net2;
 vec3 k=mix(vec3(.27,.78,.66),vec3(.03,.42,.5),smoothstep(0.,4.,d));k=mix(k,vec3(.008,.13,.3),smoothstep(3.,17.,d));
 if(!gl_FrontFacing){gl_FragColor=vec4(k*.9+.05,.55);
 #include <colorspace_fragment>
 return;}
 vec4 A=tri(vW*.052+vec3(uT*.011,uT*.008,-uT*.009),b,net),B=${LOW ? 'A.yzxw;net2=net' : 'tri(vW*.17-vec3(uT*.021,-uT*.016,uT*.019),b,net2)'};
 float amp=mix(.5*exp(-view*.02)+.07,.12,uFar);vec3 N=normalize(n+(A.xyz*.55+B.xyz)*amp);
 k*=.82+.38*(A.w*.5+B.w*.5);float day=mix(1.,.3+.8*max(0.,dot(n,uSun)),uFar);
 float fr=.03+.6*pow(1.-clamp(dot(N,-ry),0.,1.),4.);vec3 rf=reflect(ry,N);float up=abs(dot(rf,n));
 k=mix(k,mix(vec3(.6,.82,.86),vec3(.09,.38,.72),smoothstep(.04,.7,up)),fr*smoothstep(0.,.8,d)*mix(1.,.55,uFar));
 float sp=max(dot(rf,uSun),0.);k=k*day+vec3(1.,.88,.62)*(pow(sp,240.)*1.1+pow(sp,20.)*.1);
 float al=max(mix(.42,.95,smoothstep(0.,3.6,d)),fr);if(uFar>.5)al=mix(.75,.98,smoothstep(0.,3.,d));
 gl_FragColor=vec4(k,al);
 #include <colorspace_fragment>
 #include <fog_fragment>
}` });
Object.assign(seaM.uniforms, U);

// ---------- Himmel über dem Spieler, mit Sonnenschein
export const HORIZON = '#cfe9ea';
export const dome = new T.Mesh(new T.SphereGeometry(1400, 24, 16), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, depthTest: false, uniforms: { uUp: { value: new T.Vector3(0, 1, 0) }, uSun: U.uSun, h: { value: new T.Color(HORIZON) }, m: { value: new T.Color('#7cc4ea') }, z: { value: new T.Color('#2b86cf') } },
  vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `varying vec3 d;uniform vec3 uUp,uSun,h,m,z;void main(){vec3 n=normalize(d);float y=dot(n,uUp),s=max(0.,dot(n,uSun));vec3 k=mix(h,m,smoothstep(-.02,.28,y));k=mix(k,z,smoothstep(.2,.95,y));k+=vec3(1.,.85,.55)*(pow(s,700.)*2.+pow(s,24.)*.16);gl_FragColor=vec4(k,1.);
#include <colorspace_fragment>
}` })); dome.renderOrder = -10; dome.frustumCulled = false;
