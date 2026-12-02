// Blown glass. Adapted from glsl-studies ceramics/06_hand_blown_glass_seeds_and_striae (MIT).
float striae(vec2 q){
  float r=length(q),a=atan(q.y,q.x+1e-4);
  float s1=sin(r*13.-a*2.+q.y*7.+1.8*noise(q*3.5)+uTime*.25),s2=sin(r*21.+a*3.-q.y*11.+1.5*noise(q*6.+3.1));
  return exp(-sq(s1*2.6))+.58*exp(-sq(s2*3.2));
}
vec4 shade(Surf s){
  vec2 q=s.uv; float e=.02,s0=striae(q);
  vec2 gs=vec2(striae(q+vec2(e,0))-s0,striae(q+vec2(0,e))-s0);
  vec3 N=normalize(s.N+vec3(gs*.10,0)); float thick=s.h/max(uScale,.02);
  // Stretched seed bubbles
  vec2 bq=rot(.25*sin(q.y*2.))*q*vec2(11.,5.),id=floor(bq),f=fract(bq)-.5; float rnd=hash21(id);
  vec2 bo=f-(hash22(id)-.5)*.45; float br=length(bo)/mix(.12,.26,rnd),has=step(.66,hash21(id+9.));
  float rim=has*exp(-sq((br-.9)/.16)),body=has*(1.-smoothstep(.75,.95,br));
  N=normalize(N+vec3(-bo*body*1.6,0));
  vec2 bend=N.xy*(.05+.10*thick)*vec2(1./uAspect,1.);
  vec3 T; T.r=plate(s.sc+bend*.94,.6).r;T.g=plate(s.sc+bend,.6).g;T.b=plate(s.sc+bend*1.07,.6).b;
  T*=exp(-vec3(.46,.105,.145)*(.35+2.1*thick));
  float F=fresnelD(sat(N.z),1./1.52); vec3 R=env(reflect(-s.V,N),s.L,1.2);
  vec3 c=mix(T,R,sat(F*1.15));
  c+=vec3(.10,.16,.15)*s0*.22*(.4+.6*sat(dot(N,s.L)));
  c+=rim*vec3(.75,.85,.85)*(.25+.75*sat(dot(normalize(vec3(bo,.4)),s.L)));
  c+=ggx(N,s.V,s.L,.10)*vec3(1.,.98,.94)*.9*s.vis+ggx(N,s.V,normalize(vec3(-.5,-.7,.5)),.14)*.35;
  c*=1.-.35*smoothstep(.35,.75,s.edge)*(1.-smoothstep(.75,.95,s.edge));
  c+=vec3(.45,.75,.70)*pow(s.edge,3.)*.5;
  return done(c,s.m,vec3(0));
}
