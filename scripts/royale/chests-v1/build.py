"""Generate the original Physics Royale chest kit in Blender."""
import bpy
import math
import sys
from pathlib import Path
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[3]
OUT = Path(sys.argv[sys.argv.index("--") + 1])
MODE = sys.argv[sys.argv.index("--") + 2] if len(sys.argv) > sys.argv.index("--") + 2 else "full"
MODELS = ROOT / "public/royale/chest-preview/models"
for folder in (OUT / "blender", OUT / "renders", OUT / "frames", MODELS):
    folder.mkdir(parents=True, exist_ok=True)

TIERS = {
    "silver": ("#1254a9", "#a9c5e1", "#43d7ff", False),
    "gold": ("#174286", "#f7b02f", "#fff1bd", False),
    "magic": ("#902edf", "#534a77", "#f378ff", True),
    "legendary": ("#159cab", "#f9ad37", "#66faff", True),
}
RIM = 1.15
PIVOT = (0, .875, RIM + .068)
SWING = -1.89


def color(code):
    rgb = [int(code.lstrip("#")[i:i+2],16)/255 for i in (0,2,4)]
    return (*(v/12.92 if v <= .04045 else ((v+.055)/1.055)**2.4 for v in rgb),1)


def mat(name, code, metallic=0, rough=.35, glow=0):
    result = bpy.data.materials.new(name)
    result.diffuse_color = color(code)
    result.use_nodes = True
    shader = result.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = result.diffuse_color
    shader.inputs["Metallic"].default_value = metallic
    shader.inputs["Roughness"].default_value = rough
    shader.inputs["Emission Color"].default_value = result.diffuse_color
    shader.inputs["Emission Strength"].default_value = glow
    shader.inputs["Coat Weight"].default_value = .22
    return result


def mesh(name, verts, faces, material, bevel=0, parent=None):
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], faces)
    data.update()
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    obj.select_set(False)
    return finish(obj, material, bevel, parent)


def finish(obj, material, bevel, parent):
    obj.data.materials.append(material)
    if bevel:
        modifier = obj.modifiers.new("Machined bevel", "BEVEL")
        modifier.width = bevel
        modifier.segments = 2 if bevel < .04 else 3
        modifier = obj.modifiers.new("Face-weighted normals", "WEIGHTED_NORMAL")
        modifier.keep_sharp = True
    if parent:
        bpy.context.view_layer.update()
        obj.parent = parent
        obj.matrix_parent_inverse = parent.matrix_world.inverted()
    return obj


def box(name, pos, size, material, bevel=.035, parent=None):
    bpy.ops.mesh.primitive_cube_add(size=1,location=pos)
    obj=bpy.context.object
    obj.name=name
    obj.dimensions=size
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    obj.select_set(False)
    return finish(obj,material,bevel,parent)


def circle(name, pos, radius, depth, material, direction=(0,0,1), sides=12, parent=None):
    bpy.ops.mesh.primitive_cylinder_add(vertices=sides,radius=radius,depth=depth,location=pos)
    obj=bpy.context.object
    obj.name=name
    obj.rotation_euler=Vector(direction).to_track_quat('Z','Y').to_euler()
    obj.select_set(False)
    return finish(obj,material,.012,parent)


def rod(name, a, b, radius, material, parent=None):
    a,b=Vector(a),Vector(b)
    return circle(name,(a+b)*.5,radius,(b-a).length,material,b-a,12,parent)


def curve_mesh(name, points, radius, material, parent=None):
    data=bpy.data.curves.new(name,"CURVE")
    data.dimensions="3D"
    data.bevel_depth=radius
    data.bevel_resolution=2
    spline=data.splines.new("POLY")
    spline.points.add(len(points)-1)
    for vertex,point in zip(spline.points,points):
        vertex.co=(*point,1)
    spline.use_cyclic_u=True
    obj=bpy.data.objects.new(name,data)
    bpy.context.collection.objects.link(obj)
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active=obj
    bpy.ops.object.convert(target="MESH")
    obj.select_set(False)
    return finish(obj,material,0,parent)


