'use strict';
/* Společné kusy GLSL: šum, atmosféra, světlo, stíny, skála */
const C = G.chunks;
C.noise = `
uint pcg(uint v){uint s=v*747796405u+2891336453u;uint w=((s>>((s>>28u)+4u))^s)*277803737u;return (w>>22u)^w;}
uint hu(ivec2 p,int s){return pcg(uint(p.x)+pcg(uint(p.y)+pcg(uint(s))));}
float h1(ivec2 p,int s){return float(hu(p,s))/4294967295.;}
vec2 h2(ivec2 p,int s){uint a=hu(p,s);return vec2(float(a&65535u),float(a>>16u))/65535.;}
vec3 h3(ivec2 p,int s){uint a=hu(p,s),b=pcg(a);return vec3(float(a&65535u),float(a>>16u),float(b&65535u))/65535.;}
ivec2 wrp(ivec2 i,int n){return n>0?ivec2(((i.x%n)+n)%n,((i.y%n)+n)%n):i;}
float gn(vec2 p,int s,int n){ivec2 i=ivec2(floor(p));vec2 f=p-vec2(i),u=f*f*f*(f*(f*6.-15.)+10.);float r[4];for(int k=0;k<4;k++){ivec2 o=ivec2(k&1,k>>1);float a=h1(wrp(i+o,n),s)*6.2832;r[k]=dot(vec2(cos(a),sin(a)),f-vec2(o));}return mix(mix(r[0],r[1],u.x),mix(r[2],r[3],u.x),u.y)*1.42;}
float fb(vec2 p,int s,int o,int n){float a=.5,r=0.;for(int i=0;i<o;i++){r+=a*gn(p,s+i*7,n);p*=2.;n*=2;a*=.5;}return r;}
// voronoi: x=F1, y=F2, zw = id buňky
vec4 vor(vec2 p,int s,int n,float jt){ivec2 i=ivec2(floor(p));vec2 f=p-vec2(i);float a=9.,b=9.;ivec2 id=i;for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){ivec2 o=ivec2(x,y),c=wrp(i+o,n);vec2 d=vec2(o)+.5+(h2(c,s)-.5)*jt-f;float e=dot(d,d);if(e<a){b=a;a=e;id=c;}else if(e<b)b=e;}return vec4(sqrt(a),sqrt(b),vec2(id));}`;

