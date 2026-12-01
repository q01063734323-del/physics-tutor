"""Original metal reliefs for Physics Royale profile frames. Blender 5.3."""
from pathlib import Path
import math
import sys
import bpy
from mathutils import Vector

ARGS = sys.argv[sys.argv.index("--") + 1:]
OUT = Path(ARGS[0])
OUT.mkdir(parents=True, exist_ok=True)
KITS = {
    "motion":("1683ba","a6efff","64dfff","orbit"), "newton":("536378","d9ebff","9bbef2","gear"),
    "energy":("8f4506","ffe2a0","ffb62c","bolt"), "molecules":("196a61","a2e8c1","8cfff3","molecule"),
    "heat":("933225","ffd086","ff702e","flame"), "electric":("17499a","c3d8ff","2f86ff","bolt"),
    "light":("514480","f6daf4","63efff","prism"), "quantum":("512599","e6bdff","b458ff","crystal"),
    "silver":("687e99","e0efff","91cefe","laurel"), "gold":("a75b09","fff0bb","ffc451","laurel"),
    "master":("51388d","ffe2a2","d5a5ff","atom"), "legend":("ab5a08","ffe594","2ce5dc","crown"),
    "oscillation":("205f92","b0d7ff","67b3ff","wave"), "method":("425362","d3ffe1","44db92","molecule")
}


def color(code):
    return (*( ((x+.055)/1.055)**2.4 if x>.04045 else x/12.92
        for x in (int(code[i:i+2],16)/255 for i in (0,2,4))),1)


def material(name, hex_code, metallic, lum=0):
    m=bpy.data.materials.new(name)
    m.use_nodes=True
    p=m.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value=color(hex_code)
    p.inputs['Metallic'].default_value=metallic
    p.inputs['Roughness'].default_value=.28
    p.inputs['Emission Color'].default_value=color(hex_code)
    p.inputs['Emission Strength'].default_value=lum
    return m


def finish(obj, m, bevel=0):
    obj.data.materials.append(m)
    if bevel:
        b=obj.modifiers.new('Rounded cast edges','BEVEL')
        b.width=bevel
        b.segments=3
        obj.modifiers.new('Weighted normals','WEIGHTED_NORMAL')
    return obj


def tile(name, outline, front, depth, m, bevel=.018):
    n=len(outline)
    verts=[(x,y,z) for z in (front-depth,front) for x,y in outline]
    faces=[tuple(range(n-1,-1,-1)),tuple(range(n,2*n))]
    faces.extend((i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n))
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(verts,[],faces)
    mesh.update()
    obj=bpy.data.objects.new(name,mesh)
    bpy.context.collection.objects.link(obj)
    return finish(obj,m,bevel)


def ring(radius,edge,z,m,verts=80,depth=.083):
    mesh=bpy.data.meshes.new('Rim')
    render=[((r)*math.cos(i*math.tau/verts),r*math.sin(i*math.tau/verts),h)
            for r,h in ((radius-edge,z-depth),(radius,z-depth),(radius,z),(radius-edge,z)) for i in range(verts)]
    faces=[(j*verts+i,j*verts+(i+1)%verts,((j+1)%4)*verts+(i+1)%verts,((j+1)%4)*verts+i)
           for j in range(4) for i in range(verts)]
    mesh.from_pydata(render, [], faces)
    obj=bpy.data.objects.new('Forged rim',mesh)
    bpy.context.collection.objects.link(obj)
    finish(obj,m,.015)


def path(points, width, m):
    curve=bpy.data.curves.new('Engraved line','CURVE')
    curve.dimensions='3D'
    curve.bevel_depth=width
    curve.bevel_resolution=3
    segment=curve.splines.new('POLY')
    segment.points.add(len(points)-1)
    for vertex, pos in zip(segment.points,points):
        vertex.co=(*pos,1)
    obj=bpy.data.objects.new('Inlay',curve)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(m)


