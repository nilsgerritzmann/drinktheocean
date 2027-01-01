// Nachbearbeitung: Schatten in Ecken, Sonnenstrahlen, weiches Leuchten, Bewegungsunschärfe beim Umsehen, Farbabstimmung.
// Das Bild wird mit voller Helligkeit in einen Zwischenspeicher gezeichnet und zum Schluss zusammengesetzt. Am Handy läuft davon nichts.
import * as T from 'three';
const quad = new T.Mesh(new T.PlaneGeometry(2, 2)), flat = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); quad.frustumCulled = false; const stage = new T.Scene(); stage.add(quad);
const VS = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}', HEAD = 'varying vec2 v;uniform float zn,zf;float far(float d){return zn*zf/(zf-d*(zf-zn));}';
const zn = { value: .05 }, zf = { value: 3000 }, pass = (fs, u) => new T.ShaderMaterial({ vertexShader: VS, fragmentShader: HEAD + fs, uniforms: { zn, zf, ...Object.fromEntries(Object.entries(u).map(([k, x]) => [k, { value: x }])) }, depthTest: false, depthWrite: false });
const AO = pass(`uniform sampler2D tD;uniform vec2 px,pr;
vec3 at(vec2 u){float z=far(texture2D(tD,u).x);return vec3((u*2.-1.)*pr*z,-z);}
void main(){vec3 p=at(v);if(-p.z>60.||-p.z<1.1){gl_FragColor=vec4(1.);return;}
 vec3 a=at(v+vec2(px.x,0.))-p,b=p-at(v-vec2(px.x,0.)),c=at(v+vec2(0.,px.y))-p,d=p-at(v-vec2(0.,px.y));vec3 n=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(d.z)?c:d));
 float R=.55,o=0.,j=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))*6.283,s=min(R/(-p.z*pr.y)*.5,.12);
 for(int i=0;i<12;i++){float k=(float(i)+.6)/12.,g=j+float(i)*2.4;vec3 q=at(v+vec2(cos(g)*pr.y/pr.x,sin(g))*s*k)-p;float l=length(q);o+=max(0.,dot(q,n)/(l+.001)-.12)*smoothstep(R*1.6,R*.3,l);}
 gl_FragColor=vec4(clamp(1.-o/12.*2.1,0.,1.));}`, { tD: null, px: new T.Vector2(), pr: new T.Vector2() });