/* ---------- atmosféra (Rayleigh, Mie, ozon, vícenásobný rozptyl) ---------- */
C.atm = `
const float PI=3.14159265,Rg=6.360,Rt=6.460;uniform float uHaze;
void scat(float hk,out vec3 rs,out float ms,out vec3 ex){float a=exp(-hk/8.),b=exp(-hk/1.2)*uHaze;rs=vec3(5.802,13.558,33.1)*a;ms=3.996*b;ex=rs+ms+4.4*b*.25+vec3(.65,1.881,.085)*max(0.,1.-abs(hk-25.)/15.);}
float raySph(vec3 o,vec3 d,float r){float b=dot(o,d),c=dot(o,o)-r*r;if(c>0.&&b>0.)return -1.;float q=b*b-c;if(q<0.)return -1.;return q>b*b?-b+sqrt(q):-b-sqrt(q);}
float phR(float c){return .0596831*(1.+c*c);}
float phM(float c){const float g=.8;float k=.1193662*((1.-g*g)*(1.+c*c))/((2.+g*g)*pow(1.+g*g-2.*g*c,1.5));return min(k,3.5);}
vec2 lutUV(vec3 p,vec3 s){float h=length(p);return vec2(clamp(.5+.5*dot(s,p/h),0.,1.),clamp((h-Rg)/(Rt-Rg),0.,1.));}`;
G.FS_TRANS = `#include <atm>
in vec2 vUV;out vec4 o;void main(){float c=vUV.x*2.-1.,s=sqrt(1.-c*c);vec3 p=vec3(0,mix(Rg,Rt,vUV.y)+1e-5,0),d=vec3(0,c,-s);if(raySph(p,d,Rg)>0.){o=vec4(0);return;}float D=raySph(p,d,Rt),t=0.;vec3 T=vec3(1),r,e;float m;for(int i=0;i<40;i++){float n=(float(i)+.3)/40.*D,dt=n-t;t=n;scat((length(p+d*t)-Rg)*1000.,r,m,e);T*=exp(-dt*e);}o=vec4(T,1);}`;
G.FS_MS = `#include <atm>
uniform sampler2D uTr;in vec2 vUV;out vec4 o;
void main(){float c=vUV.x*2.-1.;vec3 sd=vec3(0,c,-sqrt(max(0.,1.-c*c))),p=vec3(0,mix(Rg+1e-4,Rt,vUV.y),0),L=vec3(0),F=vec3(0);const int S=8;
for(int i=0;i<S;i++)for(int j=0;j<S;j++){float th=PI*(float(i)+.5)/float(S),ph=acos(1.-2.*(float(j)+.5)/float(S));vec3 d=vec3(sin(ph)*sin(th),cos(ph),sin(ph)*cos(th));float a=raySph(p,d,Rt),g=raySph(p,d,Rg),D=g>0.?g:a,ct=dot(d,sd);vec3 l=vec3(0),f=vec3(0),T=vec3(1),r,e;float t=0.,m;
for(int k=0;k<20;k++){float n=(float(k)+.3)/20.*D,dt=n-t;t=n;vec3 q=p+d*t;scat((length(q)-Rg)*1000.,r,m,e);vec3 st=exp(-dt*e),sn=r+m;f+=T*(sn-sn*st)/e;vec3 sT=texture(uTr,lutUV(q,sd)).rgb,in_=(r*phR(-ct)+m*phM(ct))*sT;l+=(in_-in_*st)/e*T;T*=st;}
if(g>0.){vec3 h=p+g*d;if(dot(p,d)<.5*0.+1e9){h=normalize(h)*Rg;l+=T*.3/PI*max(0.,dot(normalize(h),sd))*texture(uTr,lutUV(h,sd)).rgb;}}F+=f/float(S*S);L+=l/float(S*S);}o=vec4(L/(1.-F),1);}`;
C.march = `#include <atm>
uniform sampler2D uTr,uMs;uniform vec3 uSkySun;
vec3 marchSky(vec3 p,vec3 d,vec3 s,float D,float N,out vec3 T){float ct=dot(d,s),mp=phM(ct),rp=phR(-ct),t=0.,m;vec3 L=vec3(0),r,e;T=vec3(1);for(float i=0.;i<N;i+=1.){float n=(i+.3)/N;n=n*n*D;float dt=n-t;t=n;vec3 q=p+d*t;scat((length(q)-Rg)*1000.,r,m,e);vec3 st=exp(-dt*e),sT=texture(uTr,lutUV(q,s)).rgb,M=texture(uMs,lutUV(q,s)).rgb,in_=r*(rp*sT+M)+m*(mp*sT+M);L+=(in_-in_*st)/e*T;T*=st;}return L;}`;
// panorama oblohy: u = azimut od slunce, v = výška (zhuštěno k obzoru)
C.skymap = `
vec2 skyUV(vec3 d,vec3 s){float el=asin(clamp(d.y,-1.,1.)),v=.5+.5*sign(el)*sqrt(abs(el)/1.5707963);vec2 a=normalize(d.xz+1e-6),b=normalize(s.xz+1e-6);float az=atan(a.x*b.y-a.y*b.x,dot(a,b));return vec2(az/6.2831853+.5,v);}
vec3 skyDir(vec2 u,vec3 s){float c=u.y*2.-1.,el=sign(c)*c*c*1.5707963,az=(u.x-.5)*6.2831853;vec2 b=normalize(s.xz+1e-6);float A=cos(az),B=sin(az);vec2 a=vec2(b.x*A+b.y*B,b.y*A-b.x*B);return vec3(a.x*cos(el),sin(el),a.y*cos(el));}`;
G.FS_SKY = `#include <march>
#include <skymap>
uniform float uAlt;in vec2 vUV;out vec4 o;void main(){vec3 s=uSkySun,d=skyDir(vUV,s),p=vec3(0,Rg+uAlt*1e-6+2e-5,0);float a=raySph(p,d,Rt),g=raySph(p,d,Rg);vec3 T,L=marchSky(p,d,s,g>0.?g:a,32.,T);if(g>0.){vec3 h=normalize(p+d*g);L+=T*.12/PI*(max(0.,dot(h,s))*texture(uTr,lutUV(h*Rg,s)).rgb+texture(uMs,lutUV(h*Rg,s)).rgb*6.);}o=vec4(L,1);}`;
// vzdušná perspektiva: 32 řezů vedle sebe
G.FS_AER = `#include <march>
uniform vec3 uCam;uniform mat4 uIVP;uniform float uAlt;in vec2 vUV;out vec4 o;void main(){float x=vUV.x*32.,sl=floor(x);vec2 q=vec2(fract(x),vUV.y);vec4 h=uIVP*vec4(q*2.-1.,.5,1.);vec3 d=normalize(h.xyz/h.w-uCam);float D=(sl+1.)/32.;D=D*D*.12;vec3 p=vec3(0,Rg+max(uAlt,30.)*1e-6,0);float g=raySph(p,d,Rg);if(g>0.)D=min(D,g+.02);vec3 T,L=marchSky(p,d,uSkySun,D,6.+sl*.5,T);o=vec4(L,dot(T,vec3(.333)));}`;
// ozáření plochy podle normály (obloha + odraz od země)
G.FS_IRR = `#include <skymap>
uniform sampler2D uSky;uniform vec3 uSunDir,uSunCol,uGnd,uOvc;uniform float uClA;in vec2 vUV;out vec4 o;
void main(){float el=(vUV.y-.5)*3.14159265,az=vUV.x*6.2831853;vec3 n=vec3(cos(el)*cos(az),sin(el),cos(el)*sin(az)),t=normalize(cross(abs(n.y)<.9?vec3(0,1,0):vec3(1,0,0),n)),b=cross(n,t),S=vec3(0),up=vec3(0);
for(int i=0;i<96;i++){float a=(float(i)+.5)/96.,r=sqrt(a),p=float(i)*2.3999632;vec3 d=t*r*cos(p)+b*r*sin(p)+n*sqrt(1.-a);if(d.y>-.02){vec3 L=texture(uSky,skyUV(d,uSunDir)).rgb*20.;L=mix(L,vec3(dot(L,vec3(.35,.45,.2)))*1.25+uSunCol*.012,.2+.45*uClA);S+=mix(L,uOvc*(1.+2.*max(d.y,0.))/2.4,uOvc.x>0.?1.:0.);}else S+=uGnd;}
o=vec4(S*3.14159265/96.,1);}`;

