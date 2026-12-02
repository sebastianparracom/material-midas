#version 300 es
precision highp float;
uniform sampler2D uVideo; in vec2 vUv; out vec4 o;
void main(){o=vec4(textureLod(uVideo,vUv,0.).rgb,1.);}
