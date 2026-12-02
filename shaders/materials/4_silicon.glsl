// Silicon chip + OLED. Floorplan and diffraction from glsl-studies electronics/04, pixels after electronics/01 (MIT).
float stripe(float x,float duty,float fw){float w=max(fw,5e-4),a=x-.5*w,b=x+.5*w;
 return sat((floor(b)*duty+min(fract(b),duty)-floor(a)*duty-min(fract(a),duty))/w);}
vec3 grating(float u,float pitch,float bw){u=abs(u);vec3 c=vec3(0);if(u<.02)return c;
 for(int m=1;m<=4;m++){float l=pitch*u/float(m);if(l>350.&&l<740.)c+=(.52*spectral(l)+.24*(spectral(l-bw)+spectral(l+bw)))/pow(float(m),.85);}return c;}
vec3 hsv(float h){return clamp(abs(fract(h+vec3(0,2./3.,1./3.))*6.-3.)-1.,0.,1.);}
vec4 shade(Surf s){
  vec2 ds=vec2(.62,.50),g=s.uv/ds+.5,id=floor(g),u=fract(g); vec2 fw=s.fw/ds;
  vec2 ed=min(u,1.-u); vec2 in2=smoothstep(vec2(.035)-fw,vec2(.035)+fw,ed); float die=in2.x*in2.y;
  vec2 iu=clamp((u-.04)/.92,0.,1.),pd=min(iu,1.-iu);
  float ring=die*(1.-smoothstep(.055,.065,min(pd.x,pd.y)))*smoothstep(.01,.02,min(pd.x,pd.y));
  float pads=ring*sat(stripe(iu.x*22.,.52,fw.x*22.)*step(pd.y,.06)+stripe(iu.y*16.,.52,fw.y*16.)*step(pd.x,.06));
  float core=die*smoothstep(.07,.085,pd.x)*smoothstep(.07,.085,pd.y); vec2 cu=clamp((iu-.08)/.84,0.,1.);
  float rnd=hash21(id+2.); float mem=(cu.x<.54||cu.y>.46)?1.:0.; vec2 n=mem>.5?vec2(4.):vec2(6.,5.),mf=fract(cu*n),me=min(mf,1.-mf);
  float blk=core*smoothstep(.03,.06,me.x)*smoothstep(.03,.07,me.y),sub=hash21(floor(cu*n)+id*7.);
  float lines=mem>.5?.65*stripe(cu.x*96.,.48,fw.x*96.)+.35*stripe(cu.y*72.,.45,fw.y*72.):.5*stripe(cu.x*64.,.5,fw.x*64.)+.5*stripe(cu.y*52.,.5,fw.y*52.);
  vec3 N=normalize(s.N+vec3((.5-mf)*.04*blk,0)); float nl=sat(dot(N,s.L));
  vec3 base=mix(vec3(.10,.11,.13),mix(vec3(.16,.13,.22),vec3(.10,.19,.20),sub),blk); base=mix(vec3(.30,.29,.28),base,die);
  vec3 R=env(reflect(-s.V,N),s.L,1.); vec3 F=vec3(.34,.35,.38)+.6*pow(1.-sat(N.z),5.);
  vec3 c=R*F*(base*3.2)*(.7+.5*lines*blk)+base*nl*.5*s.vis;
  vec2 hv=(s.L+s.V).xy-N.xy*dot(s.L+s.V,N)*.9; vec2 pitch=mem>.5?vec2(1280.+140.*sub,1520.-110.*sub):vec2(1640.+180.*sub,1180.+130.*sub);
  c+=(grating(hv.x+.35*s.N.x,pitch.x,14.)*1.18+grating(hv.y+.35*s.N.y,pitch.y,14.)*.88)*blk*(.45+.55*lines)*.55*(.4+.6*s.vis);
  c+=pads*vec3(1.,.72,.30)*(.25+1.2*nl*s.vis+ggx(N,s.V,s.L,.25));
  // OLED dies: diamond red/blue and small green dots in a black matrix
  float lit=step(.60,rnd)*core; vec2 px=cu*vec2(22.,18.),pc=fract(px)-.5; vec2 pid=floor(px); float af=fw.y*18.;
  float dia=abs(pc.x)+abs(pc.y),dot1=1.-smoothstep(.34-af,.34+af,dia),gr=1.-smoothstep(.17-af,.17+af,length(fract(px+.5)-.5));
  float wav=s.uv.y*.55+.12*sin(s.uv.x*5.+uTime*.9)-uTime*.16; vec3 pix=hsv(wav)*(.55+.45*sin(TAU*(s.uv.y*1.2-uTime*.45)));
  vec3 em=mix(vec3(pix.r,0,0),vec3(0,0,pix.b),mod(pid.x+pid.y,2.))*dot1*1.7+vec3(0,pix.g,0)*gr*1.9;
  em=mix(em,pix*.55,smoothstep(.35,.9,af)); c=mix(c,c*.10+max(em,0.)*1.5*(.35+.65*s.N.z),lit);
  float pulse=exp(-sq(fract(s.uv.y*.5-uTime*.35+rnd)-.5)*90.); c+=(1.-die)*pulse*vec3(.1,.9,1.)*.9;
  c*=form(s)*1.5; c+=ggx(N,s.V,s.L,.12)*.8*s.vis+pow(s.edge,3.)*vec3(.25,.5,.65)*.7;
  return done(c,s.m,vec3(0));
}
