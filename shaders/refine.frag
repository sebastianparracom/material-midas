#version 300 es
// Sharpens the small mask by following colour edges in the camera image.
precision highp float;
uniform sampler2D uVideo,uMaskRaw; uniform vec2 uMaskSize; in vec2 vUv; out vec4 o;
void main(){
  vec3 c=textureLod(uVideo,vUv,1.).rgb; float sum=0.,w=0.;
  for(int y=-3;y<=3;y++)for(int x=-3;x<=3;x++){
    vec2 d=vec2(x,y),u=vUv+d/uMaskSize;
    vec3 e=textureLod(uVideo,u,1.).rgb-c;
    float k=exp(-dot(d,d)/6.-dot(e,e)*55.);
    sum+=k*texture(uMaskRaw,u).r; w+=k;
  }
  o=vec4(smoothstep(.16,.50,sum/max(w,1e-4)));
}
