#version 300 es
precision highp float;
uniform sampler2D uTex; uniform vec2 uDir; in vec2 vUv; out vec4 o;
void main(){
  vec4 s=vec4(0.); float w=0.;
  for(int i=-6;i<=6;i++){float f=float(i),k=exp(-f*f/14.);s+=k*texture(uTex,vUv+uDir*f);w+=k;}
  o=s/w;
}
