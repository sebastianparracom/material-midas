// Ember, flame and plasma. Planck glow and char from glsl-studies thermal/06, arc writhe from thermal/05 (MIT).
// Fire reaches past the outline: keep pixels near or above the hand, skip the rest of the room.
bool reach(vec2 u,float m){return m>.004||texture(uB3,u).r>.004||texture(uB3,u+vec2(0,.12)).r>.02||texture(uB3,u+vec2(0,.22)).r>.05;}
vec3 planck(float T){
  float t=clamp(T,650.,2400.); vec3 l=vec3(.645,.538,.460),l5=l*l*l*l*l;
  vec3 r=(1./l5)/max(exp(14387.77/(l*t))-1.,1e-6); float ref=((1./l5)/(exp(14387.77/(l*1750.))-1.)).r; vec3 c=r/ref;
  return c*smoothstep(720.,860.,T)*6.8/(1.+.14*lum(c));
}
float arcD(vec2 p,vec2 a,vec2 b,float sd){
  vec2 d=b-a; float L=length(d)+1e-4,t=clamp(dot(p-a,d)/(L*L),0.,1.),u=t*2.-1.,env=1.-u*u; vec2 n=vec2(-d.y,d.x)/L; float T=uTime*1.6+sd;
  float w=sin(u*4.5-T*6.5)*.09+sin(u*11.3+T*13.7)*.045+sin(u*23.-T*21.)*.02+.10*(noise(vec2(u*5.+sd*3.,T*7.))-.5);
  return length(p-(a+d*t+n*w*env*L)-vec2(0,-.10*env*L*(.6+.4*sin(T))));
}
vec4 shade(Surf s){
  vec2 q=s.uv; float t=uTime,id; vec2 wp=q+.10*vec2(fbm(q*2.5+t*.10),fbm(q*2.5+7.-t*.12));
  float d1=vEdge(wp*vec2(6.5,4.6),id),id2,d2=vEdge(wp*15.+3.,id2),f=exp(-d1*7.5)+.30*exp(-d2*9.);
  float br=.62+.38*sin(t*1.7+id*9.+q.y*3.)+.35*(fbm(q*3.-vec2(0,t*.9))-.5);
  float T=600.+930.*sat(f*.9)*br+200.*smoothstep(-.2,1.7,q.y);
  vec3 N=normalize(s.N+vec3(dFdx(d1),dFdy(d1),0)*-.6*(1.-sat(s.fw*40.))); float nl=sat(dot(N,s.L));
  float ash=smoothstep(.5,.8,fbm(q*11.))*smoothstep(.10,.30,d1);
  vec3 c=mix(vec3(.018,.015,.014),vec3(.16,.15,.145),ash)*(.25+nl*s.vis)+ggx(N,s.V,s.L,.42)*.14;
  c+=planck(T)*.30*(.15+.85*sat(f)); c+=planck(1250.)*.10*pow(s.edge,1.5);
  // Flames rise above the outline
  float fl=0.; vec2 P=vec2(s.sc.x*uAspect,s.sc.y); float tw=0.;
  for(int i=1;i<=7;i++){
    float k=float(i)/7.; vec2 o=vec2((noise(vec2(P.x*8.,P.y*5.+t*1.9)+k*2.)-.5)*.13*k,.26*k);
    float m=texture(uB1,vec2((P.x+o.x)/uAspect,P.y+o.y)).r; fl+=m*(1.-k); tw+=1.-k;
  }
  fl/=tw; float n=fbm(vec2(P.x*15.+1.6*(noise(vec2(P.x*7.,P.y*6.+t*1.6))-.5),P.y*5.5+t*2.6)),n2=noise(vec2(P.x*24.,P.y*15.+t*5.)); float body=sat(fl*2.0-1.75*(1.-n)+.16*(n2-.5));
  vec3 fc=planck(930.+700.*sat(body*1.25))*smoothstep(.02,.55,body)*.36;
  float halo=texture(uB3,s.sc).r; vec3 glow=fc+vec3(.55,.13,.02)*halo*.16*(.85+.15*sin(t*11.)*sin(t*7.3));
  // Plasma between neighbouring fingertips
  vec3 pl=vec3(0);
  for(int h=0;h<uHands;h++){float sz=max(distance(uPts[h*21].xy,uPts[h*21+9].xy),.02);
    for(int i=1;i<5;i++){if(distance(P,uPts[h*21+9].xy)>2.4*sz)break; vec2 a=uPts[h*21+i*4].xy,b=uPts[h*21+i*4+4].xy; float gap=distance(a,b)/sz;
      if(gap>1.6||gap<.12)continue; float d=arcD(P,a,b,float(i)*5.3+float(h)*9.)/sz,on=1.-smoothstep(1.1,1.6,gap);
      on*=1.-smoothstep(1.3,2.3,distance(P,uPts[h*21+9].xy)/sz); pl+=on*(.92+.08*sin(t*37.))*(vec3(1.,.96,1.)*exp(-sq(d/.014))*2.6+vec3(.64,.36,1.)*.22/(1.+sq(d/.035))+vec3(.22,.42,1.)*exp(-d/.10)*.16);}
  }
  float fade=smoothstep(.004,.06,halo); // light dies out before the edge of the drawn area
  return done(c+(fc*.05+pl)*s.m,s.m,(fc+(glow-fc+pl)*fade)*(1.-s.m));
}