def gem(x,y,z,rx,ry,m):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=1, location=(x,y,z))
    obj=bpy.context.object
    obj.scale=(rx,ry,min(rx,ry)*.58)
    finish(obj,m)


def insignia(symbol,m,x=0,y=1.09,s=1):
    def line(points,w=.018): path([(x+a*s,y+b*s,.228) for a,b in points],w,m)
    def plate(points): tile('Embossed symbol',[(x+a*s,y+b*s) for a,b in points],.26,.051,m,.013)
    if symbol in ('orbit','atom'):
        for angle in (0,math.pi/3,math.pi*2/3):
            line([(.22*math.cos(t)*math.cos(angle)-.092*math.sin(t)*math.sin(angle),
                   .22*math.cos(t)*math.sin(angle)+.092*math.sin(t)*math.cos(angle)) for t in (i*math.tau/54 for i in range(55))],.012)
        gem(x,y,.27,.046,.046,m)
    elif symbol=='gear':
        line([((.20 if i%4 in (0,1) else .156)*math.cos(i*math.tau/32),
               (.20 if i%4 in (0,1) else .156)*math.sin(i*math.tau/32)) for i in range(33)],.026)
        plate([(0,.087),(-.084,-.013),(0,-.093),(.084,-.013)])
    elif symbol=='bolt':
        plate([(-.036,.257),(.148,.257),(.035,.037),(.159,.037),(-.107,-.24),(-.059,-.047),(-.167,-.047)])
    elif symbol=='prism':
        line([(-.19,-.16),(0,.22),(.19,-.16),(-.19,-.16)])
        line([(-.17,-.04),(.01,.0),(.213,.083)])
        line([(.01,.0),(.235,.007)],.012)
    elif symbol in ('laurel','crown'):
        plate([(-.24,-.127),(-.26,.12),(-.113,.025),(0,.234),(.107,.025),(.26,.12),(.232,-.127)])
        gem(x,y-.04,.29,.034,.042,m)
    elif symbol=='flame':
        plate([(-.112,-.17),(-.203,-.067),(-.12,.126),(-.074,.039),(.051,.254),(.17,.072),(.187,-.055),(.11,-.17),(0,-.211)])
    elif symbol=='crystal':
        plate([(0,.258),(.125,.108),(.076,-.121),(0,-.234),(-.106,-.083),(-.106,.094)])
    elif symbol=='wave':
        line([(i*.008-.20, .14*math.sin(i*math.tau/26)) for i in range(51)],.024)
    else:
        for i,j in [(-.17,-.061),(.04,.137),(.18,-.087)]:
            line([(0,0),(i,j)],.017)
            gem(x+i*s,y+j*s,.245,.069,.069,m)


