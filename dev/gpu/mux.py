import json,struct,sys,pathlib
P=sys.argv[3]+'-' if len(sys.argv)>3 else ''
d=pathlib.Path(sys.argv[1]);out=sys.argv[2];j=json.loads((d/(P+'video.json')).read_text());data=(d/(P+'video.bin')).read_bytes()
S=j['sizes'];n=len(S);w,h,fps=j['w'],j['h'],j['fps'];assert sum(S)==len(data)
u32=lambda *a:struct.pack('>%dI'%len(a),*a);u16=lambda *a:struct.pack('>%dH'%len(a),*a)
box=lambda t,*b:(lambda p:u32(len(p)+8)+t.encode()+p)(b''.join(b));full=lambda t,f,*b:box(t,u32(f),*b)
mat=u32(0x10000,0,0,0,0x10000,0,0,0,0x40000000);ts=fps*512;dur=n*512;ms=n*1000//fps
avc1=box('avc1',bytes(6),u16(1),bytes(16),u16(w,h),u32(0x480000,0x480000,0),u16(1),bytes(32),u16(24,0xffff),box('avcC',bytes(j['desc'])))
def moov(off):
    stbl=box('stbl',full('stsd',0,u32(1),avc1),full('stts',0,u32(1,n,512)),full('stss',0,u32(len(j['keys']),*[k+1 for k in j['keys']])),full('stsc',0,u32(1,1,n,1)),full('stsz',0,u32(0,n,*S)),full('stco',0,u32(1,off)))
    minf=box('minf',full('vmhd',1,bytes(8)),box('dinf',full('dref',0,u32(1),full('url ',1))),stbl)
    mdia=box('mdia',full('mdhd',0,u32(0,0,ts,dur),u16(0x55c4,0)),full('hdlr',0,u32(0),b'vide',bytes(12),b'video\0'),minf)
    trak=box('trak',full('tkhd',3,u32(0,0,1,0,ms),bytes(8),u16(0,0,0,0),mat,u32(w<<16,h<<16)),mdia)
    return box('moov',full('mvhd',0,u32(0,0,1000,ms,0x10000),u16(0x100,0),bytes(8),mat,bytes(24),u32(2)),trak)
ft=box('ftyp',b'isom',u32(512),b'isomiso2avc1mp41');m=moov(0);m=moov(len(ft)+len(m)+8)
pathlib.Path(out).write_bytes(ft+m+box('mdat',data));print(n,'frames',round(n/fps,1),'s',round(len(data)/1e6,1),'MB')
