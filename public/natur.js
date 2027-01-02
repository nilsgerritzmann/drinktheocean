// Sand, Meer und Himmel. Am Handy mit der Hälfte der Bildzugriffe. Alle drei teilen sich ein kachelbares Rauschbild, das von drei Seiten auf die Kugel gelegt wird (keine Nähte).
import * as T from 'three';
import { LOW, WIND } from './stil.js';
const N = 256, noise = (() => { // rg = Neigung, b = Höhe, a = Lichtnetz
  let s = 3; const r = () => (s = s * 16807 % 2147483647) / 2147483647, lat = n => { const g = Float32Array.from({ length: n * n }, r), f = t => t * t * (3 - 2 * t); return (x, y) => { x *= n; y *= n; const a = Math.floor(x), b = Math.floor(y), u = f(x - a), v = f(y - b), q = (i, j) => g[(j % n + n) % n * n + (i % n + n) % n]; return (q(a, b) * (1 - u) + q(a + 1, b) * u) * (1 - v) + (q(a, b + 1) * (1 - u) + q(a + 1, b + 1) * u) * v; }; };
  const o = [lat(7), lat(13), lat(29)], p = [lat(9), lat(10)], H = new Float32Array(N * N), d = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) H[y * N + x] = o[0](x / N, y / N) * .55 + o[1](x / N, y / N) * .3 + o[2](x / N, y / N) * .15;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x, h = H[i], k = i * 4; d[k] = 128 + Math.max(-127, Math.min(127, (h - H[y * N + (x + 1) % N]) * 1500)); d[k + 1] = 128 + Math.max(-127, Math.min(127, (h - H[(y + 1) % N * N + x]) * 1500)); d[k + 2] = h * 255; d[k + 3] = 255 * Math.max(0, 1 - Math.abs(p[0](x / N, y / N) - p[1](x / N, y / N)) * 9); }
  const t = new T.DataTexture(d, N, N); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
})();
// Wolkenbild: r = bauschige Ballen, g = feine Fetzen
const puff = (() => { const N = 256, d = new Uint8Array(N * N * 4); let s = 9; const r = () => (s = s * 16807 % 2147483647) / 2147483647;
  const cells = n => { const p = Array.from({ length: n * n }, () => [r(), r()]); return (x, y) => { x *= n; y *= n; const a = Math.floor(x), b = Math.floor(y); let m = 9; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const q = p[((b + j) % n + n) % n * n + ((a + i) % n + n) % n], X = a + i + q[0] - x, Y = b + j + q[1] - y; m = Math.min(m, X * X + Y * Y); } return 1 - Math.min(1, Math.sqrt(m)); }; }, w = [5, 11, 23, 47].map(cells), big = cells(3);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x / N, v = y / N, k = (y * N + x) * 4, a = w.map(f => f(u, v)); d[k] = 255 * Math.min(1, big(u, v) * .42 + a[0] * .34 + a[1] * .16 + a[2] * .08); d[k + 1] = 255 * (a[1] * .4 + a[2] * .35 + a[3] * .25); d[k + 3] = 255; }
  const t = new T.DataTexture(d, N, N); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; })();