def honor_details(key, base, edge, hot):
    if key == 'gold':
        crest = [(-.47,1.05),(-.38,1.24),(-.15,1.24),(0,1.41),(.15,1.24),(.38,1.24),(.47,1.05),(0,.95)]
        tile('Champion gold brow',crest,.205,.117,base,.024)
        for side in (-1,1):
            path([(side*x,y,.18) for x,y in ((.42,-.99),(.73,-.84),(1.00,-.57),(1.20,-.23))],.027,edge)
            for x,y in ((.68,-.91),(.91,-.76),(1.08,-.57),(1.19,-.36),(1.24,-.15)):
                for offset in (-1,1):
                    blade = [(side*x,y),(side*(x+.13*offset),y+.08),(side*(x+.09*offset),y+.20),(side*(x-.024),y+.095)]
                    tile('Laurel fan',blade,.185,.09,edge,.021)
    if key == 'master':
        violet = material('Amethyst facets','833bef',.52,.47)
        for side in (-1,1):
            for x,y,r in ((.99,.60,.13),(1.16,.22,.11),(1.15,-.29,.15),(.95,-.66,.12)):
                shard = [(side*(x-r),y),(side*x,y-r*.65),(side*(x+r),y+.02),(side*x,y+r*1.72)]
                tile('Amethyst mount',shard,.165,.118,edge,.025)
                gem(side*x,y+.037,.247,r*.78,r*1.06,violet)
        tile('Master crest wings',[(-.53,1.10),(-.39,1.28),(-.12,1.18),(0,1.33),(.12,1.18),(.39,1.28),(.53,1.10),(0,.96)],.188,.09,edge,.022)
        gem(0,-1.15,.269,.135,.21,violet)
    if key == 'legend':
        crown = [(-.52,1.035),(-.53,1.29),(-.29,1.20),(0,1.45),(.29,1.20),(.53,1.29),(.52,1.035),(.34,.977),(-.34,.977)]
        tile('Legend forged crown',crown,.273,.157,edge,.035)
        inlay = [(-.365,1.07),(-.36,1.18),(-.18,1.138),(0,1.331),(.18,1.138),(.36,1.18),(.365,1.07),(0,1.015)]
        tile('Crown recessed gold',inlay,.302,.073,base,.025)
        gem(0,1.19,.347,.082,.10,hot)
        for side in (-1,1):
            mount = [(side*.92,-.38),(side*1.09,-.58),(side*1.34,-.42),(side*1.38,-.13),(side*1.24,.14),(side*1.03,-.05)]
            tile('Legend crystal flank',mount,.225,.145,edge,.038)
            gem(side*1.18,-.21,.294,.15,.23,hot)
            gem(side*.67,-.91,.236,.102,.127,hot)
        tile('Legend bottom prism mount',[(-.32,-1),(-.175,-1.15),(0,-1.36),(.175,-1.15),(.32,-1),(0,-1.05)],.236,.11,edge,.029)
        gem(0,-1.17,.302,.115,.143,hot)


def scene(key):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    colors=KITS[key]
    base=material('Deep alloy', colors[0],.72)
    edge=material('Polished rim', colors[1],.86)
    hot=material('Energy inlay', colors[2],.42,.27)
    recess=material('Recess','17172b',.62)
    ring(1.105,.195,.065,base)
    ring(1.085,.040,.119,edge)
    ring(.959,.038,.112,edge)
    ring(1.007,.034,.117,hot)
    ring(.920,.023,.079,base)
    for i in range(8):
        a=i*math.tau/8+math.pi/8
        pos=Vector((math.cos(a),math.sin(a)))
        ortho=Vector((-pos.y,pos.x))
        def leaf(shape): return [tuple(pos*rad+ortho*tangent) for rad,tangent in shape]
        tile('Side clasp',leaf(((.982,-.101),(1.136,-.127),(1.240,-.054),(1.208,.062),(1.110,.119),(.973,.083))),.151,.083,base)
        tile('Clasp facet',leaf(((1.021,-.085),(1.145,-.101),(1.218,-.046),(1.135,.015),(1.057,.006))),.171,.053,edge,.012)
        px,py=pos*1.092+ortho*.047
        gem(px,py,.190,.041,.045,hot)
        if key in ('gold','legend','master','silver'):
            tile('Laurel blade',leaf(((1.065,.070),(1.249,.097),(1.266,.193),(1.168,.171))),.154,.065,edge)
    tile('Crest foundation',[(-.326,1.10),(-.239,1.324),(0,1.409),(.239,1.324),(.326,1.10),(.222,.944),(0,.887),(-.222,.944)],.177,.092,base)
    tile('Crest polished plate',[(-.259,1.126),(-.184,1.296),(0,1.355),(.184,1.296),(.259,1.126),(.191,.975),(0,.918),(-.191,.975)],.203,.048,recess)
    insignia(colors[3],hot,y=1.143,s=.78)
    tile('Base crest',[(-.217,-1.035),(0,-.948),(.217,-1.035),(.149,-1.155),(0,-1.238),(-.149,-1.155)],.17,.064,edge,.022)
    gem(0,-1.088,.235,.085,.097,hot)
    if key=='light':
        for i,hexcode in enumerate(('ec6bff','70fcff','ffe685')):
            band=material('Spectrum '+str(i),hexcode,.6,.35)
            ring(1.047+i*.014,.010,.143,band)
    honor_details(key, base, edge, hot)
    return bpy.context.scene


