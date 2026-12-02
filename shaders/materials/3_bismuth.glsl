// Bismuth hopper crystals. Oxide colours and stepped growth from glsl-studies minerals/13 (MIT).
vec3 oxideFilm(float nm0,float ct){
  vec3 f=vec3(0),n=vec3(0); float c=sqrt(1.-(1.-ct*ct)/(2.32*2.32));
  for(int k=0;k<12;k++){float nm=403.+26.*float(k);vec3 o=(nm-vec3(612.,538.,457.))/vec3(40.,31.,24.),w=exp(-.5*o*o);
   f+=w*(.037+.59*pow(max(0.,.5+.5*cos(12.56637*2.32*nm0*c/nm+.37)),1.36));n+=w;}
  return f/n;
}
// x=height y=level z=id w=lip
vec4 hopper(vec2 p,out vec2 dirOut){
  vec4 best=vec4(-9.); dirOut=vec2(0);
  for(int lay=0;lay<2;lay++){
    float sc=lay==0?1.75:3.6; vec2 q=p*sc+float(lay)*17.3,i0=floor(q);
    for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
      vec2 id=i0+vec2(i,j),c=id+.5+(hash22(id)-.5)*.6; float r=hash21(id+3.);
      if(lay==1&&r<.62)continue;
      vec2 l=rot((r-.5)*.9)*(q-c); l.x*=mix(.85,1.2,hash21(id+5.));
      float w=mix(.52,.86,hash21(id+8.)),d=max(abs(l.x),abs(l.y))/w; if(d>1.)continue;
      float lv=floor((1.-d)*7.),fr=fract((1.-d)*7.);
      float ht=(lay==0?0.:.35)+r*.6-.09*lv+(1.-d)*.02; // hollow: steps go down to the middle
      if(ht>best.x){best=vec4(ht,lv,r,fr);vec2 n=abs(l.x)>abs(l.y)?vec2(sign(l.x),0):vec2(0,sign(l.y));dirOut=n*rot((r-.5)*.9);}
    }
  }
  return best;
}
vec4 shade(Surf s){
  vec2 q=s.uv*1.25,dir; vec4 h=hopper(q,dir); bool gap=h.x<-5.; float lv=gap?0.:h.y,id=gap?.4:h.z,fr=gap?.5:h.w;
  float aa=clamp(s.fw*30.,.04,.5),lip=1.-smoothstep(.0,.12+aa,fr),wall=smoothstep(.86-aa,.96,fr);
  float line=noise(vec2(dot(s.uv,dir)*150.,id*20.)),broad=fbm(s.uv*3.+id);
  vec3 N=s.N; if(!gap)N=normalize(vec3(s.N.xy*.75,s.N.z)+vec3((hash22(vec2(id*91.,lv*.0))-.5)*.5-dir*(lip*.55-wall*.8)+.05*(line-.5),0));
  float oxide=165.+9.*lv+46.*s.uv.y+70.*(broad-.5)+46.*(id-.5)+60.*s.N.x;
  vec3 film=oxideFilm(oxide,sat(N.z)); film=mix(vec3(lum(film)),film,1.12);
  float alloy=.04+smoothstep(.52,.74,broad)*.3+.55*lip*(gap?0.:1.);
  vec3 tint=mix(max(film,0.),vec3(.69,.64,.55),sat(alloy));
  vec3 R=env(reflect(-s.V,N),s.L,2.); float cav=clamp(1.-.07*lv,.42,1.)*(gap?.45:1.);
  float nl=sat(dot(N,s.L)); vec3 c=tint*R*(.75+.35*line)*cav*(.45+.55*s.vis);
  c+=tint*(.14+.55*nl*s.vis)*cav+tint*ggx(N,s.V,s.L,.26)*1.3*s.vis;
  c+=lip*vec3(.30,.28,.22)*(gap?0.:1.)*(.25+nl); c*=1.-.6*wall*(gap?0.:1.);
  return done(c*form(s)*1.9,s.m,vec3(0));
}