export const U = { uT: WIND, uR: { value: 1 }, uLevel: { value: 0 }, uSun: { value: new T.Vector3(0, 1, 0) }, uNoise: { value: noise }, uFar: { value: 0 }, uDay: { value: 1 }, uDusk: { value: 0 }, uHor: { value: new T.Color() }, uMid: { value: new T.Color() }, uZen: { value: new T.Color() } };
const TRI = `uniform float uT,uR,uLevel,uFar,uDay;uniform vec3 uHor,uZen;uniform vec3 uSun;uniform sampler2D uNoise;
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
   diffuseColor.rgb*=.86+.16*g1.w+.12*g2.w;
   ${LOW ? '' : 'float nc;vec3 cp=vW*.0065+vec3(uT*.0011,0.,uT*.0008);float cl=tri(cp,bb,nc).w;if(uFar<.5)diffuseColor.rgb*=mix(vec3(.74,.77,.84),vec3(1.03),smoothstep(.4,.56,cl));float vd=length(vW-cameraPosition);vec4 fine=vd<26.?tri(vW*1.7,bb,nc):vec4(0.,0.,0.,.5);fine.xyz*=smoothstep(26.,4.,vd);diffuseColor.rgb*=1.+(fine.w-.5)*.1*smoothstep(26.,4.,vd);float gr=0.;if(vd<13.){float g0;mat3 tw=mat3(.36,.48,-.8,-.8,.6,0.,.48,.64,.6);vec4 gg=tri(tw*vW*5.3,bb,g0)*.5+tri(vW.zxy*3.1+.37,bb,g0)*.5;gg.w=.5+(gg.w-.5)*1.5;float gk=smoothstep(13.,2.,vd);gr=gg.w-.5;fine.xyz+=gg.xyz*.5*gk;diffuseColor.rgb*=1.+gr*.2*gk;diffuseColor.rgb+=vec3(1.,.9,.7)*.5*gk*step(.83,gg.w)*step(.5,g0+.35);}'}
 float rk=0.;vec3 rd=normalize(vec3(.62,.35,.7)-nn*dot(nn,vec3(.62,.35,.7)));
   ${LOW ? '' : 'float ph=dot(vW,vec3(.62,.35,.7))*8.5+g1.w*30.+g2.w*5.;rk=cos(ph)*smoothstep(34.,5.,vd)*smoothstep(.35,.6,g1.w+.1)*(1.-uFar);diffuseColor.rgb*=1.+.1*sin(ph)*abs(rk);'}
   float bed=smoothstep(-.5,-1.6,length(vW)-uR)*smoothstep(.15,.9,hh);if(bed>0.){float cr;vec4 g4=tri(vW*.085+g1.xyz*.02,bb,cr);float ln=smoothstep(.72,.95,cr);diffuseColor.rgb*=1.-bed*(.2*ln*(1.-uFar)+.1*smoothstep(.45,.6,g4.w));diffuseColor.rgb+=bed*.1*smoothstep(.5,.7,cr)*(1.-ln)*(1.-uFar);}
   float dry=smoothstep(.02,.7,hh+(g1.w-.5)*.5);diffuseColor.rgb*=mix(vec3(.74,.67,.6),vec3(1.),dry);
   if(hh<.3&&uFar<.5){float w2=smoothstep(0.,-.35,hh);vec3 deep=mix(vec3(.13,.5,.52),vec3(.02,.13,.25),smoothstep(1.,12.,-hh));
    diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.62,.95,.95)*.6+deep*.4,w2*(.35+.65*smoothstep(0.,6.,-hh)));
    vec4 g3=tri(vW*.13+vec3(uT*.012,-uT*.009,uT*.01),bb,net);diffuseColor.rgb+=net*net*.3*w2*smoothstep(7.,.3,-hh)*vec3(.8,1.,.9);
    float wash=.05+.07*sin(uT*.9+g1.w*22.);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.95,1.,.97),.85*smoothstep(.07,.0,abs(hh-wash))*smoothstep(.3,.55,g2.w+.12));}`)
  .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\nnormal=normalize(normal+(viewMatrix*vec4(g2.xyz*.38+g1.xyz*.22${LOW ? '' : '+fine.xyz*.3+rd*rk*.3'},0.)).xyz);`)
  .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(.3,.95,max(dry,smoothstep(-.02,-.25,hh)));');
};

// ---------- Meer: Wellen, Spiegelung von Himmel und Sonne, am Ufer klar und türkis, draußen tief blau. ground = Bodenhöhe unter der Stelle
export const seaM = new T.ShaderMaterial({ transparent: true, side: T.DoubleSide, fog: true, uniforms: { ...T.UniformsUtils.clone(T.UniformsLib.fog), ...U },
  vertexShader: `attribute float ground;varying float vG;varying vec3 vW;uniform float uT,uR,uLevel;
#include <fog_pars_vertex>
varying float vS;
void main(){vec3 w=position*(uR+uLevel);float a=w.x*.42+w.y*.2+uT*1.25,c=w.z*.55-w.y*.3-uT*1.05;vS=.6*sin(a)+.4*sin(c+.7*sin(a*.5));w+=position*vS*mix(.05,.15,smoothstep(.2,3.,uLevel-ground));vW=w;vG=ground;vec4 mvPosition=viewMatrix*vec4(w,1.);gl_Position=projectionMatrix*mvPosition;
#include <fog_vertex>
}`,
  fragmentShader: `varying float vG,vS;varying vec3 vW;uniform vec3 uMid;
