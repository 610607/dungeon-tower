shader_type canvas_item;
render_mode unshaded, blend_premul_alpha;
uniform float phase = -1.0;
uniform float grip = 0.0;
void fragment() {
    if (grip > 0.0 && phase < 0.0) {
        vec2 px = min(UV,vec2(1.0)-UV)/TEXTURE_PIXEL_SIZE;
        float rim = 1.0-smoothstep(1.0,4.0,min(px.x,px.y));
        float light = 1.0-smoothstep(0.0,0.32,abs(UV.x+0.55*UV.y-grip*1.32));
        COLOR.rgb += vec3(1.0,0.88,0.64)*grip*rim*(0.10+light*0.53);
    }
    if (phase >= 0.0) {
        vec2 p = floor(UV*vec2(160.,224.))/vec2(160.,224.);
        float edge = min(min(p.x,1.-p.x),min(p.y,1.-p.y));
        float rim = 1.-smoothstep(.007,.023,edge);
        float art = smoothstep(.13,.26,p.y)*(1.-smoothstep(.41,.48,p.y))*smoothstep(.12,.52,p.x);
        float d = p.x+.56*p.y-phase*2.+.22;
        float beam = 1.-smoothstep(.0,.22,abs(d));
        float glint = 1.-smoothstep(.0,.024,abs(d));
        vec3 hue = .52+.48*cos(vec3(0.,2.1,4.2)+14.*d+5.*p.y);
        vec3 light = max(art*.72,rim)*(beam*(.10+.42*hue)+.22*glint);
        float peak = max(light.r,max(light.g,light.b));
        COLOR = vec4(COLOR.a*light,COLOR.a*peak);
    } else {
        // 切片交界会混合两次。先恢复源画布的八位预乘颜色，避免叠加时再舍入。
        COLOR.rgb = round(COLOR.rgb*COLOR.a*255.0)/255.0;
    }
}
