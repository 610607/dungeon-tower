shader_type canvas_item;
render_mode unshaded, blend_premul_alpha;
uniform float icon : hint_range(0, 1);

void fragment() {
    vec2 face_uv = clamp(UV * vec2(112.,152.), vec2(.5), vec2(111.5,151.5));
    vec2 mark_uv = vec2(112.,0.) + clamp(UV * 40., vec2(.5), vec2(39.5));
    vec4 face = texture(TEXTURE, face_uv / 152.);
    vec4 mark = texture(TEXTURE, mark_uv / 152.);
    COLOR = mix(face, mark, icon);
}