/* ---------- osvětlení ploch ---------- */
C.air = `
uniform vec3 uSunDir,uSunCol,uCam,uMistC;uniform sampler2D uAer;uniform mat4 uVPfar;uniform vec4 uMist;uniform float uFogK;
vec3 air(vec3 c,vec3 P){vec3 dv=P-uCam;float D=length(dv);if(uMist.x>0.){vec3 d=dv/D;float k=uMist.z,y0=uCam.y-uMist.y,dy=abs(d.y)<1e-4?1e-4:d.y,od=uMist.x*exp(-max(y0,-40.)*k)*(1.-exp(-min(D,uMist.w)*dy*k))/(dy*k),f=1.-exp(-max(od,0.));float g=pow(max(dot(d,uSunDir),0.),6.);c=mix(c,uMistC+uSunCol*g*.045,clamp(f,0.,1.));}
vec4 q=uVPfar*vec4(P,1.);vec2 s=clamp(q.xy/q.w*.5+.5,.02,.98);float z=sqrt(clamp(D*1e-6/.12,0.,1.))*32.-1.,a=floor(max(z,0.)),f=clamp(z-a,0.,1.);if(z<0.){vec4 A=textureLod(uAer,vec2(s.x/32.,s.y),0.);float t=clamp(z+1.,0.,1.);t*=t;return c*mix(1.,A.a,t)+A.rgb*20.*t*uFogK;}
vec4 A=textureLod(uAer,vec2((clamp(s.x,.016,.984)+min(a,31.))/32.,s.y),0.),B=textureLod(uAer,vec2((clamp(s.x,.016,.984)+min(a+1.,31.))/32.,s.y),0.);A=mix(A,B,f);return c*A.a+A.rgb*20.*uFogK;}`;
C.light = `#include <air>
uniform vec3 uHeadP,uHeadD,uHeadC;uniform sampler2D uIrr;uniform highp sampler2DShadow uSh0,uSh1;uniform mat4 uSM0,uSM1;uniform float uTime,uFlash,uShOn,uCsN;
vec3 irr(vec3 n){return texture(uIrr,vec2(atan(n.z,n.x)/6.2831853,asin(clamp(n.y,-1.,1.))/3.14159265+.5)).rgb;}
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
float shTap(sampler2DShadow s,vec3 q,float r,float a,int n){float v=0.,k=1./float(n);for(int i=0;i<n;i++){float t=(float(i)+.5)*k,an=a+float(i)*2.4;v+=texture(s,vec3(q.xy+vec2(cos(an),sin(an))*sqrt(t)*r,q.z));}return v*k;}
float shadow(vec3 P,vec3 N){if(uShOn<.5)return 1.;float a=ign(gl_FragCoord.xy)*6.2832,nl=1.-abs(dot(N,uSunDir));vec4 q=uSM0*vec4(P+N*(.006+.02*nl),1.);vec3 c=q.xyz*.5+.5;vec2 e=abs(c.xy-.5);float v=1.;
if(max(e.x,e.y)<.49&&c.z<1.)v=shTap(uSh0,vec3(c.xy,c.z-.00025),1.6/2048.,a,7);q=uSM1*vec4(P+N*(.12+.3*nl),1.);c=q.xyz*.5+.5;e=abs(c.xy-.5);if(max(e.x,e.y)<.49&&c.z<1.)v=min(v,shTap(uSh1,vec3(c.xy,c.z-.0006),1.5/1536.,a,5));return v*uCsN;}
vec3 aoCol(float ao,vec3 al){vec3 a=2.0404*al-.3324,b=-4.7951*al+.6417,c=2.7552*al+.6903;return max(vec3(ao),((ao*a+b)*ao+c)*ao);}
float ggx(float nh,float r){float a=r*r;a*=a;float d=nh*nh*(a-1.)+1.;return a/(3.14159*d*d);}
vec3 lit(vec3 P,vec3 N,vec3 al,float rough,float ao,float sv,float f0){vec3 Vd=normalize(uCam-P),H=normalize(Vd+uSunDir);float nl=max(dot(N,uSunDir),0.),nv=max(dot(N,Vd),.04);float s2=rough*rough*.6,A=1.-.5*s2/(s2+.33),B=.45*s2/(s2+.09);vec3 vp=normalize(Vd-N*nv),lp=normalize(uSunDir-N*nl+1e-5);float on=A+B*max(0.,dot(vp,lp))*sqrt(max(0.,(1.-nl*nl)*(1.-nv*nv)))/max(max(nl,nv),.05);
vec3 c=al/3.14159*uSunCol*nl*sv*on;float nh=max(dot(N,H),0.),vh=max(dot(Vd,H),0.),F=f0+(1.-f0)*pow(1.-vh,5.),k=(rough+1.);k=k*k/8.;c+=uSunCol*nl*sv*ggx(nh,max(rough,.12))*F/(4.*(nl*(1.-k)+k)*(nv*(1.-k)+k));
c+=al/3.14159*irr(N)*aoCol(ao,al);vec3 R=reflect(-Vd,N);float Fr=f0+(max(1.-rough,f0)-f0)*pow(1.-nv,5.);c+=irr(R)/3.14159*Fr*ao*(1.-rough*.6);
c+=al/3.14159*uFlash*max(0.,N.y*.4+.6)*ao;
if(uHeadC.x>0.){vec3 l=uHeadP-P;float d2=dot(l,l);l/=sqrt(d2);float cn=dot(-l,uHeadD),sp=smoothstep(.72,.97,cn)*.85+smoothstep(.2,.9,cn)*.07,nh2=max(dot(N,normalize(l+Vd)),0.);c+=uHeadC*sp/(d2+.35)*(al/3.14159*max(dot(N,l),0.)+ggx(nh2,max(rough,.25))*f0*.25)*mix(ao,1.,.5);}
return c;}
`;