const SOFT = pass(`uniform sampler2D tA,tD;uniform vec2 px;void main(){float z=far(texture2D(tD,v).x),s=0.,w=0.;for(int x=-2;x<2;x++)for(int y=-2;y<2;y++){vec2 u=v+(vec2(x,y)+.5)*px;float k=1./(1.+abs(far(texture2D(tD,u).x)-z)*6.);s+=texture2D(tA,u).x*k;w+=k;}gl_FragColor=vec4(s/w);}`, { tA: null, tD: null, px: new T.Vector2() });
const BRIGHT = pass(`uniform sampler2D tC;uniform vec2 px;void main(){vec3 c=vec3(0.);for(int x=0;x<2;x++)for(int y=0;y<2;y++)c+=min(texture2D(tC,v+(vec2(x,y)*2.-1.)*px).rgb,vec3(6.));c*=.25;float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*smoothstep(.82,1.7,l),1.);}`, { tC: null, px: new T.Vector2() });
const BLUR = pass(`uniform sampler2D tC;uniform vec2 dir;void main(){vec3 c=texture2D(tC,v).rgb*.227;c+=(texture2D(tC,v+dir*1.385).rgb+texture2D(tC,v-dir*1.385).rgb)*.316+(texture2D(tC,v+dir*3.231).rgb+texture2D(tC,v-dir*3.231).rgb)*.0703;gl_FragColor=vec4(c,1.);}`, { tC: null, dir: new T.Vector2() });
const RAYS = pass(`uniform sampler2D tD;uniform vec2 sun;uniform float asp;void main(){vec2 d=(sun-v)/20.,u=v+d*fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))));float s=0.,k=1.;for(int i=0;i<20;i++){vec2 r=(u-sun)*vec2(asp,1.);if(u.x>0.&&u.x<1.&&u.y>0.&&u.y<1.)s+=step(.99999,texture2D(tD,u).x)*k*exp(-dot(r,r)*5.);k*=.96;u+=d;}gl_FragColor=vec4(s/20.);}`, { tD: null, sun: new T.Vector2(), asp: 1 });
const LAST = pass(`uniform sampler2D tC,tD,tA,tB,tW,tR;uniform mat4 back;uniform vec2 sun;uniform float shut,rays,ao,time,wet,sec;uniform mat4 inv;uniform vec3 up,eye;uniform vec3 tint;
vec3 neutral(vec3 c){float x=min(c.r,min(c.g,c.b)),o=x<.08?x-6.25*x*x:.04;c-=o;float p=max(c.r,max(c.g,c.b));if(p<.76)return c;float d=.24,n=1.-d*d/(p+d-.76);c*=n/p;return mix(c,vec3(n),1.-1./(.15*(p-n)+1.));}
void main(){vec2 v=v;if(wet>0.)v=clamp(v+vec2(sin(v.y*17.+sec*1.9),cos(v.x*14.+sec*1.6))*.0022*wet,0.,1.);float d=texture2D(tD,v).x;vec3 c=texture2D(tC,v).rgb;
 if(shut>0.&&far(d)>1.15){vec4 p=back*vec4(vec3(v,d)*2.-1.,1.);vec2 m=(v-(p.xy/p.w*.5+.5))*shut;float l=length(m);if(l>.0008){m*=min(1.,.045/l);float j=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))-.5,w=1.;for(int i=0;i<10;i++){vec2 u=clamp(v+m*((float(i)+.5+j)/10.-.5),.001,.999);if(far(texture2D(tD,u).x)>1.15){c+=texture2D(tC,u).rgb;w++;}}c/=w;}}
 if(ao>0.){float a=texture2D(tA,v).x;c*=mix(vec3(1.),mix(vec3(.3,.22,.24),vec3(1.),a),ao);}
 c+=texture2D(tB,v).rgb*.34+texture2D(tW,v).rgb*.3;c+=vec3(1.,.83,.52)*texture2D(tR,v).x*rays;
 if(wet>0.){vec4 w=inv*vec4(v*2.-1.,1.,1.);vec3 r=normalize(w.xyz/w.w-eye),x=normalize(cross(up,vec3(.31,.2,.93))),y=cross(up,x);float a=atan(dot(r,y),dot(r,x)),h=dot(r,up),s=sin(a*9.+sec*.35)*sin(a*17.-sec*.5+1.)*.5+.5;c+=tint*pow(s,3.)*smoothstep(-.5,.6,h)*(1.-smoothstep(.55,.8,h))*.3*wet;}
 c=neutral(c*1.04);float l=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(l),c,1.1);c=mix(c,c*c*(3.-2.*c),.16);c*=mix(vec3(.97,.985,1.03),vec3(1.02,1.,.97),smoothstep(.1,.7,l));
 vec2 q=v-.5;c*=1.-dot(q,q)*.34;c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.99,78.23))+time)*43758.5)-.5)/255.;gl_FragColor=vec4(max(c,0.),1.);
 #include <colorspace_fragment>
}`, { tC: null, tD: null, tA: null, tB: null, tW: null, tR: null, back: new T.Matrix4(), sun: new T.Vector2(), shut: 0, rays: 0, ao: 0, time: 0, wet: 0, sec: 0, inv: new T.Matrix4(), up: new T.Vector3(), eye: new T.Vector3(), tint: new T.Color() });
let rt, a1, a2, b1, b2, w1, w2, ry, W = 0, H = 0; const size = new T.Vector2(), VP = new T.Matrix4(), old = new T.Matrix4(), s = new T.Vector3(), fw = new T.Vector3(); let seen = false;
const target = (w, h, type = T.HalfFloatType, o = {}) => new T.WebGLRenderTarget(Math.max(1, w | 0), Math.max(1, h | 0), { type, depthBuffer: false, ...o });
export function free() { for (const r of [rt, a1, a2, b1, b2, w1, w2, ry]) { r?.depthTexture?.dispose(); r?.dispose(); } W = H = 0; seen = false; }
function fit(R) { R.getDrawingBufferSize(size); if (size.x === W && size.y === H) return; free(); W = size.x; H = size.y; rt = target(W, H, T.HalfFloatType, { depthBuffer: true, samples: 4 }); rt.depthTexture = new T.DepthTexture(W, H, T.UnsignedIntType); a1 = target(W / 2, H / 2, T.UnsignedByteType); a2 = target(W / 2, H / 2, T.UnsignedByteType); b1 = target(W / 4, H / 4); b2 = target(W / 4, H / 4); w1 = target(W / 12, H / 12); w2 = target(W / 12, H / 12); ry = target(W / 4, H / 4, T.UnsignedByteType); }
// o: blur = Bewegungsunschärfe 0 bis 1, rich = Ecken und Strahlen, near = am Boden (nicht im Weltall), sun = Richtung zur Sonne, dt
export function paint(R, scene, cam, o) {
  fit(R); const run = (m, to, u) => { for (const k in u) { const x = m.uniforms[k]; if (x.value?.copy && !u[k].isTexture) x.value.copy(u[k]); else x.value = u[k]; } quad.material = m; R.setRenderTarget(to); R.render(stage, flat); }, v = (x, y) => new T.Vector2(x, y);
  R.info.autoReset = false; R.info.reset(); R.setRenderTarget(rt); R.render(scene, cam); const shadow = R.shadowMap.autoUpdate; R.shadowMap.autoUpdate = false; zn.value = cam.near; zf.value = cam.far; const C = rt.texture, D = rt.depthTexture, rich = o.rich && o.near;
  if (rich) { const ty = Math.tan(cam.fov * Math.PI / 360); run(AO, a1, { tD: D, px: v(2 / W, 2 / H), pr: v(ty * cam.aspect, ty) }); run(SOFT, a2, { tA: a1.texture, tD: D, px: v(2 / W, 2 / H) }); }
  run(BRIGHT, b1, { tC: C, px: v(1 / W, 1 / H) }); run(BLUR, b2, { tC: b1.texture, dir: v(4 / W, 0) }); run(BLUR, b1, { tC: b2.texture, dir: v(0, 4 / H) }); run(BLUR, w1, { tC: b1.texture, dir: v(12 / W, 0) }); run(BLUR, w2, { tC: w1.texture, dir: v(0, 12 / H) }); run(BLUR, w1, { tC: w2.texture, dir: v(20 / W, 0) }); run(BLUR, w2, { tC: w1.texture, dir: v(0, 20 / H) });
  cam.getWorldDirection(fw); const face = fw.dot(o.sun); s.copy(cam.position).addScaledVector(o.sun, 900).project(cam); const sun = v(s.x * .5 + .5, s.y * .5 + .5), ray = rich && !o.wet ? Math.max(0, Math.min(1, (face - .15) * 2)) : 0; if (ray * o.day > 0) run(RAYS, ry, { tD: D, sun, asp: cam.aspect });
  VP.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); const inv = VP.clone().invert(), back = old.multiply(inv), jump = !seen || !o.near;
  run(LAST, null, { tC: C, tD: D, tA: a2.texture, tB: b1.texture, tW: w2.texture, tR: ry.texture, back, shut: jump ? 0 : o.blur * Math.min(1.6, .011 / Math.max(.004, o.dt)), rays: ray * .36 * o.day, ao: rich ? .9 : 0, time: performance.now() % 1000 / 1000, wet: o.wet ? 1 : 0, sec: performance.now() / 1000 % 3600, inv, up: o.up, eye: cam.position, tint: o.tint });
  old.copy(VP); seen = o.near; R.shadowMap.autoUpdate = shadow;
}
export const cut = () => { seen = false; }; // nach einem Sprung an einen anderen Ort: keine Unschärfe im nächsten Bild
