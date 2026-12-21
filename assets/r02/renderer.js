// One rotating mesh with fixed texture projections. Each layer holds a 45° reference
// starting from the front. Coordinates use the 960 × 2880 source crop, Y down.
export function createRenderer(gl, buffer, frames) {
  const canvas = gl.canvas;
  const program = gl.createProgram();
  function add(type, code) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, "#version 300 es\nprecision highp float;\n" + code);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
  }
  add(
    gl.VERTEX_SHADER,
    `
    layout(location=0) in vec3 coord;
    layout(location=1) in vec3 normal;
    layout(location=2) in float ambient;
    // Camera aspect, scan strength, projection scale and vertical center.
    uniform vec4 camera;
    uniform float angle;
    out vec3 pos,nrm;
    out float cavity;
    void main(){
      pos=coord*.125; nrm=normal;
      cavity=ambient;
      float a=angle*.785398163;
      float x=pos.x*cos(a)+pos.z*sin(a);
      float z=pos.z*cos(a)-pos.x*sin(a);
      float f=1.-z/5333.333;
      float y=(camera.w-1320.)*f-(pos.y-1320.);
      gl_Position=vec4(x*camera.x*camera.z,y*camera.z,-z/700.,f);
    }`,
  );
  add(
    gl.FRAGMENT_SHADER,
    `
    precision highp sampler2DArray;
    uniform sampler2DArray photos;
    uniform float angle;
    uniform vec4 camera;
    uniform vec3 param;
    in vec3 pos,nrm;
    in float cavity;
    out vec4 color;
    const float d=.785398163;
    // The coordinates for each texel are fixed on the object. No azimuth-dependent photo blending.
    vec3 turn(vec3 n,float a){
      return vec3(n.x*cos(a)+n.z*sin(a),n.y,n.z*cos(a)-n.x*sin(a));
    }
    float sat(float a){return clamp(a,0.,1.);}
    vec2 uvFrom(vec3 p,int j){
      vec3 point=turn(p,float(j)*d);
      return (vec2(point.x,point.y-1320.)/(1.-point.z/5333.333)+vec2(480.,1320.))/vec2(960.,2880.);
    }
    float lod(){return max(0.,log2(1./camera.z/param.z));}
    vec3 mark(int j, float amount, float contrast){
      vec3 uv=vec3(uvFrom(pos,j),float(j));
      vec4 texel=textureLod(photos,uv,lod());
      vec4 base=textureLod(photos,uv,4.);
      float opacity=smoothstep(.93,.995,texel.a)*smoothstep(.70,.99,base.a);
      vec3 detail=clamp(texel.rgb-base.rgb/max(.01,base.a),vec3(-.39),vec3(.15));
      return amount*opacity*(contrast*detail+.16*(texel.rgb-.76));
    }
    // Meridian of the black visor from the profile reference.
    float seam(vec3 p){
      float z=p.z;
      float y=p.y;
      if(y<120.)return (z+98.)*.39-(y-120.);
      if(y<185.)return z+98.-(y-120.)*(2.07-.00865*(y-120.));
      if(y<259.)return z-(y-185.)*(1.055-.00299*(y-185.));
      if(y<340.)return z-61.7-(y-259.)*(.625-.0024*(y-259.));
      return z-96.6-(y-340.)*(.231-.00112*(y-340.));
    }
    vec3 glass(float theta,vec3 geo){
      // Single overhead softbox reflected by the curved mask, in camera space.
      vec3 local=normalize((pos-vec3(0.,218.,-14.))/vec3(96.,163.,160.));
      vec3 face=normalize(mix(turn(local,theta),geo,.11));
      vec3 view=normalize(vec3(-turn(pos,theta).x,1320.-pos.y,5333.33));
      float nx=abs(face.x-.025);
      float ny=-face.y;
      float rim=pow(1.-sat(dot(face,view)),3.5);
      float panel=1.-smoothstep(.624,.655,nx+.44*pow(max(0.,ny-.38),2.));
      float softness=.53-.08*smoothstep(.28,.63,nx);
      float reflected=ny+.14*nx*nx+.27*pow(nx/.65,4.);
      float spec=panel*smoothstep(.124,.43+softness,reflected)*(.85+.15*ny);
      spec*=smoothstep(.045,.57,face.z);
      spec*=1.-smoothstep(202.,236.,pos.y);
      float strip=.17*pow(sat(dot(face,normalize(vec3(.81,-.42,.37)))),19.);
      return vec3(.035,.039,.053)+vec3(.89,.893,.925)*spec+vec3(.34,.36,.44)*(rim+strip);
    }
    // Surface regions follow the source crop from the visor down to the shoe soles.
    vec3 shell(float theta, vec3 ns,vec3 n){
      float x=abs(pos.x),y=pos.y,z=pos.z;
      int face=ns.z>=0.?0:4;
      int side=pos.x<0.?2:6;
      float fx=abs(ns.x),fz=abs(ns.z);
      float rim=pow(1.-sat(n.z),2.3);
      float front=pow(sat(dot(n,normalize(vec3(.84,-.42,.80)))),1.5);
      float edge=pow(sat(dot(n,normalize(vec3(-.72,-.65,-.14)))),2.);
      float broad=.669+.158*front+.151*edge+.083*n.x-.059*n.y+.128*rim;
      broad-=.445*cavity;
      vec3 color=vec3(.996,.987,1.007)*broad;
      if(y<433.){
        float q=seam(pos);
        float aa=clamp(1.25/camera.z/param.z,.74,3.1);
        float strip=smoothstep(-aa,aa,q);
        color-=.11*exp(-abs(q+2.2)*.5);
        if(z<-70.&&x<68.&&y<277.){
          float amount=1.-smoothstep(42.,68.,x);
          vec3 uv=vec3(uvFrom(pos,4),4.);
          color=mix(color,textureLod(photos,uv,lod()).rgb,amount*(1.-smoothstep(213.,261.,y))*smoothstep(77.,103.,y));
        }
        if(y>305.){
          float collar=smoothstep(305.,362.,y);
          float sideVent=smoothstep(.20,.53,fx)*(1.-smoothstep(-62.,38.,z));
          color+=mark(side,sideVent*collar,.86);
          color+=mark(z< -45.?4:0,collar*(1.-sideVent)*smoothstep(.12,.46,fz),.88);
        }
        return mix(color,glass(theta,n),strip);
      }
      if(y<1395.){
        float projected=smoothstep(.16,.45,fz);
        float exposed=smoothstep(.3,.82,fx);
        if(y<565.&&x<101.)projected*=smoothstep(429.,464.,y);
        if(x>253.&&fx>.3&&pos.x*ns.x>0.){
          float lateral=exposed*(1.-smoothstep(.48,.76,fz))*smoothstep(253.,294.,x)*(1.-smoothstep(1340.,1380.,y));
          color+=mark(side,lateral,.92);
          projected*=1.-lateral;
        }
        // Lock the flank vents to one three-quarter capture outside the arm region.
        if(y>610.&&y<1030.&&x>130.&&x<221.&&z>32.){
          float flank=smoothstep(130.,161.,x)*(1.-smoothstep(200.,221.,x))*smoothstep(32.,80.,z);
          flank*=smoothstep(610.,668.,y)*(1.-smoothstep(954.,1030.,y));
          color+=mark(pos.x<0.?1:7,flank,1.14);
          projected*=1.-flank;
        }
        float armpit=smoothstep(168.,211.,x)*(1.-smoothstep(237.,279.,x))*smoothstep(606.,695.,y)*(1.-smoothstep(753.,868.,y));
        float sleeve=x>276.?1.-smoothstep(1340.,1392.,y):1.;
        color+=mark(face,projected*(1.-.86*armpit)*sleeve,.98);
        float logo=(1.-smoothstep(52.,90.,x))*smoothstep(393.,435.,y)*(1.-smoothstep(710.,753.,y));
        if(logo>0.&&fz>.45&&((face==0&&z>0.)||(face==4&&z< -69.))){
          vec3 uv=vec3(uvFrom(pos,face),float(face));
          color=mix(color,textureLod(photos,uv,lod()).rgb,.57*logo);
        }
      }
      // Keep the grip and back-of-hand textures clear of the finger gaps.
      else if(x>276.){
        float dorsal=smoothstep(.12,.68,ns.x*sign(pos.x));
        float patchY=smoothstep(1400.,1426.,y)*(1.-smoothstep(1473.,1502.,y));
        color+=mark(side,dorsal*patchY,.93);
        if(y>1450.){
          float grip=smoothstep(.3,.76,-ns.x*sign(pos.x))*smoothstep(1450.,1520.,y)*(1.-smoothstep(1626.,1665.,y));
          color+=mark(pos.x<0.?7:1,grip*.38,.61);
        }
      } else if(y<2510.){
        float exposed=smoothstep(.45,.82,fx)*smoothstep(1590.,1710.,y)*smoothstep(117.,160.,x);
        color+=mark(face,(1.-exposed)*smoothstep(.14,.56,fz)*(1.-smoothstep(2460.,2509.,y)),.82);
        if(exposed>.0)color+=mark(side,exposed,.79);
      } else {
        // The near shoe in the side reference is always the outer side of that foot.
        vec3 p=pos;
        p.x=sign(pos.x)*max(181.,x);
        int j=side;
        vec4 shoe=textureLod(photos,vec3(uvFrom(p,j),float(j)),lod());
        float flank=smoothstep(.22,.64,fx)*smoothstep(-155.,-96.,z)*(1.-smoothstep(149.,214.,z));
        float mapped=smoothstep(2520.,2560.,y);
        color=mix(color,shoe.rgb,flank*mapped*.92*smoothstep(.81,.98,shoe.a));
        color+=mark(z>0.?0:4,(1.-flank)*smoothstep(.12,.5,fz)*mapped*.78,.85);
        float sole=y-2725.+.0005*(z-25.)*(z-25.);
        color=mix(color,vec3(.115,.117,.154)+.072*n.x,smoothstep(-1.7,1.7,sole));
      }
      if(x>276. && abs(y-1392.)<55.){
        float cuff=y-1392.-(x-370.)*.055+z*.032;
        color*=1.-.27*exp(-abs(cuff)*.33);
        color+=.035*exp(-abs(cuff+3.5)*.46);
      }
      return color;
    }
    void main(){
      // Two scan passes per revolution. The mesh continues moving at the same rate.
      float t=clamp(mod(angle+2.,4.)-.5,0.,1.);
      float theta=angle*d;
      vec3 ns=normalize(nrm);
      vec3 norm=turn(ns,theta);
      vec3 rgb=shell(theta,ns,norm);

      float motion=sin(t*3.14159265)*camera.y;
      float Y=pos.y/2880.;
      float v=1.10-1.20*smoothstep(0.,1.,t);
      float dist=abs(Y-v);
      vec3 amber=mix(vec3(1.,.42,.17),vec3(.95,.29,.06),param.x);

      float edge=exp(-110.*dist);
      float scan=1.-smoothstep(.009,.071,dist);
      vec2 dots=fract(gl_FragCoord.xy/param.y)-.5;
      float dotLight=1.-smoothstep(.16,.36,length(dots));
      vec3 digitized=mix(vec3(.11,.105,.13),vec3(.76,.78,.8),param.x);
      digitized+=mix(vec3(1.,.85,.69),vec3(-.46,-.49,-.5),param.x)*dotLight*(.42+.5*abs(norm.z));
      rgb=mix(rgb,digitized,scan*motion*.44);
      rgb=mix(rgb,amber,edge*.54*motion);
      rgb+=amber*.10*motion*exp(-22.*dist);
      color=vec4(rgb,1.);
    }`,
  );
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  // Little-endian mesh header stores vertex count, index count and focal length.
  // Each 10-byte vertex packs XYZ in eighths of a pixel, normal XYZ and occlusion.
  // Unsigned 16-bit triangle indices follow the vertex array.
  const [n, count] = new Uint32Array(buffer, 0, 2);
  const vbo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(buffer, 12, n * 10), gl.STATIC_DRAW);
  const attr = (loc, len, type, off) => {
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, len, type, loc !== 0, 10, off);
  };
  attr(0, 3, gl.SHORT, 0);
  attr(1, 3, gl.BYTE, 6);
  attr(2, 1, gl.UNSIGNED_BYTE, 9);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(buffer, 12 + n * 10, count), gl.STATIC_DRAW);
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, gl.createTexture());
  gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 5, gl.RGBA8, 480, 1440, 8);
  for (let j = 0; j < 8; j++)
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, j, 480, 1440, 1, gl.RGBA, gl.UNSIGNED_BYTE, frames[j]);
  gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  // Source mesh is Y-down. After the vertical flip the outer faces wind clockwise.
  gl.frontFace(gl.CW);
  gl.enable(gl.CULL_FACE);
  gl.enable(gl.DEPTH_TEST);
  if (gl.getError() !== gl.NO_ERROR) throw new Error("Unable to initialize 3D view");
  const loc = (name) => gl.getUniformLocation(program, name);
  const camera = loc("camera"),
    azimuth = loc("angle"),
    param = loc("param");
  return (value, zoom) => {
    const { width: w, height: h } = canvas;
    gl.viewport(0, 0, w, h);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const scale = 1 + zoom * 1.45;
    gl.uniform4f(camera, h / w, 1, (0.98 * scale) / 1440, 1440 / scale + zoom * 44);
    gl.uniform1f(azimuth, value);
    gl.uniform3f(param, document.documentElement.dataset.theme === "day" ? 1 : 0, Math.max(3, h / 210), h);
    gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0);
  };
}