/* ---------- skála: vrcholový shader ---------- */
C.wallH = G.SURF_GLSL + `uniform sampler2D uHr,uHm;uniform vec4 uRd,uMd;uniform float uFarY;
float rmask(vec2 r){vec2 e=smoothstep(vec2(0.),vec2(.09,.012),r)*smoothstep(vec2(1.),vec2(.91,.988),r);return e.x*e.y;}
float wallH(vec2 uv,float sc){vec2 r=(uv-uRd.xy)*uRd.zw,m=(uv-uMd.xy)*uMd.zw;float w=rmask(r),h=textureLod(uHm,m,max(0.,log2(sc*uMd.z*uMdW()))).r;if(w>0.)h=mix(h,textureLod(uHr,r,max(0.,log2(sc/.01))).r,w);return h;}`.replace('uMdW()', 'uMdN').replace('uniform float uFarY;', 'uniform float uFarY,uMdN;');
/* zvlněný vrchol: hřbítky, stupně a prohlubně, mimo místo výlezu. Stejný výpočet je v JS (G.topo). */
C.topo = `uniform vec4 uTp,uTq;
float topo(vec2 uv){float t=smoothstep(uTp.x,uTp.x+uTq.w*.33,uv.y);if(t<=0.||uTp.y<=0.)return 0.;float k=max(smoothstep(uTq.x,uTq.y,abs(uv.x)),smoothstep(uTp.x+uTq.z,uTp.x+uTq.w,uv.y));if(k<=0.)return 0.;vec2 p=uv*uTp.z;float a=gn(p*.043,61,0)*1.5+gn(p*.11,62,0)*.85,b=abs(gn(p*.23+a*.3,63,0)),c=gn(p*.62,64,0);return t*k*uTp.y*(a*1.9+.30*smoothstep(.02,.34,b)-.1+c*.03);}
float rim(vec2 uv){if(uTp.z>1.)return 0.;float s=smoothstep(uTp.x-19.,uTp.x-1.,uv.y);if(s<=0.)return 0.;float g=smoothstep(7.,17.,abs(uv.x));if(g<=0.)return 0.;float u=uv.x,a=gn(vec2(u*.029,3.7),65,0)*1.6+gn(vec2(u*.071,9.1),66,0)*.95,b=gn(vec2(u*.19,5.3),67,0);return s*g*uTp.y*(a*3.1+.55*smoothstep(-.14,.14,b)+.12*b);}`;
G.VS_WALL = `#include <noise>
#include <wallH>
#include <topo>
layout(location=0) in vec2 aG;uniform vec4 uLv;uniform mat4 uVP;uniform float uGN;out vec2 vUV;out vec3 vPos,vN,vTu,vTv;out float vH;
void main(){vec2 g=aG;vec2 e=abs(g-uGN*.5)/(uGN*.5);float al=smoothstep(.78,.96,max(e.x,e.y));g-=fract(g*.5)*2.*al;vec2 uv=uLv.xy+g*uLv.z;vec3 P,Tu,Tv,N;baseSurf(uv,P,Tu,Tv,N);float h=wallH(uv,uLv.z*(1.+al))+topo(uv);P.y+=rim(uv);vUV=uv;vH=h;vPos=P+N*h;vN=N;vTu=Tu;vTv=Tv;gl_Position=uVP*vec4(vPos,1.);}`;
G.FS_DEPTH = `void main(){}`;

