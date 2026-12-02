// Fractured ice. Mixes glsl-studies ice/03 (clear ice) and ceramics/07 (crack walls) (MIT).
vec4 shade(Surf s){
  vec2 q=s.uv; float thick=s.h/max(uScale,.02); vec3 N=s.N; float crack=0.,flash=0.; vec3 iri=vec3(0); vec2 tilt=vec2(0);
  vec2 vw=-s.N.xy*.30+(uLight-.5)*vec2(.05); // deeper cracks slide with the light: parallax
  for(int k=0;k<4;k++){
    float fk=float(k),sc=1.5+fk*1.15,id; vec2 p=rot(fk*1.1)*(q+vw*fk*.16+.10*vec2(fbm(q*3.+fk*5.),fbm(q*3.+fk*5.+9.)))*sc+fk*13.;
    float d=vEdge(p,id)/sc,aa=s.fw*1.3; vec2 fac=hash22(vec2(id*57.,fk))-.5;
    float w=(1.-smoothstep(.0,.005+aa,d))*(1.-.2*fk)*smoothstep(.25,.65,noise(p*.9+fk*3.)),halo=exp(-d*46.);
    crack+=w*.5; float al=pow(sat(dot(normalize(vec3(fac*1.7,.8)),normalize(s.L+s.V))),26.); flash+=al*(.35+.65*halo)*(1.-.2*fk);
    iri+=halo*al*(.5+.5*cos(TAU*(420.+900.*d*8.)/vec3(635.,535.,455.))); if(k<2)tilt+=fac*(.22-.08*fk);
  }
  N=normalize(N+vec3(tilt+(fbm(q*9.)-.5)*.10,0));
  vec2 bend=N.xy*(.045+.09*thick)*vec2(1./uAspect,1.); vec3 T;
  T.r=plate(s.sc+bend*.97,1.4).r;T.g=plate(s.sc+bend,1.4).g;T.b=plate(s.sc+bend*1.03,1.4).b;
  T*=exp(-vec3(.95,.30,.14)*(.25+1.7*thick)); T+=vec3(.05,.10,.13)*(.4+thick);
  vec2 gq=q*vec2(19.,23.),id2=floor(gq),o2=fract(gq)-.5-.47*(hash22(id2)-.5); float b=length(o2)*1.2,tr=step(.80,hash21(id2+7.));
  T+=tr*(.30*exp(-sq((b-.19)/.065))-.12*exp(-17.*b*b));
  float cloud=smoothstep(.50,.82,fbm(q*2.4+3.)); T=mix(T,vec3(.55,.68,.76)*(.45+.6*sat(dot(N,s.L))),cloud*.38);
  float F=.024+.84*pow(1.-sat(N.z),3.); vec3 c=mix(T,env(reflect(-s.V,N),s.L,1.6),sat(F));
  c+=sat(crack)*vec3(.55,.80,.95)*(.22+.70*sat(dot(N,s.L))); c+=flash*vec3(.75,.92,1.)*.85+iri*.35;
  float fr=smoothstep(.22,.75,s.edge+.35*(fbm(q*14.)-.5)); float spark=step(.985,hash21(floor(q*95.)))*pow(sat(.5+.5*sin(uTime*2.+hash21(floor(q*95.)+4.)*40.+uLight.x*18.)),6.);
  c=mix(c,vec3(.72,.86,.96)*(.28+.72*sat(dot(N,s.L))*s.vis),fr*.55)+spark*(fr+.25)*1.6;
  c+=ggx(N,s.V,s.L,.12)*.9*s.vis;
  return done(c,s.m,vec3(0));
}
