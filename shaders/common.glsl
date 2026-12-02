#version 300 es
// Shared surface, light and room reflections. Hash after David Hoskins (MIT), via glsl-studies.
precision highp float; precision highp int;
uniform sampler2D uVideo,uGeo,uPlate,uB1,uB2,uB3; uniform vec2 uGeoSize,uLight,uWave; uniform float uAspect,uTime,uScale,uSplit;
uniform int uHands; uniform vec3 uPts[42];
in vec2 vUv; out vec4 fragColor;
const float PI=3.14159265,TAU=6.2831853;
struct Surf{vec2 uv,sc;vec3 N,L,V;float h,m,fw,edge,vis;};
float sq(float x){return x*x;} float sat(float x){return clamp(x,0.,1.);}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
float hash11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float hash21(vec2 p){vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 hash22(vec2 p){vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
float noise(vec2 p){vec2 i=floor(p),f=p-i;f=f*f*(3.-2.*f);
 return mix(mix(hash21(i),hash21(i+vec2(1,0)),f.x),mix(hash21(i+vec2(0,1)),hash21(i+1.),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.53;mat2 r=mat2(1.68,1.2,-1.2,1.68);for(int i=0;i<4;i++){s+=a*noise(p);p=r*p+vec2(3.2,7.1);a*=.5;}return s;}
vec3 lin(vec3 c){return pow(max(c,0.),vec3(2.2));}
float lum(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
vec3 aces(vec3 x){return clamp(x*(2.51*x+.03)/(x*(2.43*x+.59)+.14),0.,1.);}
// Room colour behind the hand. Unknown spots borrow from blurrier levels.
vec3 plate(vec2 u,float lod){
  u=clamp(u,.002,.998); vec4 a=textureLod(uPlate,u,lod);
  for(int i=0;i<4&&a.a<.6;i++){lod+=1.6;a=textureLod(uPlate,u,lod);}
  return lin(a.a>.02?a.rgb/max(a.a,.02):textureLod(uVideo,u,5.).rgb);
}
vec3 env(vec3 d,vec3 L,float lod){
  vec3 room=plate(.5+vec2(d.x/uAspect,d.y)*.46,lod)*1.15;
  float box=exp(-pow(abs((d.x+.38)/.42),6.))*smoothstep(.05,-.4,d.y)*smoothstep(-.98,-.55,d.y);
  return room+vec3(.50,.52,.56)*box+vec3(1.9,1.8,1.65)*pow(sat(dot(d,L)),mix(90.,14.,sat(lod/6.)));
}
float ggx(vec3 N,vec3 V,vec3 L,float r){vec3 H=normalize(L+V);float a=r*r,n=sat(dot(N,H)),d=n*n*(a*a-1.)+1.;
 return a*a/(PI*d*d)*.25/max(.1,sat(dot(L,H)))*sat(dot(N,L));}
float fresnelD(float c,float eta){float s=eta*eta*max(0.,1.-c*c);if(s>=1.)return 1.;float t=sqrt(1.-s);
 float a=(eta*c-t)/max(eta*c+t,1e-5),b=(c-eta*t)/max(c+eta*t,1e-5);return sat(.5*(a*a+b*b));}
float vEdge(vec2 x,out float id){ // exact Voronoi border, after ceramics/07
  vec2 n=floor(x),f=x-n,mr=vec2(0);float md=8.;id=0.;
  for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 g=vec2(i,j),r=g+hash22(n+g)-f;float d=dot(r,r);if(d<md){md=d;mr=r;id=hash21(n+g+7.);}}
  float e=8.;
  for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 g=vec2(i,j),r=g+hash22(n+g)-f,d=r-mr;float q=dot(d,d);if(q>1e-5)e=min(e,.5*(dot(r,r)-md)*inversesqrt(q));}
  return e;
}
vec3 spectral(float nm){ // electronics/04
 float r=exp(-.5*sq((nm-606.)/42.))*1.16+exp(-.5*sq((nm-434.)/22.))*.3,g=exp(-.5*sq((nm-536.)/38.))*1.08,b=exp(-.5*sq((nm-452.)/30.))*1.18;
 return max(vec3(r,g,b)*smoothstep(375.,410.,nm)*(1.-smoothstep(658.,705.,nm)),0.);}
float H(vec2 u){return texture(uGeo,u).r;}
// Contact shade between fingers and toward the outline keeps the hand readable under any pattern.
float form(Surf s){return (.42+.58*sat(dot(s.N,s.L)*1.25))*mix(1.,.45,smoothstep(.35,.8,s.edge))*(.5+.5*s.vis);}
vec4 shade(Surf s);
#ifdef SPILLS
bool reach(vec2 u,float m);
#else
bool reach(vec2 u,float m){return m>.004;}
#endif
void main(){
  if(vUv.x<uSplit)discard;
  vec4 g=texture(uGeo,vUv); if(!reach(vUv,g.g))discard; Surf s; s.sc=vUv;s.h=g.r;s.m=g.g;s.uv=g.ba;
  vec2 e=1.6/uGeoSize;
  vec2 dh=vec2(H(vUv+vec2(e.x,0))-H(vUv-vec2(e.x,0)),H(vUv+vec2(0,e.y))-H(vUv-vec2(0,e.y)))/(2.*vec2(e.x*uAspect,e.y));
  // Real creases and nails from the camera become fine relief.
  vec2 t=vec2(1.5)/vec2(textureSize(uVideo,0));
  #define HP(u) lum(textureLod(uVideo,u,1.).rgb)
  vec2 dl=vec2(HP(vUv+vec2(t.x,0))-HP(vUv-vec2(t.x,0)),HP(vUv+vec2(0,t.y))-HP(vUv-vec2(0,t.y)));
  s.N=normalize(vec3(-dh*1.75-clamp(dl*2.0,-.4,.4),1.));
  vec3 P=vec3(vUv.x*uAspect,vUv.y,s.h),lp=vec3(uLight.x*uAspect,uLight.y,.38);
  s.L=normalize(lp-P);s.V=vec3(0,0,1);s.fw=1./(uGeoSize.y*uScale);
  s.edge=sat(1.-s.N.z);
  float sh=0.;for(int i=1;i<=6;i++){vec3 q=P+s.L*.018*float(i);sh=max(sh,(H(vec2(q.x/uAspect,q.y))-q.z)*28.);}
  s.vis=1.-.7*sat(sh);
  vec4 c=shade(s);
  float w=smoothstep(-.12,.12,s.uv.y-uWave.x); w=uWave.y>0.?1.-w:w; // material sweep along the hand
  float lit=exp(-sq((s.uv.y-uWave.x)/.07))*step(abs(uWave.x),6.)*s.m;
  fragColor=vec4(c.rgb*w+vec3(.9,.95,1.)*lit*.25*w,c.a*w);
}
// Premultiplied output; glow > 0 adds light outside the outline.
vec4 done(vec3 c,float m,vec3 glow){return vec4(pow(aces(c),vec3(1./2.2))*m+pow(aces(glow),vec3(1./2.2)),m);}