/* ---------- pečení detailní dlaždice (1,6 m, 0,8 mm na texel) ---------- */
C.det = `#include <noise>
uniform int uGeo;const float TS=1.6;
struct Dt{float h;vec3 c;float r;};
Dt det(vec2 p){Dt o;o.c=vec3(.5);o.r=.85;
if(uGeo==0){ // pískovec: zrna křemene, jamky
 vec4 g=vor(p*520.,3,520,.9);vec3 k=h3(ivec2(g.zw),5);vec4 pv=vor(p*30.,9,30,1.),pw=vor(p*74.,19,74,1.);float lo=fb(p*24.,11,5,24),mi=fb(p*96.,12,3,96),ps=h1(ivec2(pv.zw),12),pt=h1(ivec2(pw.zw),13),pit=smoothstep(.36*ps,.04,pv.x)*step(.80,ps)+.6*smoothstep(.40*pt,.05,pw.x)*step(.66,pt);
 o.h=.00016*(1.-g.x*1.2)*(.5+k.y)+.0030*lo+.0011*mi-.0030*pit;o.c=.5*mix(vec3(1.02,1.,.96),vec3(.97,.99,1.),k.x)*(.95+.10*k.z)*(1.+.30*lo+.16*mi)*(1.-.20*pit);o.r=.93;
}else if(uGeo==1){ // žula: živec, křemen, biotit, vyrostlice draselného živce
 vec2 w=p+.0016*vec2(gn(p*300.,1,300),gn(p*300.,2,300));vec4 g=vor(w*300.,3,300,1.),f=vor(w*58.,8,58,.9);vec3 k=h3(ivec2(g.zw),5),kf=h3(ivec2(f.zw),6);float e=smoothstep(.0,.16,g.y-g.x);
 vec3 c;float h,r=.72;if(k.x<.34){c=vec3(.66,.65,.65)*(.8+.3*k.y);h=.0002;r=.42;}else if(k.x<.72){c=vec3(1.06,1.05,1.02)*(.9+.2*k.y);h=.00035;}else if(k.x<.9){c=vec3(1.08,.98,.9)*(.9+.2*k.y);h=.0003;}else{c=vec3(.13,.125,.12)*(.7+.9*k.y);h=-.0011;r=.38;}
 h+=.00045*(k.z-.5);if(kf.x>.74){vec2 cc=(vec2(ivec2(f.zw))+.5);float an=kf.y*3.14;vec2 d=fract(w-0.)*58.-cc-(h2(ivec2(f.zw),8)-.5)*.9;d-=58.*round(d/58.);d=mat2(cos(an),sin(an),-sin(an),cos(an))*d;float q=max(abs(d.x)/.30,abs(d.y)/.19);float m=smoothstep(1.08,.9,q);c=mix(c,vec3(1.16,1.06,.98)*(.94+.08*gn(p*400.,4,400)),m);h=mix(h,.0014,m);r=mix(r,.55,m);}
 float lo=fb(p*20.,11,4,20);o.h=h*e+.0008*lo;o.c=.5*c*mix(.82,1.,e)*(1.+.1*lo);o.r=r;
}else{ // vápenec: ostré jamky, jemné škrapy, prasklinky
 float a=fb(p*34.,11,5,34),b=1.-abs(fb(p*60.,21,4,60))*2.2,v=vor(p*110.,9,110,.95).x,v2=vor(p*42.,10,42,.95).x,cr=smoothstep(.035,.0,abs(gn(p*9.+.35*gn(p*31.,3,31),14,9)));float pit=smoothstep(.38,.08,v),p2=smoothstep(.36,.06,v2)*step(.55,h1(ivec2(vor(p*42.,10,42,.95).zw),3));
 if(uGeo==3){pit*=.45;p2*=.5;cr=max(cr,smoothstep(.03,.0,abs(gn(p*17.+.3*gn(p*43.,5,43),19,17))));}
 o.h=.0026*a+.0011*b-.0009*pit-.0022*p2-.0006*cr;float bl=step(.988,h1(ivec2(floor(p*900.)),4));o.c=.5*vec3(1.,1.,.99)*(1.+.3*a+.1*(b-.5))*(1.-.05*pit)*(1.-.10*p2)*(1.-.10*cr)*(1.-.15*bl);o.r=.8;}
return o;}`;
/* mikrostruktura: 0,16 až 0,31 mm na bod */
G.FS_MIC = `#include <noise>
uniform int uGeo;in vec2 vUV;out vec4 o;
vec2 mic(vec2 p){if(uGeo==0){vec4 g=vor(p*230.,3,230,.95),g2=vor(p*340.,4,340,.95);vec3 k=h3(ivec2(g.zw),5),k2=h3(ivec2(g2.zw),6);float lo=fb(p*11.,11,5,11),a=sqrt(max(0.,1.-g.x*g.x*2.4))*(.62+.5*k.y),b=sqrt(max(0.,1.-g2.x*g2.x*2.4))*(.45+.4*k2.y);vec3 q=a>b?k:k2;float h=max(a,b),l=.82+.30*q.z;if(q.x>.88)l*=1.30;else if(q.x<.05)l*=.62;l*=1.-.50*smoothstep(.62,.12,h);return vec2(h*.30+lo*.85,l*(1.+.22*lo));}
if(uGeo==1){vec2 w=p+.0035*vec2(gn(p*46.,1,46),gn(p*46.,2,46));vec4 g=vor(w*62.,3,62,1.),f=vor(w*210.,8,210,1.);vec3 k=h3(ivec2(g.zw),5),kf=h3(ivec2(f.zw),6);float e=smoothstep(.0,.10,g.y-g.x),lo=fb(p*9.,11,4,9),l,h;if(k.x<.30){l=.74+.12*kf.x;h=.05+.05*kf.y;}else if(k.x<.84){float an=k.y*6.283;l=1.10+.10*k.z+.05*sin(dot(p,vec2(cos(an),sin(an)))*820.)*step(.4,k.z)+.05*(kf.x-.5);h=.22+.10*sin(dot(p,vec2(cos(an),sin(an)))*410.)*step(.4,k.z)+.05*kf.y;}else{l=.20+.22*kf.x;h=-.45+.25*kf.y;}if(kf.z>.94&&k.x<.84){l=.24;h-=.3;}return vec2(h*mix(.3,1.,e)+.8*lo-.18*(1.-e),l*mix(.80,1.,e)*(1.+.12*lo));}
float a=fb(p*20.,11,6,20),b=fb(p*70.,21,4,70),v=vor(p*90.,9,90,1.).x,r=1.-abs(gn(p*13.+.5*gn(p*40.,3,40),14,13))*2.;float pit=smoothstep(.30,.05,v)*step(.45,h1(ivec2(vor(p*90.,9,90,1.).zw),3)),vn=smoothstep(.985,1.,1.-abs(gn(p*4.+.3*gn(p*17.,5,17),24,4)));return vec2(1.7*a+.70*b-.30*pit+.35*r*r,(1.+.34*a+.18*b)*(1.-.12*pit)*(1.+.16*vn));}
void main(){float e=1./1024.,S=uGeo==0?160.:320.;vec2 d=mic(vUV),x=mic(vUV+vec2(e,0)),y=mic(vUV+vec2(0,e));float k=1./(e*S);vec3 n=normalize(vec3((d.x-x.x)*k,(d.x-y.x)*k,1.));o=vec4(n.xy*.5+.5,clamp(d.y*.5,0.,1.),clamp(.5+d.x*.25,0.,1.));}`;
G.FS_DET = `#include <det>
in vec2 vUV;layout(location=0) out vec4 a;layout(location=1) out vec4 b;void main(){float e=1./2048.;Dt d=det(vUV),x=det(vUV+vec2(e,0)),y=det(vUV+vec2(0,e));float k=1./(e*TS);vec3 n=normalize(vec3((d.h-x.h)*k,(d.h-y.h)*k,1.));a=vec4(d.c,clamp(.5+d.h*120.,0.,1.));b=vec4(n.xy*.5+.5,d.r,1.);}`;

