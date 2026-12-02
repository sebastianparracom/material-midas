#version 300 es
// y-down UVs everywhere. Off-screen passes use uFlip=0, the final canvas uFlip=1.
uniform float uFlip; uniform vec2 uCover; out vec2 vUv;
void main(){
  vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);
  vec2 q=p*.5+.5; if(uFlip>.5) q.y=1.-q.y;
  vUv=.5+(q-.5)*uCover; gl_Position=vec4(p,0.,1.);
}