def shell(name, x1, x2, r, a1, a2, depth, material, bevel, parent, segments=8):
    verts=[]
    for x,rad in ((x1,r),(x2,r),(x2,r-depth),(x1,r-depth)):
        for i in range(segments+1):
            angle=a1+(a2-a1)*i/segments
            verts.append((x,-rad*math.cos(angle),RIM+rad*math.sin(angle)))
    n=segments+1
    faces=[tuple(j*n+i for j in (0,3,2,1)) for i in (0,segments)]
    for i in range(segments):
        for j in range(4):
            k=(j+1)%4
            faces.append((j*n+i,j*n+i+1,k*n+i+1,k*n+i))
    return mesh(name,verts,faces,material,bevel,parent)


def shield(name, cx, cy, cz, width, height, depth, material):
    outline=[(-.5,.29),(0,.5),(.5,.29),(.45,-.16),(.27,-.32),(0,-.5),(-.27,-.32),(-.45,-.16)]
    verts=[(cx+x*width,cy+side*depth/2,cz+z*height) for side in (-1,1) for x,z in outline]
    n=len(outline)
    faces=[tuple(range(n)),tuple(range(n,2*n))]
    faces.extend((i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n))
    return mesh(name,verts,faces,material,.024)


def gem(name, pos, radius, height, material, parent, turn=0, lean=(0,0)):
    x,y,z=pos
    verts=[]
    for h,scale in ((0,.70),(.18,1),(.63,.86)):
        for i in range(6):
            a=turn+math.tau*i/6
            verts.append((x+radius*scale*math.cos(a)+lean[0]*h,y+radius*scale*math.sin(a)+lean[1]*h,z+h*height))
    verts.append((x+lean[0],y+lean[1],z+height))
    faces=[tuple(range(6))]
    for layer in (0,6):
        for i in range(6):
            j=(i+1)%6
            faces += [(layer+i,layer+j,layer+6+i),(layer+j,layer+6+j,layer+6+i)]
    faces += [(12+i,12+(i+1)%6,18) for i in range(6)]
    return mesh(name,verts,faces,material,0,parent)


