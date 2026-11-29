"use client";
import { useEffect, useRef, useState, type ComponentProps } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { AnnotationCanvas } from "../drawing/AnnotationCanvas";
import s from "./Library.module.css";
type Props={bytes:Uint8Array;page:number;pages:number;onPage?:(page:number)=>void;drawing?:Omit<ComponentProps<typeof AnnotationCanvas>,"height"|"overlay">;onTiming?:(name:string,ms:number)=>void;showThumbnails?:boolean};
export function PdfSlide({bytes,page,pages,onPage,drawing,onTiming,showThumbnails=false}:Props){
  const canvas=useRef<HTMLCanvasElement>(null),container=useRef<HTMLDivElement>(null),pdf=useRef<PDFDocumentProxy|null>(null),timer=useRef(onTiming),renderingDone=useRef<Promise<unknown>>(Promise.resolve());
  const [loaded,setLoaded]=useState<PDFDocumentProxy|null>(null),[ready,setReady]=useState(0),[zoom,setZoom]=useState(1),[error,setError]=useState(""),[dimensions,setDimensions]=useState({width:900,height:520}),[rendering,setRendering]=useState(true);
  useEffect(()=>{timer.current=onTiming;},[onTiming]);
  useEffect(()=>{let disposed=false;let destroy:undefined|(()=>void);const started=performance.now();
    import("pdfjs-dist").then(async engine=>{
      if(disposed)return;engine.GlobalWorkerOptions.workerSrc=`/pdf-assets/pdf.worker-${engine.version}.mjs`;
      const task=engine.getDocument({data:new Uint8Array(bytes),enableXfa:false,cMapUrl:"/pdf-assets/cmaps/",cMapPacked:true,standardFontDataUrl:"/pdf-assets/standard_fonts/",wasmUrl:"/pdf-assets/wasm/",stopAtErrors:true,maxImageSize:32000000,canvasMaxAreaInBytes:32000000});
      destroy=()=>{void task.destroy();};const doc=await task.promise;if(disposed){void task.destroy();return;}pdf.current=doc;if(showThumbnails)setLoaded(doc);timer.current?.("Открытие PDF",performance.now()-started);setError("");setReady(value=>value+1);
    }).catch(problem=>{if(!disposed)setError(problem instanceof Error?`Не удалось открыть PDF: ${problem.message}`:"Не удалось открыть PDF.");});
    return()=>{disposed=true;pdf.current=null;destroy?.();};
  },[bytes,showThumbnails]);
  useEffect(()=>{const document=pdf.current,el=canvas.current,outer=container.current;if(!document || !el || !outer)return;let disposed=false;let cancel:undefined|(()=>void);let tick=0,generation=0;
    const draw=()=>{const request=++generation;cancel?.();const started=performance.now();void document.getPage(page).then(async pdfPage=>{
      await renderingDone.current;if(disposed || request!==generation)return;const natural=pdfPage.getViewport({scale:1});const width=Math.max(100,outer.clientWidth-24)*zoom,height=width*natural.height/natural.width;const ratio=Math.min(window.devicePixelRatio||1,3);const renderRatio=Math.min(ratio,Math.sqrt(8000000/(width*height)));const viewport=pdfPage.getViewport({scale:width/natural.width*renderRatio});
      setDimensions({width,height});el.width=Math.ceil(viewport.width);el.height=Math.ceil(viewport.height);setRendering(true);
      const render=pdfPage.render({canvas:el,viewport});cancel=()=>render.cancel();renderingDone.current=render.promise.catch(()=>undefined);try{await render.promise;if(!disposed && request===generation){setRendering(false);timer.current?.("Переключение слайда",performance.now()-started);}}catch(problem){if(!disposed && request===generation && !(problem instanceof Error && problem.name==="RenderingCancelledException"))setError("Страница PDF не загрузилась. Звонок продолжается.");}
      if(!disposed && request===generation){if(page>1)void document.getPage(page-1).catch(()=>undefined);if(page<document.numPages)void document.getPage(page+1).catch(()=>undefined);}
    }).catch(()=>{if(!disposed && request===generation)setError("Нет такой страницы PDF.");});};
    const schedule=()=>{cancelAnimationFrame(tick);tick=requestAnimationFrame(draw);};
    let width=outer.clientWidth;
    schedule();
    const resize=new ResizeObserver(()=>{
      const currentWidth=outer.clientWidth;
      if(currentWidth===width)return;
      width=currentWidth;
      schedule();
    });
    resize.observe(outer);
    return()=>{disposed=true;cancel?.();cancelAnimationFrame(tick);resize.disconnect();};
  },[ready,page,zoom]);
  const firstThumbnail=Math.max(1,Math.min(page-2,pages-5));
  const thumbnails=Array.from({length:Math.min(6,pages)},(_,index)=>firstThumbnail+index);
  return <section className={s.viewer} aria-label="PDF-презентация"><div className={s.pdfControls}>{onPage&&<button disabled={page<=1} onClick={()=>onPage(page-1)}>← Назад</button>}<span aria-live="polite">Слайд {page} / {pages}</span>{onPage&&<button disabled={page>=pages} onClick={()=>onPage(page+1)}>Далее →</button>}<button disabled={zoom<=1} onClick={()=>setZoom(value=>Math.max(1,value-.25))} aria-label="Уменьшить слайд">−</button><span>{Math.round(zoom*100)}%</span><button disabled={zoom>=3} onClick={()=>setZoom(value=>Math.min(3,value+.25))} aria-label="Увеличить слайд">+</button></div>{showThumbnails&&onPage&&loaded&&<div className={s.thumbnailRail} aria-label="Миниатюры страниц">
    {thumbnails.map(number=><button type="button" aria-label={`Страница ${number}`} key={number} aria-current={number===page?"page":undefined} onClick={()=>onPage(number)}>
      <PdfThumbnail document={loaded} page={number}/><span>{number}</span>
    </button>)}
  </div>}{error&&<p role="alert" className={s.error}>{error}</p>}{!ready&&!error&&<p role="status">Открываем PDF…</p>}<div ref={container} className={s.pdfScroll} aria-busy={rendering}><div className={s.pdfPage} style={{width:dimensions.width,height:dimensions.height,marginTop:drawing?.canDraw?150:12}}><canvas ref={canvas} style={{width:"100%",height:"100%"}} aria-label={`Страница ${page} PDF`}/>{drawing&&<AnnotationCanvas {...drawing} overlay height={900*dimensions.height/dimensions.width}/>}</div></div></section>;
}

function PdfThumbnail({document,page}:{document:PDFDocumentProxy;page:number}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const target = canvas.current;
    if (!target) return;
    let stopped = false;
    let task: ReturnType<Awaited<ReturnType<PDFDocumentProxy["getPage"]>>["render"]> | undefined;
    document.getPage(page).then(pdfPage => {
      if (stopped) return;
      const natural = pdfPage.getViewport({ scale: 1 });
      const viewport = pdfPage.getViewport({ scale: Math.min(100 / natural.width, 70 / natural.height) });
      target.width = Math.ceil(viewport.width);
      target.height = Math.ceil(viewport.height);
      task = pdfPage.render({ canvas: target, viewport });
      return task.promise;
    }).catch(() => undefined);
    return () => { stopped = true; task?.cancel(); };
  }, [document,page]);
  return <canvas ref={canvas} aria-hidden="true"/>;
}