${TRI}
#include <fog_pars_fragment>
#ifndef USE_FOG
const vec3 fogColor=vec3(0.);const float fogNear=1.,fogFar=2.;
#endif
void main(){
 vec3 n=normalize(vW),b=blend3(n),ry=normalize(vW-cameraPosition);float d=max(0.,uLevel-vG),view=length(vW-cameraPosition),net,net2;
 vec3 k=mix(vec3(.08,.74,.66),vec3(.0,.5,.62),smoothstep(0.,.9,d));k=mix(k,vec3(.0,.2,.47),smoothstep(.7,4.5,d));k=mix(k,vec3(.003,.06,.24),smoothstep(6.,19.,d));
 float foam=0.;vec4 A=tri(vW*.052+vec3(uT*.011,uT*.008,-uT*.009),b,net),B=${LOW ? 'A.yzxw;net2=net' : 'tri(vW*.17-vec3(uT*.021,-uT*.016,uT*.019),b,net2)'};
 float amp=mix(.5*exp(-view*.02)+.07,.12,uFar);vec3 N=normalize(n+(A.xyz*.55+B.xyz)*amp);
 if(!gl_FrontFacing){vec3 M=normalize(n+(A.xyz*.5+B.xyz)*.22);float c=dot(ry,M),win=smoothstep(.56,.74,c);vec3 w=mix(fogColor*1.15+vec3(.05,.16,.15)*(A.w+net2*.8)*uDay,uHor*.55+uZen*.5+vec3(1.,.95,.8)*pow(max(dot(ry,normalize(uSun+(A.xyz+B.xyz)*.35)),0.),60.)*1.6*uDay,win);float ff=smoothstep(fogNear,fogFar*1.1,view);gl_FragColor=vec4(mix(w,fogColor,ff),.97);
 #include <colorspace_fragment>
 return;}
 k*=.74+.5*(A.w*.5+B.w*.5)+.14*vS*(1.-uFar);float day=mix(.3+.7*uDay,.16+.94*smoothstep(-.1,.5,dot(n,uSun)),uFar);
 float fr=.02+.42*pow(1.-clamp(dot(N,-ry),0.,1.),4.);vec3 rf=reflect(ry,N);float up=abs(dot(rf,n));
 k=mix(k,mix(mix(uHor,uMid,.6),uZen*1.2,smoothstep(.02,.5,up))/max(.3,mix(1.,.3+.7*uDay,1.-uFar)),fr*smoothstep(0.,.8,d)*mix(1.,.55,uFar));
 float sp=max(dot(rf,uSun),0.);k=k*day+vec3(1.,.88,.62)*mix(smoothstep(-.1,.1,dot(n,uSun)),1.,uFar)*(pow(sp,240.)*2.6+pow(sp,20.)*.12);
 if(uFar<.5){float near=smoothstep(60.,12.,view);
  float band=sin(d*8.5+uT*1.3+A.w*16.),sh=smoothstep(.55,.95,band)*smoothstep(1.05,.12,d)*smoothstep(.45,.62,B.w+.06);
  float cap=smoothstep(.5,.95,vS+(A.w-.5)*1.3)*smoothstep(.45,.85,net2)*smoothstep(1.,3.,d);
  foam=clamp(sh*.7+cap*.7,0.,1.);k=mix(k,vec3(.93,1.,.99)*mix(.35,1.,uDay),foam);
  ${LOW ? '' : 'if(near>0.){float n3;vec4 S=tri(vW*.75+vec3(uT*.05,-uT*.04,uT*.045),b,n3);k+=vec3(1.,.95,.8)*near*uDay*smoothstep(.55,.95,dot(normalize(rf+S.xyz*.55),uSun))*pow(S.w,6.)*5.;}'}}
 float al=max(max(mix(.3,.97,smoothstep(0.,1.3,d)),fr),foam*.95);if(uFar>.5)al=mix(.75,.98,smoothstep(0.,3.,d));
 gl_FragColor=vec4(k,al);
 #include <colorspace_fragment>
 #include <fog_fragment>
}` });
Object.assign(seaM.uniforms, U);

// ---------- Himmel über dem Spieler, mit Sonnenschein
export const HORIZON = '#bfe3ec';
export const dome = new T.Mesh(new T.SphereGeometry(1400, 24, 16), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, depthTest: false, uniforms: { env: { value: 0 }, uPuff: { value: puff }, uT: WIND, uUp: { value: new T.Vector3(0, 1, 0) }, uSun: U.uSun, h: U.uHor, m: U.uMid, z: U.uZen, uDusk: U.uDusk, uDay: U.uDay },
  vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `varying vec3 d;uniform vec3 uUp,uSun,h,m,z;uniform float env,uDusk,uDay,uT;uniform sampler2D uPuff;
