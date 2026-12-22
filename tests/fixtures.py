# Genera los archivos de prueba de tests/fixtures (necesita ffmpeg en el PATH).
import struct,zipfile,gzip,subprocess,os
os.makedirs(os.path.join(os.path.dirname(__file__),'fixtures'),exist_ok=True); os.chdir(os.path.join(os.path.dirname(__file__),'fixtures'))
V='-f lavfi -i testsrc2=size=320x240:rate=25:duration=2'; A=' -f lavfi -i sine=frequency=440:duration=2:sample_rate=44100'
X='-c:v libkvazaar -pix_fmt yuv420p'
def ff(a):
  r=subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y']+a.split(),capture_output=True,text=True)
  if r.returncode: print('FFMPEG',a[-40:],r.stderr[-200:])
ff(f'{V}{A} {X} -c:a aac hevc.mp4'); ff(f'{V} {X} raw.h265'); ff(f'{V}{A} -c:v libvpx-vp9 -c:a libopus vp9.webm')
ff(f'{V}{A} -c:v libtheora -c:a libvorbis -f ogg clip.ogm'); ff(f'{V} -c:v mpeg1video clip.m1v')
ff('-f lavfi -i testsrc2=size=160x120:rate=8:duration=1 anim.gif'); ff('-f lavfi -i testsrc2=size=160x120:rate=8:duration=1 -f apng anim.apng')
ff('-f lavfi -i sine=duration=2:sample_rate=8000 -c:a libopencore_amrnb voz.amr')
ff(f'-f lavfi -i testsrc2=size=640x480 -frames:v 1 {X} -tag:v hvc1 still.mp4')
B=lambda t,d:struct.pack('>I',len(d)+8)+t+d
F=lambda t,v,f,d:B(t,bytes([v])+f.to_bytes(3,'big')+d)
m=open('still.mp4','rb').read()
def box(n):
  i=m.index(n); return m[i+4:i-4+struct.unpack('>I',m[i-4:i])[0]]
hvcc,dat=box(b'hvcC'),box(b'mdat')
ftyp=B(b'ftyp',b'heic\0\0\0\0mif1heic')
def meta(off):
  return F(b'meta',0,0,F(b'hdlr',0,0,b'\0\0\0\0pict'+b'\0'*13)+F(b'pitm',0,0,b'\0\1')+F(b'iinf',0,0,b'\0\1'+F(b'infe',2,0,b'\0\1\0\0hvc1\0'))+F(b'iloc',0,0,b'\x44\0\0\1\0\1\0\0\0\1'+struct.pack('>II',off,len(dat)))+B(b'iprp',B(b'ipco',B(b'hvcC',hvcc)+F(b'ispe',0,0,struct.pack('>II',640,480)))+F(b'ipma',0,0,struct.pack('>I',1)+b'\0\1\2\x81\2')))
off=len(ftyp)+len(meta(0))+8
open('foto.heic','wb').write(ftyp+meta(off)+B(b'mdat',dat)); os.remove('still.mp4')
v=[(0,0,0),(1,0,0),(0,1,0),(0,0,1)]; t=[(0,2,1),(0,1,3),(0,3,2),(1,2,3)]
P=' '.join('%g %g %g'%p for p in v); I=' '.join('%d %d %d'%p for p in t)
open('t.xyz','w').write('\n'.join('%g %g %g'%p for p in v))
open('t.vtk','w').write('# vtk DataFile Version 3.0\nt\nASCII\nDATASET POLYDATA\nPOINTS 4 float\n'+'\n'.join('%g %g %g'%p for p in v)+'\nPOLYGONS 4 16\n'+'\n'.join('3 %d %d %d'%x for x in t)+'\n')
open('t.wrl','w').write('#VRML V2.0 utf8\nShape { geometry IndexedFaceSet { coord Coordinate { point [ '+', '.join('%g %g %g'%p for p in v)+' ] } coordIndex [ '+', '.join('%d, %d, %d, -1'%x for x in t)+' ] } }\n')
open('t.pcd','w').write('# .PCD v.7\nVERSION .7\nFIELDS x y z\nSIZE 4 4 4\nTYPE F F F\nCOUNT 1 1 1\nWIDTH 4\nHEIGHT 1\nVIEWPOINT 0 0 0 1 0 0 0\nPOINTS 4\nDATA ascii\n'+'\n'.join('%g %g %g'%p for p in v)+'\n')
open('t.dae','w').write(f'<?xml version="1.0"?><COLLADA xmlns="http://www.collada.org/2005/11/COLLADASchema" version="1.4.1"><asset><up_axis>Y_UP</up_axis></asset><library_geometries><geometry id="g"><mesh><source id="p"><float_array id="pa" count="12">{P}</float_array><technique_common><accessor source="#pa" count="4" stride="3"><param name="X" type="float"/><param name="Y" type="float"/><param name="Z" type="float"/></accessor></technique_common></source><vertices id="v"><input semantic="POSITION" source="#p"/></vertices><triangles count="4"><input semantic="VERTEX" source="#v" offset="0"/><p>{I}</p></triangles></mesh></geometry></library_geometries><library_visual_scenes><visual_scene id="s"><node id="n"><instance_geometry url="#g"/></node></visual_scene></library_visual_scenes><scene><instance_visual_scene url="#s"/></scene></COLLADA>')
z=zipfile.ZipFile('t.3mf','w'); z.writestr('[Content_Types].xml','<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/></Types>')
z.writestr('_rels/.rels','<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="r0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>')
z.writestr('3D/3dmodel.model','<?xml version="1.0"?><model unit="millimeter" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"><resources><object id="1" type="model"><mesh><vertices>'+''.join('<vertex x="%g" y="%g" z="%g"/>'%p for p in v)+'</vertices><triangles>'+''.join('<triangle v1="%d" v2="%d" v3="%d"/>'%x for x in t)+'</triangles></mesh></object></resources><build><item objectid="1"/></build></model>'); z.close()
open('t.amf','w').write('<?xml version="1.0"?><amf unit="millimeter"><object id="0"><mesh><vertices>'+''.join('<vertex><coordinates><x>%g</x><y>%g</y><z>%g</z></coordinates></vertex>'%p for p in v)+'</vertices><volume>'+''.join('<triangle><v1>%d</v1><v2>%d</v2><v3>%d</v3></triangle>'%x for x in t)+'</volume></mesh></object></amf>')
open('t.gz','wb').write(gzip.compress(b'hola'))
open('c.ini','w').write('modo=x\n[red]\nip="1.2.3.4"\n; c\npuerto = 80\n'); open('c.toml','w').write('a=1\n[t]\nd=2024-01-01T00:00:00Z\n'); open('c.env','w').write('export A="b c"\nD=2\n')
