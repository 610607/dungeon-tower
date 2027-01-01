shader_type canvas_item;
render_mode unshaded;
uniform float amount : hint_range(0.0,1.0) = 0.0;

uniform float reader : hint_range(0.0,1.0) = 0.0;
// Width, height, top, full table height in logical pixels.
uniform vec4 shelf;
uniform bool background = false;
varying vec2 local_point;

void vertex() {
    local_point = VERTEX;
}

vec3 felt(vec2 uv) {
    vec2 p = uv * shelf.xy;
    vec2 pos = vec2(uv.x, (p.y + shelf.z) / max(1.0, shelf.w));
    float r = length((pos - vec2(0.5,0.68)) / vec2(0.5,0.68)) * 0.707107;
    vec3 base = mix(vec3(37.,65.,68.),vec3(17.,27.,38.),min(r/0.59,1.0));
    base = mix(base,vec3(13.,12.,26.),clamp((r-0.59)/0.29,0.,1.));
    vec2 threads = step(mod(vec2(p.x+shelf.y-p.y,shelf.x-p.x+shelf.y-p.y)*0.707107,4.0),vec2(1.0));
    base = mix(base*(1.0-threads.y/15.0),vec3(255.),threads.x*4.0/255.0);
    float side = min(p.x,shelf.x-p.x);
    float inset = min(side,min(p.y+28.,shelf.y-p.y-28.));
    base = mix(base,vec3(8.,15.,27.),.4*(1.-smoothstep(-42.,42.,inset)));
    if(side>=2. && side<3. && mod(p.y,6.)<3.) {
        base = mix(base,vec3(192.,172.,116.),.38);
    }
    return base/255.;
}

void fragment() {
    vec3 grey = vec3(dot(COLOR.rgb, vec3(0.2126,0.7152,0.0722)));
    vec3 pile = mix(COLOR.rgb,grey,0.28) * 0.35;
    vec3 result = mix(COLOR.rgb,pile,max(0.0,amount-reader));
    if (reader > 0.0) {
        result += (felt(UV)-COLOR.rgb) * (0.82*reader);
    }
    COLOR.rgb = background ? felt(local_point / max(shelf.xy,vec2(1.))) : result;
}
