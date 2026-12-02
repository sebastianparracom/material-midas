#version 300 es
// Builds a relief map: inflated outline + rounded finger bones from 21 landmarks per hand.
// Output: r=height  g=mask  ba=coordinates that stick to the hand.
precision highp float;
uniform sampler2D uMask,uB1,uB2,uB3; uniform float uAspect; uniform int uHands;
uniform vec3 uPts[42]; in vec2 vUv; out vec4 o;
const ivec2 B[23]=ivec2[23](ivec2(0,1),ivec2(1,2),ivec2(2,3),ivec2(3,4),ivec2(0,5),ivec2(5,6),ivec2(6,7),ivec2(7,8),
 ivec2(5,9),ivec2(9,10),ivec2(10,11),ivec2(11,12),ivec2(9,13),ivec2(13,14),ivec2(14,15),ivec2(15,16),
 ivec2(13,17),ivec2(17,18),ivec2(18,19),ivec2(19,20),ivec2(0,17),ivec2(0,9),ivec2(0,13));
float rad(int i){
  if(i==0)return .24; if(i==1)return .20; if(i<=4)return .15-.012*float(i-2);
  if(i==5||i==9||i==13||i==17)return .155;
  return .118-.012*float((i-1)%4);
}
float smx(float a,float b,float k){float h=clamp(.5+.5*(a-b)/k,0.,1.);return mix(b,a,h)+k*h*(1.-h);}
void main(){
  float m=texture(uMask,vUv).r;
  float b1=texture(uB1,vUv).r,b2=texture(uB2,vUv).r,b3=texture(uB3,vUv).r;
  float scale=.22;
  for(int h=0;h<uHands;h++)scale=max(h==0?0.:scale,distance(uPts[h*21].xy,uPts[h*21+9].xy));
  float H=scale*(.07*sqrt(clamp(2.*b1-1.,0.,1.))+.13*sqrt(clamp(2.*b2-1.,0.,1.))+.20*sqrt(clamp(2.*b3-1.,0.,1.)));
  vec2 p=vec2(vUv.x*uAspect,vUv.y),uv=p*4.; float best=1e9;
  for(int h=0;h<uHands;h++){
    vec3 w=uPts[h*21],k=uPts[h*21+9]; float s=max(distance(w.xy,k.xy),.02);
    float near=1e9;
    for(int i=0;i<23;i++){
      vec3 a=uPts[h*21+B[i].x],b=uPts[h*21+B[i].y]; vec2 d=b.xy-a.xy;
      float t=clamp(dot(p-a.xy,d)/(dot(d,d)+1e-6),0.,1.),r=s*mix(rad(B[i].x),rad(B[i].y),t);
      float q=length(p-a.xy-d*t); near=min(near,q);
      if(q<r){float z=sqrt(r*r-q*q)*.95+clamp(-mix(a.z,b.z,t)*.35,-.05*s,.35*s);H=smx(H,z,.07*s);}
    }
    if(near<best){best=near;vec2 ax=(k.xy-w.xy)/s;uv=vec2(dot(p-w.xy,vec2(-ax.y,ax.x)),dot(p-w.xy,ax))/s;}
  }
  o=vec4(H*smoothstep(0.,.5,m),m,uv);
}