/* ---------- pečení normál cesty (5 mm) a barev ---------- */
C.bic = `float bic(sampler2D t,vec2 uv,vec2 sz){vec2 p=uv*sz-.5,i=floor(p),f=p-i,g=1.-f;vec2 w0=g*g*g/6.,w1=2./3.-.5*f*f*(2.-f),w2=2./3.-.5*g*g*(2.-g),w3=f*f*f/6.,s0=w0+w1,s1=w2+w3;vec2 a=(i-.5+w1/s0)/sz+0./sz,b=(i+1.5+w3/s1)/sz;a=(i-1.+w1/s0+.5)/sz;b=(i+1.+w3/s1+.5)/sz;return mix(mix(textureLod(t,vec2(b.x,b.y),0.).r,textureLod(t,vec2(a.x,b.y),0.).r,s0.x),mix(textureLod(t,vec2(b.x,a.y),0.).r,textureLod(t,vec2(a.x,a.y),0.).r,s0.x),s0.y);}`;
C.fine = `#include <noise>
uniform int uGeo;float fineH(vec2 p,vec4 m){if(uGeo==0){float a=(m.a-.5)*.9,q=p.y*cos(a)+p.x*sin(a)+.02*gn(p*2.2,3,0);float z=smoothstep(-.35,.35,gn(p*.8,8,0));return .0015*z*gn(vec2(p.x*1.6,q*48.),5,0)+.0005*z*gn(vec2(p.x*4.,q*115.),6,0)+.0010*gn(p*38.,7,0)+.0011*gn(p*17.,9,0);}
if(uGeo==1)return .0007*gn(p*26.,3,0)+.0009*gn(p*9.,4,0);float r=1.-abs(gn(p*vec2(26.,17.),3,0))*2.;return .0021*r+.0016*gn(p*42.,4,0)+.0010*gn(p*85.,5,0);}`;
G.FS_RA = `uniform sampler2D uMk,uAO;in vec2 vUV;out vec4 o;void main(){o=vec4(textureLod(uAO,vUV,0.).r,textureLod(uMk,vUV,0.).r,0.,1.);}`;
G.FS_RN = `#include <fine>
#include <bic>
uniform sampler2D uHr,uMk,uAO;uniform vec4 uDom;in vec2 vUV;out vec4 o;void main(){vec2 sz=vec2(textureSize(uHr,0)),e=1./vec2(uDom.zw)*.005;vec2 w=uDom.xy+vUV*uDom.zw;vec4 m=textureLod(uMk,vUV,0.);float c=bic(uHr,vUV,sz)+fineH(w,m),x=bic(uHr,vUV+vec2(e.x,0),sz)+fineH(w+vec2(.005,0),m),y=bic(uHr,vUV+vec2(0,e.y),sz)+fineH(w+vec2(0,.005),m);vec3 n=normalize(vec3((c-x)/.005,(c-y)/.005,1.));o=vec4(n.xy*.5+.5,textureLod(uAO,vUV,0.).r,m.r);}`;
C.rockcol = `#include <noise>
uniform int uGeo;uniform vec3 uVar;
vec3 rockCol(vec2 p,vec4 m,float ao,float top,out float gl){float n1=fb(p*1.7,31,4,0),n2=fb(p*7.,41,4,0),n3=gn(p*31.,51,0);vec3 c;gl=.0;
if(uGeo==0){vec3 fr=mix(vec3(.47,.345,.205),vec3(.56,.46,.32),clamp(.5+n1*1.3,0.,1.));fr=mix(fr,vec3(.62,.54,.415),uVar.x*.75);fr=mix(fr,vec3(.50,.335,.165),uVar.y*.45);float bd=(m.a-.5);fr*=1.+.16*bd+.12*n2;
 c=mix(fr,vec3(.385,.165,.06)*(1.+.5*n2),clamp(m.g*1.05*(1.+n2),0.,1.)*.82);vec3 pat=mix(vec3(.125,.12,.112),vec3(.23,.215,.19),clamp(.5+n1+n2*.8,0.,1.));float st=gn(vec2(p.x*13.,p.y*.35),61,0)+.5*gn(vec2(p.x*37.,p.y*.8),62,0);float pk=clamp(m.r*(1.15+.6*n2)+m.r*(1.-m.r)*st*1.6,0.,1.);c=mix(c,pat,pk*mix(.78,.9,uVar.y));
 float li=smoothstep(.35,.75,m.b+n2*.35+n3*.12);c=mix(c,mix(vec3(.25,.255,.175),vec3(.36,.36,.29),clamp(.5+n3,0.,1.)),li*.6);c=mix(c,vec3(.115,.145,.05),top*smoothstep(-.1,.35,n1+.25)*.8);c*=mix(.62,1.,ao);
}else if(uGeo==1){c=mix(vec3(.47,.455,.43),vec3(.56,.53,.49),clamp(.5+n1,0.,1.));c=mix(c,vec3(.56,.44,.29),m.g*.62*clamp(.7+n2,0.,1.));float dk=smoothstep(.62,.95,m.a),en=smoothstep(.35,.1,m.a);c=mix(c,vec3(.68,.655,.62),dk*.7);c=mix(c,vec3(.15,.15,.155),en*.85);
 float st=gn(vec2(p.x*15.,p.y*.22),61,0)+.5*gn(vec2(p.x*43.,p.y*.5),62,0);float s=clamp(m.r*(1.1+.8*n2)+m.r*(1.-m.r)*st*2.,0.,1.);c=mix(c,vec3(.075,.075,.073),s*.88);gl=s*.25;float li=smoothstep(.55,.85,m.b+n2*.4+n3*.15);c=mix(c,vec3(.29,.31,.17),li*.5);c=mix(c,vec3(.17,.19,.07),top*.35*smoothstep(0.,.4,n1+.1));c*=mix(.6,1.,ao);
}else if(uGeo==2){c=mix(vec3(.47,.47,.455),vec3(.60,.595,.565),clamp(.5+n1*1.3,0.,1.));c=mix(c,vec3(.235,.25,.265),clamp(m.r*(1.05+n2),0.,1.)*.78);c=mix(c,vec3(.52,.31,.145)*(1.+.5*n2),m.g*.72*clamp(.8+n1,0.,1.));c=mix(c,vec3(.70,.69,.655),smoothstep(.45,.85,m.b+n2*.3)*.55);c=mix(c,vec3(.80,.79,.77),step(.9,m.a)*.8);
 c=mix(c,vec3(.27,.135,.07),smoothstep(.5,.18,ao)*.55);c=mix(c,vec3(.16,.19,.07),top*smoothstep(.05,.4,n1+.1)*.6);c*=mix(.62,1.,ao);gl=.12;
}else{c=mix(vec3(.42,.405,.375),vec3(.56,.54,.50),clamp(.5+n1*1.3,0.,1.));c=mix(c,vec3(.55,.40,.215),m.g*.72);c=mix(c,vec3(.13,.132,.137),clamp(m.r*(1.05+n2),0.,1.)*.74);c=mix(c,vec3(.64,.625,.59),smoothstep(.45,.85,m.b+n2*.35)*.5);c=mix(c,vec3(.33,.30,.25)*(1.+n3*.6),top*.75);c=mix(c,vec3(.17,.20,.08),top*smoothstep(.1,.4,n1)*.5);c*=mix(.58,1.,ao);}
return c;}`;
G.FS_RC = `#include <rockcol>
uniform sampler2D uHr,uMk,uAO;uniform vec4 uDom;in vec2 vUV;out vec4 o;float curv(float r){vec2 k=r/uDom.zw;float s=0.;for(int i=0;i<8;i++){float a=float(i)*.7854+.3;s+=textureLod(uHr,vUV+vec2(cos(a),sin(a))*k,0.).r;}return (textureLod(uHr,vUV,0.).r-s/8.)/r;}void main(){vec2 e=1.6/vec2(textureSize(uHr,0));float d=e.y*uDom.w;float gy=(textureLod(uHr,vUV+vec2(0,e.y),0.).r-textureLod(uHr,vUV-vec2(0,e.y),0.).r)/(2.*d);float top=smoothstep(.8,2.4,-gy),g;vec3 c=rockCol(uDom.xy+vUV*uDom.zw,textureLod(uMk,vUV,0.),textureLod(uAO,vUV,0.).r,top,g);float q=clamp(curv(.016)*1.7,-1.,1.)*.50+clamp(curv(.045)*1.9,-1.,1.)*.62+clamp(curv(.13)*1.7,-1.,1.)*.42;float und=smoothstep(.25,1.5,gy),lip=smoothstep(.35,1.6,-gy)*(1.-top*.6);c*=(1.+.46*clamp(q,0.,1.1))*(1.-.60*clamp(-q,0.,1.15))*(1.-.30*und)*(1.+.13*lip);o=vec4(sqrt(clamp(c,0.,1.)),g);}`;
G.FS_MN = `uniform sampler2D uHr;uniform float uD;in vec2 vUV;out vec4 o;void main(){vec2 e=1./vec2(textureSize(uHr,0));float c=texture(uHr,vUV).r,x=texture(uHr,vUV+vec2(e.x,0)).r-texture(uHr,vUV-vec2(e.x,0)).r,y=texture(uHr,vUV+vec2(0,e.y)).r-texture(uHr,vUV-vec2(0,e.y)).r;float a=0.;for(int i=0;i<12;i++){float t=float(i)*2.4,r=1.+float(i)*.8;a+=max(0.,texture(uHr,vUV+e*vec2(cos(t),sin(t))*r).r-c)/(r*uD);}vec3 n=normalize(vec3(-x/(2.*uD),-y/(2.*uD),1.));o=vec4(n.xy*.5+.5,1./(1.+a*.22),1.);}`;

