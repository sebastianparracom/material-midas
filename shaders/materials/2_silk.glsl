// Woven silk. Mixes glsl-studies textiles/06_satin_stitch (weave) and fibres/03_silk_membrane (sheen) (MIT).
float band(float ph,float fp){return cos(ph)*exp(-.11*sq(min(fp,12.)));}
float satin(vec2 uv,float fp,out float warp,out float lift){ // five-thread satin: long floats, one tuck
  vec2 c=floor(uv),f=uv-c-.5; float k=mod(c.x*2.+c.y,5.); warp=step(.5,k);
  float round=sqrt(max(0.,1.-sq((warp>.5?f.x:f.y)/.53)));
  float span=warp>.5?(k-2.5+f.y)/2.5:f.x; lift=sqrt(max(0.,1.-span*span*.8));
  float tw=band((warp>.5?uv.x+uv.y*.55:uv.y-uv.x*.55)*15.,fp*15.);
  return mix((.45+.38*round+.22*lift)*(1.+.10*tw),.86,smoothstep(.3,1.15,fp));
}
vec4 shade(Surf s){
  vec2 q=s.uv; float fold=.5*sin(q.x*7.+2.5*fbm(q*1.6+uTime*.06)+q.y*2.2);
  vec2 wv=rot(.55)*q*34.; wv+=.18*vec2(noise(wv.yx*.17),noise(wv.xy*.17+6.)); float warp,lift,fp=s.fw*34.;
  float th=satin(wv,fp,warp,lift);
  // Brocade medallions: same thread, other direction
  vec2 m=rot(.12*sin(q.y*1.7))*q*vec2(3.4,2.5); m.x+=.5*mod(floor(m.y),2.); vec2 mi=fract(m)-.5; float a=atan(mi.y,mi.x),r=length(mi);
  // Ogee leaf with veins, like a woven damask
  float leaf=abs(mi.x)-.30*pow(sat(1.-abs(mi.y)*2.05),.75)*(.75+.25*cos(mi.y*14.)); float vein=abs(abs(mi.x)-.16*sin(mi.y*18.)*sat(.4-abs(mi.y)))-.012;
  float motif=smoothstep(.015,-.015,leaf)*(1.-.8*smoothstep(.012,-.006,vein))+smoothstep(.012,-.008,abs(leaf-.05)-.010)*.8;
  motif=sat(motif);
  vec3 N=normalize(s.N+vec3(cos(q.x*7.+q.y*2.2)*.16+(warp-.5)*.05,.06*fold,0));
  float dir=mix(.55,.55+PI*.5,motif); vec2 d=vec2(cos(dir),sin(dir)); vec3 T=normalize(vec3(d,-dot(d,N.xy)/max(N.z,.2)));
  vec3 H=normalize(s.L+s.V); float st=sqrt(max(0.,1.-sq(dot(T,H)))),nl=sat(dot(N,s.L));
  vec3 base=mix(vec3(.46,.028,.075),vec3(.78,.47,.13),motif*.85); base*=.86+.28*fold*.5+.14*(warp-.5);
  float rough=.65+.35*th; vec3 c=base*(nl*.95*s.vis+.16+.14*sat(-N.y))*rough;
  vec3 room=plate(.5+N.xy*.35,4.); c+=base*room*.35;
  float F=.045+.955*pow(1.-sat(N.z),4.);
  c+=(pow(st,22.)*.30+pow(st,90.)*.42)*(.35+.65*F)*nl*mix(vec3(1.,.62,.62),vec3(1.,.86,.55),motif)*(.55+.6*th*lift)*(.4+.6*s.vis)*1.6;
  c+=mix(vec3(.75,.12,.22),vec3(.8,.5,.2),motif)*pow(s.edge,2.2)*.45;
  return done(c*form(s)*1.55,s.m,vec3(0));
}