def camera_and_lights(current, zoom=2.93):
    bpy.ops.object.camera_add(location=(0,0,6))
    current.camera=bpy.context.object
    current.camera.data.type='ORTHO'
    current.camera.data.ortho_scale=zoom
    for position,power,tint,size in (((-2.8,3.8,5),420,(.75,.87,1),3.7),((3.5,-1.2,3.4),420,(1,.72,.44),3.0),
                                    ((.2,-4,2),350,(.45,.62,1),2.6)):
        bpy.ops.object.light_add(type='AREA',location=position)
        light=bpy.context.object
        light.rotation_euler=(-light.location).to_track_quat('-Z','Y').to_euler()
        light.data.energy=power
        light.data.color=tint
        light.data.size=size
    current.world=bpy.data.worlds.new('Studio fill')
    current.world.color=(.28,.28,.28)
    current.render.engine='CYCLES'
    current.cycles.samples=10
    current.cycles.use_denoising=True
    current.render.film_transparent=True
    current.render.resolution_x=current.render.resolution_y=416
    current.render.image_settings.file_format='PNG'
    current.render.image_settings.color_mode='RGBA'


for key in ARGS[1:] or [*KITS,'points','coin','xp']:
    if key in ('coin','xp'):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        s=bpy.context.scene
        gold=material('Bright minted gold','ffbb33',.80)
        blue=material('Azure enamel','2580ed',.51,.19)
        silver=material('Light edge','b5e9ff',.79)
        dark=material('Mint relief','8d4611',.72)
        if key=='coin':
            disk=[(.88*math.cos(i*math.tau/64),.88*math.sin(i*math.tau/64)) for i in range(64)]
            tile('Coin blank',disk,.11,.14,gold,.055)
            ring(.89,.106,.183,gold,depth=.142)
            ring(.65,.037,.164,dark,depth=.032)
            insignia('atom',dark,y=0,s=2.2)
            gem(0,0,.24,.084,.093,gold)
        else:
            star=[((.96 if i%2==0 else .44)*math.cos(math.pi/2+i*math.tau/10),
                   (.96 if i%2==0 else .44)*math.sin(math.pi/2+i*math.tau/10)) for i in range(10)]
            tile('XP star',star,.17,.16,silver,.04)
            tile('XP enamel',[(x*.79,y*.79) for x,y in star],.22,.07,blue,.032)
            gem(0,.01,.28,.18,.21,silver)
        camera_and_lights(s,2.1)
        s.render.filepath=str(OUT/(key+'.png'))
        bpy.ops.render.render(write_still=True)
        continue
    if key=='points':
        bpy.ops.wm.read_factory_settings(use_empty=True)
        s=bpy.context.scene
        gold=material('Gilded brass','f7aa24',.86)
        violet=material('Violet prism','9c4cff',.40,.33)
        deep=material('Violet enamel','341c62',.62)
        tile('Forged point insignia',[(0,1.09),(.84,.59),(.84,-.59),(0,-1.09),(-.84,-.59),(-.84,.59)],.16,.16,gold,.12)
        tile('Enamel inset',[(0,.86),(.64,.46),(.64,-.46),(0,-.86),(-.64,-.46),(-.64,.46)],.205,.09,deep,.087)
        gem(0,0,.35,.47,.69,violet)
        camera_and_lights(s,2.38)
    else:
        s=scene(key)
        camera_and_lights(s)
    s.render.filepath=str(OUT/(key+'.png'))
    bpy.ops.render.render(write_still=True)