def faceted(name, coordinate, width, height, material, accents, parent=None, cols=8, rows=4):
    verts=[]
    for j in range(rows+1):
        for i in range(cols+1):
            u,v=i/cols,j/rows
            interior=0<i<cols and 0<j<rows
            relief=math.sin(i*17+j*11)*.026 if interior else 0
            stagger=math.sin(i*14+j*27)*.036 if interior else 0
            verts.append(coordinate((u-.5)*width+stagger,v*height,relief))
    faces=[]
    for j in range(rows):
        for i in range(cols):
            k=j*(cols+1)+i
            nxt=k+cols+1
            faces.extend(((k,k+1,nxt),(k+1,nxt+1,nxt)) if (j+i)%2 else ((k,k+1,nxt+1),(k,nxt+1,nxt)))
    obj=mesh(name,verts,faces,material,0,parent)
    for accent in accents:
        obj.data.materials.append(accent)
    for f in obj.data.polygons:
        seed=(f.index*11+f.index//7)%19
        f.material_index=min(len(obj.data.materials)-1,3 if seed==0 else 2 if seed<4 else 1 if seed<10 else 0)
    return obj


def animate(pivot):
    for name, keys in (
        ("Idle",[(1,0),(16,-.036),(31,0)]),
        ("Opening",[(1,0),(8,0),(16,-.48),(30,-1.62),(37,-1.96),(46,SWING),(49,SWING)]),
        ("Opened",[(1,SWING),(13,SWING+.008),(25,SWING)]),
    ):
        for frame, angle in keys:
            pivot.rotation_euler.x=angle
            pivot.keyframe_insert("rotation_euler",frame=frame,group="Lid hinges")
        action=pivot.animation_data.action
        action.name=name
        slot=pivot.animation_data.action_slot
        pivot.animation_data.action=None
        track=pivot.animation_data.nla_tracks.new()
        track.name=name
        strip=track.strips.new(name,1,action)
        strip.action_slot=slot
        track.mute=True
    pivot.rotation_euler.x=0


def create(tier):
    body,mcolor,shine,crystal=TIERS[tier]
    core=mat("Lacquered blue" if not crystal else "Crystal",body,.26,.27,.11 if crystal else 0)
    dark=mat("Shadow inlay","#10203c" if tier!="magic" else "#241337",.27)
    steel=mat("Cast metal",mcolor,.82,.24)
    bright=mat("Polished edges","#d6e8fa" if tier=="silver" else "#afa0cc" if tier=="magic" else "#ffe095",.8,.22)
    lining=mat("Velvet lining",{"silver":"#0b3469","gold":"#123071","magic":"#561476","legendary":"#075669"}[tier],.05,.74)
    light=mat("Atomic light",shine,.15,.25,3.8)
    wood=[core,mat("Raised panel",{"silver":"#2266b1","gold":"#2861a3","magic":"#a820e9","legendary":"#0dbccd"}[tier],.23,.25,.12 if crystal else 0), mat("Deep panel",{"silver":"#114281","gold":"#183a73","magic":"#551499","legendary":"#08798c"}[tier],.32,.30,.1 if crystal else 0)]
    highlight=mat("Crystal facet",shine,.35,.17,.48)
    base=bpy.context.scene
    lid=bpy.data.objects.new("Lid hinge pivot",None)
    base.collection.objects.link(lid)
    lid.location=PIVOT
    # Hollow structural casing and inset velvet cavity.
    box("Structural floor",(0,0,.235),(2.66,1.48,.29),dark,.11)
    box("Inset velvet floor",(0,0,.404),(2.37,1.15,.095),lining,.045)
    for side in (-1,1):
        box("Long body wall",(0,side*.673,.72),(2.72,.23,.90),core,.08)
        box("Side body wall",(side*1.25,0,.72),(.23,1.27,.90),core,.08)
        box("Interior long liner",(0,side*.553,.75),(2.36,.055,.62),lining,.025)
        box("Interior side liner",(side*1.127,0,.75),(.055,1.11,.62),lining,.025)
    if crystal:
        for side in (-1,1):
            faceted("Faceted long panel",lambda x,z,r:(x,side*(.82+r),.36+z),2.52,.71,core,[*wood[1:],highlight])
            faceted("Faceted end panel",lambda y,z,r:(side*(1.395+r),y,.37+z),1.31,.69,core,[*wood[1:],highlight],cols=5)
        faceted("Faceted domed lid",lambda x,a,r:(x,-(.778+r)*math.cos(a),RIM+(.778+r)*math.sin(a)),2.61,math.pi,core,[*wood[1:],highlight],lid,cols=10,rows=10)
        shell("Load-bearing inner lid",-1.27,1.27,.735,0,math.pi,.066,dark,.027,lid,16)
    else:
        for side in (-1,1):
            for i in range(3):
                z=.46+.227*i
                box("Lacquered long plank",(0,side*.789,z),(2.58,.078,.213),wood[i],.031)
                box("Lacquered side plank",(side*1.365,0,z),(.078,1.39,.213),wood[(i+1)%3],.026)
        for i in range(6):
            a=math.pi*i/6+.015
            shell("Domed lacquered lid board",-1.28,1.28,.752,a,a+math.pi/6-.03,.091,wood[i%3],.018,lid,5)
    shell("Curved inner lining",-1.20,1.20,.659,.055,math.pi-.055,.039,lining,.014,lid,18)
    for x in (-1.285,1.285):
        shell("Domed external end",x-.06,x+.06,.725,0,math.pi,.721,core,.017,lid,18)
        shell("Thin inner frame",x*.78-.025,x*.78+.025,.656,.11,math.pi-.11,.037,bright,.01,lid,16)
    for y in (-.806,.806):
        box("Lower cast rail",(0,y,.228),(2.77,.16,.17),steel,.058)
        box("Steel upper lip",(0,y,1.09),(2.79,.16,.14),steel,.045)
        box("Metal highlight line",(0,y*1.064,1.122),(2.63,.036,.034),bright,.011)
        box("Lid seam lip",(0,y*.91,1.213),(2.70,.14,.12),steel,.037,lid)
    for x in (-1.345,1.345):
        box("End lower cast rail",(x,0,.229),(.16,1.55,.17),steel,.058)
        box("End upper lip",(x,0,1.09),(.15,1.52,.14),steel,.045)
    straps=(-1.12,1.12) if tier in ("silver","magic") else (-1.12,0,1.12)
    for x in straps:
        w=.238 if x else .156
        shell("Reinforced dome strap",x-w/2,x+w/2,.83,.008,math.pi-.008,.100,steel,.025,lid,20)
        for dx in (-w*.45,w*.45):
            shell("Strap edge trim",x+dx-.018,x+dx+.018,.841,.04,math.pi-.04,.035,bright,.011,lid,20)
        for a in (.27,.71,1.14,1.98,2.4,2.86):
            circle("Lid rivet",(x,-.841*math.cos(a),RIM+.841*math.sin(a)),.046,.048,bright,(0,-math.cos(a),math.sin(a)),10,lid)
    for x in (-1.12,1.12):
        for sign in (-1,1):
            y=sign*.82
            box("Vertical cast brace",(x,y,.664),(.236,.188,.795),steel,.048)
            box("Reinforced corner boot",(x,y,.208),(.387,.29,.326),steel,.065)
            box("Capped lock rail",(x,y,1.075),(.344,.265,.224),steel,.04)
            for z in (.248,.572,1.06):
                circle("Washer",(x,y+sign*.118,z),.075,.055,dark,(0,sign,0))
                circle("Driven rivet",(x,y+sign*.153,z),.055,.052,bright,(0,sign,0),10)
        box("Fixed rear hinge",(x,.862,1.035),(.34,.19,.25),steel,.054)
        box("Moving rear hinge",(x,.776,1.235),(.277,.16,.195),steel,.039,lid)
        circle("Hinge barrel pin",(x,PIVOT[1],PIVOT[2]),.093,.41,bright,(1,0,0))
        for sign in (-1,1):
            if x*sign<0: continue
            circle("Side handle saddle",(sign*1.443,-.35,.76),.111,.085,steel,(sign,0,0))
            circle("Side handle saddle",(sign*1.443,.35,.76),.111,.085,steel,(sign,0,0))
            if x*sign>0:
                rod("Side handle upper bracket",(sign*1.46,-.35,.76),(sign*1.53,-.25,.62),.041,bright)
                rod("Side handle grip",(sign*1.53,-.25,.62),(sign*1.53,.25,.62),.054,steel)
                rod("Side handle lower bracket",(sign*1.53,.25,.62),(sign*1.46,.35,.76),.041,bright)
    box("Lock keeper",(0,-.736,1.221),(.37,.16,.115),bright,.028,lid)
    shield("Cast escutcheon",0,-.997,.841,.91,.94,.18,steel)
    shield("Bevelled escutcheon rim",0,-1.102,.841,.76,.79,.095,bright)
    shield("Recessed atom enamel",0,-1.167,.841,.635,.675,.075,dark if tier!="magic" else wood[2])
    for angle in (0,math.pi/3,2*math.pi/3):
        points=[]
        for i in range(52):
            t=math.tau*i/52
            x,z=.243*math.cos(t),.086*math.sin(t)
            points.append((x*math.cos(angle)-z*math.sin(angle),-1.225,.845+x*math.sin(angle)+z*math.cos(angle)))
        curve_mesh("Raised atomic orbit",points,.016,light)
    circle("Atomic nucleus",(0,-1.225,.845),.037,.041,light,(0,-1,0),16)
    for x in (-.68,.68):
        circle("Lock rail button",(x,-.908,1.09),.068,.060,bright,(0,-1,0))
        circle("Rear latch screw",(x,.917,1.091),.058,.046,bright,(0,1,0))
    if crystal:
        for i,(x,y,rad,h) in enumerate(((-.80,.08,.18,.36),(.77,.15,.19,.38),(-.51,.22,.11,.26),(.52,.18,.105,.23))):
            gem("Crown crystal point", (x,y,1.90),rad,h,wood[i%3],lid,turn=i,lean=(x*.12,.02))
            if tier=="legendary":
                gem("Corner diamond",((-1 if i%2 else 1)*1.12,-.87 if i<2 else .87,.48),.094,.18,highlight,None,turn=i)
        if tier=="magic":
            gem("Central amethyst spire",(0,-.035,1.91),.274,.60,core,lid,turn=.35,lean=(.06,0))
        for i,x in enumerate((-.75,-.38,0,.39,.73)):
            gem("Interior crystal cluster",(x,.05+math.sin(i)*.27,.45),.09+i*.017,.17+(i%3)*.10,wood[i%3],None,turn=i)
    if tier=="legendary":
        crown_z=1.99
        ring=.45
        circle("Crown footing",(0,-.03,crown_z),ring+.02,.115,steel,sides=36,parent=lid)
        circle("Crown raised belt",(0,-.03,crown_z+.061),ring+.055,.055,bright,sides=36,parent=lid)
        tiers=30
        vertices=[]
        for inner, high in ((False,False),(False,True),(True,True),(True,False)):
            for i in range(tiers):
                a=math.tau*i/tiers+math.pi/10
                peak={0:.66,1:.27,2:.19,3:.17,4:.20,5:.31}[i%6]
                if i==0: peak=.84
                radius=(ring+(.065+peak*.15 if high else 0))-(.069 if inner else 0)
                vertices.append((radius*math.cos(a),-.03+radius*math.sin(a),crown_z+(.071+peak if high else .025)))
        faces=[]
        for j in range(4):
            for i in range(tiers):
                k=(j+1)%4
                faces.append((j*tiers+i,j*tiers+(i+1)%tiers,k*tiers+(i+1)%tiers,k*tiers+i))
        mesh("Royal open crown",vertices,faces,steel,.021,lid)
        for i in range(5):
            a=math.tau*i/5+math.pi/10
            gem("Crown inset jewel",(.493*math.cos(a),-.03+.493*math.sin(a),2.10),.073,.143,highlight,lid,turn=a)
    for part in lid.children:
        part.location.z += .068
    animate(lid)
    return lid


def camera(pos,target,lens=53):
    bpy.ops.object.camera_add(location=pos)
    cam=bpy.context.object
    cam.rotation_euler=(Vector(target)-cam.location).to_track_quat('-Z','Y').to_euler()
    cam.data.lens=lens
    bpy.context.scene.camera=cam


def area(pos,target,power,tint,size):
    bpy.ops.object.light_add(type="AREA",location=pos)
    obj=bpy.context.object
    obj.rotation_euler=(Vector(target)-obj.location).to_track_quat('-Z','Y').to_euler()
    obj.data.energy=power
    obj.data.color=tint
    obj.data.shape="DISK"
    obj.data.size=size


def studio(wide=False):
    scene=bpy.context.scene
    scene.render.engine="CYCLES"
    scene.cycles.samples=12
    scene.cycles.use_denoising=True
    scene.world=bpy.data.worlds.new("Midnight ambient light")
    scene.world.use_nodes=True
    scene.world.node_tree.nodes.get("Background").inputs[0].default_value=(.24,.31,.48,1)
    scene.world.node_tree.nodes.get("Background").inputs[1].default_value=.36
    scene.view_settings.view_transform="AgX"
    scene.view_settings.look="AgX - Medium High Contrast"
    scene.render.image_settings.file_format="PNG"
    scene.render.resolution_x=1440 if wide else 780
    scene.render.resolution_y=660 if wide else 660
    slate=mat("Midnight set","#101d38",.22,.38)
    deck=mat("Plinth tiles","#253350",.38,.26)
    rim=mat("Plinth trim","#625943",.69,.32)
    box("Studio floor",(0,0,-.23),(200,200,.22),slate,.06)
    for x in ((-5.0,-1.67,1.67,5.0) if wide else (0,)):
        box("Display pedestal",(x,0,-.074),(3.10,2.18,.18),deck,.09)
        box("Pedestal brass inlay",(x,-1.088,-.049),(2.89,.025,.026),rim,.01)
    area((-4,-5,7),(0,0,1),2300 if wide else 890,(.79,.87,1),5)
    area((5,0,5),(0,0,1),2100 if wide else 840,(1,.69,.34),4.5)
    area((0,4,6),(0,0,1.2),3200 if wide else 650,(.3,.52,1),5)
    area((0,-6,2),(0,0,.7),420 if wide else 180,(.59,.66,1),3)
    bpy.ops.object.select_all(action="DESELECT")


def render(filepath):
    scene=bpy.context.scene
    scene.render.filepath=str(filepath)
    bpy.ops.render.render(write_still=True)


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def renders_one(tier,lid):
    scene=bpy.context.scene
    views={
        "front":((0,-6.5,2.55),(0,0,1.0),52),
        "back":((0,6.6,2.65),(0,0,1.05),52),
        "side":((6.3,0,2.45),(0,0,1.0),55),
        "angle":((4.55,-6.4,3.70),(0,0,1.17),58),
        "open":((4.55,-6.5,4.35),(0,0,1.20),55),
        "detail":((1.28,-2.86,1.63),(0,-.94,.88),60),
    }
    for view,(pos,target,lens) in views.items():
        lid.rotation_euler.x=SWING if view=="open" else 0
        camera(pos,target,lens)
        render(OUT / "renders" / f"{tier}-{view}.png")
    scene.render.resolution_x=540
    scene.render.resolution_y=408
    scene.cycles.samples=6
    camera((4.55,-6.75,4.05),(0,0,1.21),54)
    # The inspection movie uses the same keyed lid pose sequence as the GLB.
    track=next(t for t in lid.animation_data.nla_tracks if t.name=="Opening")
    track.mute=False
    for i,frame in enumerate(range(1,64,3)):
        scene.frame_set(min(frame,49))
        render(OUT / "frames" / f"{tier}-{i:03}.png")
    track.mute=True


def export_model(lid,tier):
    # Keep the source objects editable in the BLEND. Batch by PBR material and
    # hinge membership for the browser, which can then render the lid as a unit.
    groups={}
    for obj in bpy.context.scene.objects:
        if obj.type=="MESH" and len(obj.data.materials)==1:
            groups.setdefault((obj.parent,obj.data.materials[0]),[]).append(obj)
    for (parent,material),objects in groups.items():
        if len(objects)<2:
            continue
        bpy.ops.object.select_all(action="DESELECT")
        for obj in objects:
            obj.select_set(True)
        bpy.context.view_layer.objects.active=objects[0]
        bpy.ops.object.convert(target="MESH")
        bpy.ops.object.join()
        batch=bpy.context.object
        part="Lid" if parent else "Body"
        batch.name=f"{part} · {material.name}"
    for track in lid.animation_data.nla_tracks:
        track.mute=False
    bpy.ops.export_scene.gltf(filepath=str(MODELS/f"{tier}.glb"),export_format="GLB",
        export_animations=True,export_animation_mode="NLA_TRACKS",export_apply=True)



def check_hinge_clearance():
    from mathutils.bvhtree import BVHTree
    # The pin and its two hinge leaves intentionally fit together.
    def tree(obj,depsgraph):
        evaluated=obj.evaluated_get(depsgraph)
        geo=evaluated.to_mesh()
        geo.calc_loop_triangles()
        vertices=[evaluated.matrix_world@v.co for v in geo.vertices]
        faces=[tuple(face.vertices) for face in geo.loop_triangles]
        evaluated.to_mesh_clear()
        return BVHTree.FromPolygons(vertices,faces,all_triangles=True)

    failures=[]
    for tier in TIERS:
        reset()
        lid=create(tier)
        deps=bpy.context.evaluated_depsgraph_get()
        excluded=("Fixed rear hinge","Hinge barrel pin")
        fixed=[(obj.name,tree(obj,deps)) for obj in bpy.context.scene.objects if obj.type=="MESH" and obj.parent is None and not obj.name.startswith(excluded)]
        moving=[obj for obj in lid.children if obj.type=="MESH" and not obj.name.startswith("Moving rear hinge")]
        collisions=set()
        for angle in (0,-.018,-.036,*(-i*.098 for i in range(1,21))):
            lid.rotation_euler.x=angle
            bpy.context.view_layer.update()
            for obj in moving:
                a=tree(obj,deps)
                for name,b in fixed:
                    if a.overlap(b):
                        collisions.add((obj.name.split('.')[0],name.split('.')[0]))
        print(tier,len(collisions),sorted(collisions),flush=True)
        if collisions:
            failures.append(tier)
    if failures:
        raise RuntimeError("Chest motion intersects body: " + ", ".join(failures))



if MODE=="verify":
    check_hinge_clearance()
elif MODE in ("full","export","renders"):
    selected=sys.argv[sys.argv.index("--")+3:] or list(TIERS)
    for tier in selected:
        reset()
        lid=create(tier)
        if MODE!="export":
            studio()
            camera((4.55,-6.4,3.70),(0,0,1.17),58)
            bpy.context.preferences.filepaths.save_version=0
            bpy.ops.wm.save_as_mainfile(filepath=str(OUT/"blender"/f"{tier}.blend"))
            renders_one(tier,lid)
            reset()
            lid=create(tier)
        if MODE!="renders":
            export_model(lid,tier)
else:
    reset()
    for tier,offset in zip(TIERS,(-5.0,-1.67,1.67,5.0)):
        old=set(bpy.data.objects)
        create(tier)
        for obj in set(bpy.data.objects)-old:
            if not obj.parent:
                obj.location.x+=offset
    studio(wide=True)
    camera((.5,-17,6.1),(0,0,1.17),44)
    bpy.context.scene.cycles.samples=22
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(OUT/"blender"/"studio.blend"))
    render(OUT/"renders"/"lineup.png")