/* ---------- skála: pixelový shader ---------- */
G.FS_WALL = `#include <noise>
#include <light>
#include <topo>
uniform sampler2D uHr,uHm,uRC,uRN,uRA,uMC,uMN,uDa,uDn,uPaint,uMi;uniform vec4 uRd,uMd;uniform int uGeo;uniform float uWet,uFarS,uPolish,uQ,uAlpha;uniform vec3 uTint;uniform vec4 uHint;
in vec2 vUV;in vec3 vPos,vN,vTu,vTv;in float vH;out vec4 o;
float rmask(vec2 r){vec2 e=smoothstep(vec2(0.),vec2(.09,.012),r)*smoothstep(vec2(1.),vec2(.91,.988),r);return e.x*e.y;}
vec4 vt(sampler2D t,vec2 p,float k,vec2 dx,vec2 dy){float l=k*8.,f=fract(l),i=floor(l);vec2 a=sin(vec2(3.,7.)*i),b=sin(vec2(3.,7.)*(i+1.));return mix(textureGrad(t,p+a,dx,dy),textureGrad(t,p+b,dx,dy),smoothstep(.2,.8,f));}
void main(){vec2 r=(vUV-uRd.xy)*uRd.zw,m=(vUV-uMd.xy)*uMd.zw;float w=rmask(r),D=distance(uCam,vPos);
float gz=abs(dot(normalize(cross(dFdx(vPos),dFdy(vPos))),normalize(vN))),bs=clamp(log2(1./max(gz,.1))*1.35-.25,0.,4.)*(1.-smoothstep(3.,9.,D));vec4 mc=texture(uMC,m,bs),mn=texture(uMN,m,bs*.6);vec3 al=mc.rgb;vec3 tn=vec3(mn.xy*2.-1.,0.);float ao=mn.z,gl=mc.a,H=vH,run=.3;
if(w>0.){vec4 a=texture(uRC,r,bs),b=vec4(texture(uRN,r,bs*.6).xy,texture(uRA,r,bs*.6).xy);al=mix(al,a.rgb,w);gl=mix(gl,a.a,w);tn=mix(tn,vec3(b.xy*2.-1.,0.),w);ao=mix(ao,b.z,w);run=mix(run,b.a,w);}
al*=al;tn.xy*=1.22;ao=pow(ao,1.45);tn.z=sqrt(max(.02,1.-dot(tn.xy,tn.xy)));tn=normalize(tn);vec3 Tu=normalize(vTu),Tv=normalize(vTv),N=normalize(vN);if(uTp.y>0.&&vUV.y>uTp.x){float e=.30/uTp.z,t0=topo(vUV),ry=smoothstep(.5,.9,N.y);N=normalize(N-Tu*(topo(vUV+vec2(e,0.))-t0+ry*(rim(vUV+vec2(e,0.))-rim(vUV)))/e-Tv*(topo(vUV+vec2(0.,e))-t0)/e);}
// detail ve třech průmětech
vec3 wt=pow(abs(tn),vec3(5.));wt/=wt.x+wt.y+wt.z;const float S=1./1.6;vec2 pf=vUV*S,ps=vec2(vH,vUV.y)*S,pt=vec2(vUV.x,vH)*S;vec2 dx=dFdx(pf),dy=dFdy(pf);float kn=gn(vUV*.9,71,0)*.5+.5;
vec4 da=vt(uDa,pf,kn,dx,dy)*wt.z,dn=vt(uDn,pf,kn,dx,dy)*wt.z;if(wt.x>.06){da+=texture(uDa,ps)*wt.x;dn+=texture(uDn,ps)*wt.x;}else{da/=max(1.-wt.x,.01);dn/=max(1.-wt.x,.01);}if(wt.y>.06){da+=texture(uDa,pt)*wt.y;dn+=texture(uDn,pt)*wt.y;}else{da/=max(1.-wt.y,.01);dn/=max(1.-wt.y,.01);}
vec4 d2=texture(uDa,vUV*S*.137+.37),n2=texture(uDn,vUV*S*.137+.37);float far=smoothstep(5.,40.,D);
vec3 dc=da.rgb*2.;al*=mix(dc,vec3(1.),far*.5)*mix(1.,d2.g*2.,.07+.50*far);float cav=clamp(.5+da.a,0.,1.3);vec2 dd=(dn.xy*2.-1.)*mix(uGeo==1?1.10:1.70,.35,far)+(n2.xy*2.-1.)*(.42+.42*far);
float mk=1.-smoothstep(.9,3.4,D);if(mk>0.){vec2 q=(wt.z>.5?vUV:wt.x>wt.y?vec2(vH,vUV.y):vec2(vUV.x,vH))*(uGeo==0?6.25:3.125);vec4 mi=mix(texture(uMi,q),texture(uMi,mat2(.8,.6,-.6,.8)*q*.83+.31),smoothstep(.35,.65,gn(vUV*7.,72,0)*.5+.5));al*=mix(1.,mi.z*2.,mk*.9);dd+=(mi.xy*2.-1.)*mk*(uGeo==0?.95:uGeo==1?.55:.85);cav*=mix(1.,.72+.56*mi.a,mk);}
float rough=mix(.9,dn.z,.8);tn=normalize(vec3(tn.xy+dd*tn.z,tn.z));vec3 n=normalize(Tu*tn.x+Tv*tn.y+N*tn.z);
float tp=smoothstep(.55,.82,N.y);if(uTp.y>0.&&vUV.y>uTp.x+1.5)tp=smoothstep(.70,.90,N.y);if(tp>0.){vec2 q=vPos.xz;float a=fb(q*.55,81,4,0),b=fb(q*2.6,82,4,0),c=gn(q*23.,83,0);vec3 t=uGeo==0?mix(vec3(.30,.27,.215),vec3(.40,.375,.31),clamp(.5+b,0.,1.)):uGeo==1?mix(vec3(.36,.345,.32),vec3(.46,.44,.41),clamp(.5+b,0.,1.)):mix(vec3(.37,.365,.34),vec3(.50,.49,.46),clamp(.5+b,0.,1.));t=mix(t,uGeo==0?vec3(.15,.15,.11):vec3(.2,.2,.17),smoothstep(-.05,.3,a)*.6);float gr=smoothstep(.12,.3,a+.35*b+.12*c-.05+uTp.w);t=mix(t,vec3(.075,.085,.030)*(1.+.8*c),gr*.85);al=mix(al,t*(1.+.35*c)*mix(vec3(1.),dc,.6),tp);rough=mix(rough,.92,tp);}
float big=fb(vUV*.021,91,3,0);al*=1.+big*.5*uFarS;al*=uTint;
// magnézium, krev, mokro
vec4 pn=w>0.?texture(uPaint,r)*w:vec4(0);float chk=clamp(pn.r*(.55+1.1*smoothstep(.35,.7,da.a)),0.,1.);al=mix(al,vec3(.82,.81,.79),chk*.8);float wr=pn.a*(.55+.6*smoothstep(.3,.7,da.a));al=mix(al,al*vec3(1.42,1.36,1.24)+vec3(.030,.026,.020),clamp(wr,0.,1.));rough=mix(rough,.74,wr*.6);float bl=clamp(pn.g*(.6+.9*da.a),0.,1.);al=mix(al,vec3(.20,.012,.008),bl*.9);rough=mix(rough,.35,bl);rough=mix(rough,.44,smoothstep(.25,.95,gl)*uPolish*smoothstep(.55,.9,wt.z));
float wet=clamp(max(uWet*1.35-(1.-run)*.55*(1.-uWet),pn.b)*(.75+.5*(1.-da.a)),0.,1.);al*=mix(1.,uGeo==0?.42:.5,wet);rough=mix(rough,.17,wet*(.55+.45*run));if(wet>.05)n=normalize(mix(n,N,wet*.25));
// vlastní stín reliéfu
float sv=1.;vec3 L=vec3(dot(uSunDir,Tu),dot(uSunDir,Tv),dot(uSunDir,N));float lt=length(L.xy);if(uSunCol.x+uSunCol.y>.001){sv=smoothstep(-.12,.03,L.z);if(sv>0.&&w>.5&&lt>.02){vec2 dir=L.xy/lt;float sl=max(L.z,.0)/lt,h0=textureLod(uHr,r,0.).r+.0015,oc=0.,j=.5+(ign(gl_FragCoord.xy)-.5)*.42;int ns=uQ>1.5?12:7;for(int i=0;i<ns;i++){float s=.008*pow(uQ>1.5?1.42:1.75,float(i)+j);float hh=textureLod(uHr,r+dir*s*uRd.zw,log2(max(1.,s*22.))).r;oc=max(oc,(hh-h0-s*sl)/(s*.22+.0015));}sv*=1.-smoothstep(0.,1.25,oc);}if(sv>0.)sv*=shadow(vPos,N);}
vec3 kd=normalize(vec3(0.,.85,0.)+N*.45+vec3(uSunDir.x,0.,uSunDir.z)*.35);float rl=clamp(1.+1.5*dot(n-N,kd),.42,1.75);
vec3 c=lit(vPos,n,al,rough,min(ao*clamp(mix(1.,cav,1.7),.30,1.)*mix(rl,1.,sv*.55),1.35),sv,mix(.035,.05,wet));
if(uGeo==1&&sv>0.&&D<7.){vec3 k=h3(ivec2(floor(vUV*420.)),5);vec3 gN=normalize(n+(k-.5)*.9);float g=pow(max(dot(reflect(-uSunDir,gN),normalize(uCam-vPos)),0.),160.);c+=uSunCol*g*step(.9,k.x)*sv*.5*(1.-D/7.);}
if(uHint.w>0.){float q=distance(vPos,uHint.xyz);c*=1.+uHint.w*.5*exp(-q*q/.006);}
o=vec4(air(c,vPos),1.);}`;
