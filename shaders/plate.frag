#version 300 es
// Remembers the room behind the hand, so glass and ice can show it. a = how well each spot is known.
precision highp float;
uniform sampler2D uVideo,uPrev,uB2; uniform float uReset; in vec2 vUv; out vec4 o;
void main(){
  vec4 p=texture(uPrev,vUv); vec3 c=textureLod(uVideo,vUv,0.).rgb;
  float free=1.-smoothstep(.02,.16,texture(uB2,vUv).r);
  if(uReset>.5){o=vec4(c*free,free);return;}
  float k=free*mix(.9,.18,clamp(p.a,0.,1.));
  o=vec4(mix(p.rgb,c,k),max(p.a,free)); if(p.a<.01)o.rgb=c*free;
  o.rgb=p.a<.5&&free>.5?c:o.rgb;
}