float puffs(vec2 p,float k){vec2 w=vec2(uT*.0012,uT*.0007);float b=texture2D(uPuff,p*.085+w).r,f=texture2D(uPuff,p*.33+w*1.6).g;return b-mix(.56,.93,k*k)-(1.-k*.4)*smoothstep(.12,.0,k)*.12+(f-.5)*.2;}
// Haufenwolken: kurzer Strahl durch eine Wolkenschicht, von der Sonne beleuchtet, unten schattig
vec4 clouds(vec3 n,float y){float q=y+.17;if(q<.02)return vec4(0.);vec3 ex=normalize(cross(vec3(.31,.2,.93),uUp)),ez=cross(uUp,ex);vec2 dir=vec2(dot(n,ex),dot(n,ez))/q,s=vec2(dot(uSun,ex),dot(uSun,ez));float a=0.,lit=0.,j=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))));
 const int C=${LOW ? 4 : 11};for(int i=0;i<C;i++){float k=(float(i)+j)/float(C);vec2 p=dir*(1.+k*.42);float e=puffs(p,k);if(e>0.){float o=min(1.,e*${LOW ? '9.' : '6.'}),sh=puffs(p+s*.34,min(1.,k+.22));float l=exp(-max(0.,sh)*7.)*(.35+.65*k)+.12;lit+=(1.-a)*o*l;a+=(1.-a)*o;}if(a>.97)break;}
 if(a<.005)return vec4(0.);lit/=a;float rim=pow(max(dot(n,uSun),0.),8.);vec3 c=mix(mix(vec3(.5,.62,.8),h,.25),vec3(1.16,1.1,1.)+rim*.5,smoothstep(.1,.85,lit));c=mix(c,c*vec3(1.1,.66,.52),uDusk*.75)*(.12+.88*uDay);return vec4(c,a*smoothstep(.03,.2,q));}
void main(){vec3 n=normalize(d);float y=dot(n,uUp),s=max(0.,dot(n,uSun));vec3 k=mix(h,m,smoothstep(-.04,.2,y));k=mix(k,z,smoothstep(.12,.8,y));k=mix(k,mix(vec3(1.,.36,.13),vec3(.85,.3,.42),smoothstep(0.,.35,y)),uDusk*(.25+.6*pow(s,3.))*smoothstep(.55,-.05,y));if(env>.5)k=mix(k,vec3(.62,.47,.27),smoothstep(.02,-.2,y));vec4 cl=clouds(n,y);cl.a*=step(env,.5)+.7*step(.5,env);k=mix(k,mix(h,cl.rgb,smoothstep(-.12,.3,y)*.75+.25),cl.a);k+=(1.-cl.a*.85)*vec3(1.,.85,.55)*(pow(s,1600.)*6.+pow(s,24.)*.16)*(.25+.75*uDay)*smoothstep(-.25,-.1,dot(uSun,uUp));float mo=dot(n,-uSun);k+=(1.-uDay)*(1.-env)*(vec3(.95,.97,1.)*1.3*smoothstep(.9989,.9993,mo)+vec3(.25,.35,.55)*pow(max(mo,0.),60.)*.5);gl_FragColor=vec4(k,1.);
#include <colorspace_fragment>
}` })); dome.renderOrder = -10; dome.frustumCulled = false;

// Himmel und Sand als Umgebungslicht, einmal fotografiert. Wird mit dem Spieler um die Kugel gedreht
export function skyLight(R, sun) { const s = new T.Scene(), d = dome.clone(), m = dome.material.clone(); m.uniforms.env.value = 1; m.uniforms.uSun = { value: sun }; d.material = m; d.scale.setScalar(.05); s.add(d); const g = new T.PMREMGenerator(R), t = g.fromScene(s, .03, .1, 200).texture; g.dispose(); m.dispose(); return t; }
// Wolken: Ränder laufen weich aus
export const cloudM = new T.MeshStandardMaterial({ color: '#ffffff', emissive: '#c9e4f2', emissiveIntensity: .55, roughness: 1, fog: false, transparent: !LOW, depthWrite: LOW, envMapIntensity: .4 });
if (!LOW) cloudM.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'float rim=abs(dot(normalize(vNormal),normalize(vViewPosition)));diffuseColor.a=smoothstep(.05,.75,rim)*.9;\n#include <opaque_fragment>'); };

// Tageszeit: e = Höhe der Sonne über dem Standort (-1 bis 1). Liefert { day, dusk } und stellt die Himmelsfarben ein
const C3 = (...l) => l.map(c => new T.Color(c)), DAY = C3(HORIZON, '#6db8e6', '#1c6fc0'), NIGHT = C3('#27466b', '#152c50', '#0b1a38'), sm = T.MathUtils.smoothstep;
export function daytime(e) { const day = sm(e, -.14, .22), dusk = Math.exp(-(((e - .03) / .17) ** 2)); [U.uHor, U.uMid, U.uZen].forEach((u, i) => u.value.copy(NIGHT[i]).lerp(DAY[i], day)); U.uHor.value.lerp(WARMTH, dusk * .35); U.uDay.value = day; U.uDusk.value = dusk; return { day, dusk }; }
const WARMTH = new T.Color('#f2a277'); daytime(1);

// Unter Wasser: je tiefer, desto dunkler und enger. Liefert die Farbe der Ferne
const SHALLOW = new T.Color('#2aa7b5'), ABYSS = new T.Color('#05304f'); export const murkColor = (deep, out) => out.copy(SHALLOW).lerp(ABYSS, Math.min(1, deep / 15)).multiplyScalar(.25 + .75 * U.uDay.value);
