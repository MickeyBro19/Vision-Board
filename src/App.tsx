import {useEffect,useRef,useState} from "react";
import {createPortal} from "react-dom";
import type {PointerEvent,ReactNode} from "react";
import {useGoogleDriveState} from "./hooks/useGoogleDriveState";
import {exportJourneyAsPdf,exportJourneyAsPng} from "./utils/journeyExport";
type Card={id:string;date:string;title:string;subtitle:string;description:string;completed:boolean;tags:string[];color:string;shape:string;size:string;x:number;y:number;parentId?:string};
type Board={id:string;year:number;heading:string;cards:Card[]};
type Journey={id:string;name:string;createdAt:string;boards:Board[]};
type Backup={format:"daydream-journey";version:1;exportedAt:string;journey:Journey};
const KEY="daydream-journeys-v1", palette=["#f4d7a1","#f2c6c2","#c9d9c7","#cbd8ed","#ded0ec","#f4e9bd","#f3eee5"];
const AI_STARTER_PROMPT = "You are helping me create a thoughtful starting point for my Daydream Vision Board. Your job is to interview me first, then generate an importable backup file.\n\nWORKFLOW\n1. Do not generate the file immediately. Start by asking me a small, well-organised set of questions, one section at a time. Ask follow-up questions where my answers are vague. Do not assume personal goals, finances, relationships, health details, career plans, or timelines.\n2. Help me identify meaningful areas of life and practical goals. Ask what matters to me, what I want to change or experience, why it matters, likely timeframes, and any milestones or first steps. Include room for fun, relationships, wellbeing, learning, work, creativity, travel, and personal growth without implying I need a goal in every area.\n3. After the interview, summarise the proposed journey and yearly boards. Let me correct or approve the summary before generating the file.\n4. Create a useful but manageable first version: specific, realistic cards with concise titles, optional subtitles, descriptions, target dates when known, tags, and sensible links between parent goals and milestones. Do not invent facts. Use an empty date string when no date is known and mark cards incomplete unless I explicitly say they are completed.\n5. Finally, create and attach a downloadable JSON file named something like my-daydream.daydream.json. Do not merely print the JSON in chat if you can create a file. Make sure it is valid JSON and follows the exact schema below.\n\nIMPORT FORMAT\nThe file must be a JSON object with this exact outer structure:\n{\n  \"format\": \"daydream-journey\",\n  \"version\": 1,\n  \"exportedAt\": \"ISO-8601 timestamp\",\n  \"journey\": {\n    \"id\": \"unique string\",\n    \"name\": \"Journey name\",\n    \"createdAt\": \"ISO-8601 timestamp\",\n    \"boards\": [\n      {\n        \"id\": \"unique string\",\n        \"year\": 2027,\n        \"heading\": \"A short board heading\",\n        \"cards\": [\n          {\n            \"id\": \"unique string\",\n            \"date\": \"YYYY-MM-DD or empty string\",\n            \"title\": \"Card title\",\n            \"subtitle\": \"Short supporting note or empty string\",\n            \"description\": \"A concise explanation or first step\",\n            \"completed\": false,\n            \"tags\": [\"tag-one\", \"tag-two\"],\n            \"color\": \"#f4d7a1\",\n            \"shape\": \"paper\",\n            \"size\": \"medium\",\n            \"x\": 5200,\n            \"y\": 5200\n          }\n        ]\n      }\n    ]\n  }\n}\n\nVALIDATION RULES\n- Use \"daydream-journey\" as format and numeric 1 as version.\n- Every journey, board, and card must have a unique non-empty string id. UUIDs are preferred.\n- Journey must include name, createdAt, and boards. Each board must include integer year, heading, and cards.\n- Every card must include all required fields exactly as shown. Use strings for date/title/subtitle/description/color/shape/size, a boolean for completed, an array of strings for tags, and finite numbers for x and y.\n- Allowed card colours: #f4d7a1, #f2c6c2, #c9d9c7, #cbd8ed, #ded0ec, #f4e9bd, #f3eee5. Choose colours that help distinguish themes. Allowed shapes: \"paper\", \"rounded\", \"ticket\". Allowed sizes: \"small\", \"medium\", \"large\".\n- If using parentId to link a milestone to a parent card, add \"parentId\" with the parent card's id. The parent must exist in the same board, and a card cannot link to itself. Omit parentId when there is no parent.\n- Keep card ids unique within each board and ensure every parentId points to a different card in that same board.\n- IMPORTANT: Daydream's x and y values are canvas coordinates in pixels, not small grid numbers or percentages. Use coordinates around the centre of the canvas: x values roughly 5000–7500 and y values roughly 5000–7000 for a normal-sized board. Keep x greater than 100 and y at least 5000 so the app interprets them as direct canvas positions. Do not use coordinates such as x=0, 12, 100 or y=100, 470, 830; those are transformed by the app's legacy coordinate handling and can scatter cards far apart.\n- ARRANGEMENT STYLE: Make the board feel like a thoughtfully arranged vision wall, not a card deck, spreadsheet, rigid grid, or stack of evenly aligned rows and columns. Stagger cards organically: vary horizontal and vertical positions, offset neighbouring cards, create loose clusters and gentle diagonal movement, and leave intentional breathing room. Avoid overlapping cards. Account for card widths (roughly 220–310px) and variable heights (often 190px or more); allow enough horizontal and vertical clearance for longer descriptions. Use a mix of small, medium and large cards where appropriate, and vary the spacing so the layout feels natural rather than mechanically uniform. Keep the overall spread compact enough that the app can fit the cards on screen at a readable zoom. Do not place a distant outlier card far away from the rest.\n- Use parentId for meaningful goal-to-milestone relationships, but do not arrange all linked cards in one straight line. Relationships should be clear without forcing the entire board into a rigid hierarchy.\n- Include one board per year that is genuinely useful to me. Do not create empty or speculative years just to fill space.\n- Output a single journey in the wrapper above. The app will import it as a new journey and assign fresh internal ids, so valid ids and references are still required.\n\nBefore attaching the file, validate the JSON structure and all rules above. Then give me a short summary of what is included and clear instructions: return to Daydream, choose \"Import a journey\", and select the downloaded .json file."
const id=()=>crypto.randomUUID(), today=()=>new Date().toISOString().slice(0,10);
const load=():Journey[]=>{try{return JSON.parse(localStorage.getItem(KEY)||"[]") as Journey[]}catch{return[]}};
const isRecord=(value:unknown):value is Record<string,unknown>=>typeof value==="object"&&value!==null&&!Array.isArray(value);
const allowedColors=new Set(palette);
const allowedShapes=new Set(["paper","rounded","ticket"]);
const allowedSizes=new Set(["small","medium","large"]);
const isValidCard=(value:unknown):value is Card=>{
 if(!isRecord(value))return false;
 const validDate=value.date===""||(typeof value.date==="string"&&/^\\d{4}-\\d{2}-\\d{2}$/.test(value.date)&&!Number.isNaN(Date.parse(value.date+"T00:00:00")));
 return typeof value.id==="string"&&value.id.trim().length>0&&validDate&&
  typeof value.title==="string"&&value.title.trim().length>0&&
  typeof value.subtitle==="string"&&typeof value.description==="string"&&typeof value.completed==="boolean"&&
  Array.isArray(value.tags)&&value.tags.every(tag=>typeof tag==="string")&&
  typeof value.color==="string"&&allowedColors.has(value.color)&&
  typeof value.shape==="string"&&allowedShapes.has(value.shape)&&
  typeof value.size==="string"&&allowedSizes.has(value.size)&&
  typeof value.x==="number"&&Number.isFinite(value.x)&&typeof value.y==="number"&&Number.isFinite(value.y)&&
  (value.parentId===undefined||(typeof value.parentId==="string"&&value.parentId.trim().length>0));
};
const isValidJourney=(value:unknown):value is Journey=>{
 if(!isRecord(value)||typeof value.id!=="string"||!value.id.trim()||
  typeof value.name!=="string"||!value.name.trim()||
  typeof value.createdAt!=="string"||Number.isNaN(Date.parse(value.createdAt))||
  !Array.isArray(value.boards)||value.boards.length===0)return false;
 const allIds=new Set<string>([value.id]);
 for(const board of value.boards){
  if(!isRecord(board)||typeof board.id!=="string"||!board.id.trim()||allIds.has(board.id)||
   typeof board.year!=="number"||!Number.isInteger(board.year)||
   typeof board.heading!=="string"||!board.heading.trim()||
   !Array.isArray(board.cards)||!board.cards.every(isValidCard))return false;
  allIds.add(board.id);
  const ids=new Set((board.cards as Card[]).map(card=>card.id));
  if(ids.size!==(board.cards as Card[]).length)return false;
  for(const card of board.cards as Card[]){
   if(allIds.has(card.id)||(card.parentId&&(!ids.has(card.parentId)||card.parentId===card.id)))return false;
   allIds.add(card.id);
  }
 }
 return true;
};


export default function App(){
 const drive=useGoogleDriveState<Journey[]>();
 const journeys=drive.value;
 const setJourneys=drive.setValue;
 const persistenceError=drive.error;
 const [journeyId,setJourneyId]=useState<string|null>(null),[year,setYear]=useState<number|null>(null);
 const [journeyOpen,setJourneyOpen]=useState(false),[promptCopied,setPromptCopied]=useState(false),[cardOpen,setCardOpen]=useState(false),[editing,setEditing]=useState<Card|null>(null),[menu,setMenu]=useState(false),[confirm,setConfirm]=useState(false),[confirmTarget,setConfirmTarget]=useState<"year"|"journey">("year"),[error,setError]=useState("");
 const fileRef=useRef<HTMLInputElement>(null),canvasRef=useRef<HTMLDivElement>(null),drag=useRef<{id:string;startX:number;startY:number;clientX:number;clientY:number;x:number;y:number;zoom:number;element:HTMLElement;frame:number|null}|null>(null);
 const pinch=useRef<{distance:number;zoom:number;contentX:number;contentY:number}|null>(null);
 const [movingCardId,setMovingCardId]=useState<string|null>(null),[zoom,setZoom]=useState(1);
 const [exporting,setExporting]=useState<"png"|"pdf"|null>(null),[topMenuOpen,setTopMenuOpen]=useState(false);
 const [cardSearch,setCardSearch]=useState(""),[cardFilter,setCardFilter]=useState("all");
 const zoomRef=useRef(zoom);zoomRef.current=zoom;
 const journey=journeys.find(j=>j.id===journeyId)??null,board=journey?.boards.find(b=>b.year===year)??null;
 useEffect(()=>{
  if(!board)return;
  const frame=requestAnimationFrame(()=>fitCanvasToCards());
  return()=>cancelAnimationFrame(frame);
 },[board?.id]);
 useEffect(()=>{
  const el=canvasRef.current;
  if(!el||!board)return;
  let frame=0;
  const observer=new ResizeObserver(()=>{
   cancelAnimationFrame(frame);
   frame=requestAnimationFrame(()=>fitCanvasToCards());
  });
  observer.observe(el);
  return()=>{observer.disconnect();cancelAnimationFrame(frame)};
 },[board?.id]);
 useEffect(()=>{
  const el=canvasRef.current;
  if(!el)return;
  const distance=(touches:TouchList)=>Math.hypot(touches[0].clientX-touches[1].clientX,touches[0].clientY-touches[1].clientY);
  const midpoint=(touches:TouchList,rect:DOMRect)=>({x:(touches[0].clientX+touches[1].clientX)/2-rect.left,y:(touches[0].clientY+touches[1].clientY)/2-rect.top});
  const applyZoom=(value:number)=>{
   const surface=el.querySelector<HTMLElement>(".canvas-zoom-space");
   const canvas=el.querySelector<HTMLElement>(".vision-canvas");
   if(surface){surface.style.width=10000*value+"px";surface.style.height=10000*value+"px"}
   if(canvas)canvas.style.transform="scale("+value+")";
  };
  const onTouchStart=(event:TouchEvent)=>{
   if(event.touches.length!==2)return;
   const rect=el.getBoundingClientRect(),mid=midpoint(event.touches,rect),currentZoom=zoomRef.current;
   pinch.current={distance:distance(event.touches),zoom:currentZoom,contentX:(el.scrollLeft+mid.x)/currentZoom,contentY:(el.scrollTop+mid.y)/currentZoom};
   el.classList.add("is-pinching");
  };
  const onTouchMove=(event:TouchEvent)=>{
   if(event.touches.length!==2||!pinch.current)return;
   event.preventDefault();
   const start=pinch.current,rect=el.getBoundingClientRect(),mid=midpoint(event.touches,rect);
   // Keep the original pinch anchor stable. Re-basing it on every move causes
   // accumulated drift when the browser clamps scroll offsets near canvas edges.
   const next=Math.max(.35,Math.min(1.75,start.zoom*distance(event.touches)/Math.max(start.distance,1)));
   applyZoom(next);
   el.scrollLeft=start.contentX*next-mid.x;
   el.scrollTop=start.contentY*next-mid.y;
   zoomRef.current=next;
  };
  const finishPinch=()=>{
   if(!pinch.current)return;
   pinch.current=null;
   el.classList.remove("is-pinching");
   setZoom(zoomRef.current);
  };
  const onTouchEnd=(event:TouchEvent)=>{if(event.touches.length<2)finishPinch()};
  el.addEventListener("touchstart",onTouchStart,{passive:true});
  el.addEventListener("touchmove",onTouchMove,{passive:false});
  el.addEventListener("touchend",onTouchEnd,{passive:true});
  el.addEventListener("touchcancel",onTouchEnd,{passive:true});
  return()=>{finishPinch();el.removeEventListener("touchstart",onTouchStart);el.removeEventListener("touchmove",onTouchMove);el.removeEventListener("touchend",onTouchEnd);el.removeEventListener("touchcancel",onTouchEnd)};
 },[board?.id]);
 const canvasX=(value:number)=>value<=100?5000+value*10:value;
 const canvasY=(value:number)=>value<5000?5000+value:value;
 const applyCanvasZoom=(value:number)=>{
  const el=canvasRef.current;
  if(!el)return;
  const surface=el.querySelector<HTMLElement>(".canvas-zoom-space");
  const canvas=el.querySelector<HTMLElement>(".vision-canvas");
  if(surface){surface.style.width=10000*value+"px";surface.style.height=10000*value+"px"}
  if(canvas)canvas.style.transform="scale("+value+")";
  zoomRef.current=value;
  setZoom(value);
 };
 const fitCanvasToCards=()=>{
  const el=canvasRef.current;
  if(!el)return;
  const canvas=el.querySelector<HTMLElement>(".vision-canvas");
  const cards=canvas?Array.from(canvas.querySelectorAll<HTMLElement>(".vision-card")):[];
  if(!cards.length){
   const value=1;
   applyCanvasZoom(value);
   el.scrollLeft=(10000*value-el.clientWidth)/2;
   el.scrollTop=(10000*value-el.clientHeight)/2;
   return;
  }
  const minX=Math.min(...cards.map(card=>card.offsetLeft));
  const minY=Math.min(...cards.map(card=>card.offsetTop));
  const maxX=Math.max(...cards.map(card=>card.offsetLeft+card.offsetWidth));
  const maxY=Math.max(...cards.map(card=>card.offsetTop+card.offsetHeight));
  const padding=100;
  const spanX=Math.max(1,maxX-minX+padding*2);
  const spanY=Math.max(1,maxY-minY+padding*2);
  const availableWidth=Math.max(1,el.clientWidth-padding);
  const availableHeight=Math.max(1,el.clientHeight-padding);
  const value=Math.max(.35,Math.min(1.75,availableWidth/spanX,availableHeight/spanY));
  const centerX=(minX+maxX)/2,centerY=(minY+maxY)/2;
  applyCanvasZoom(value);
  el.scrollLeft=Math.max(0,centerX*value-el.clientWidth/2);
  el.scrollTop=Math.max(0,centerY*value-el.clientHeight/2);
 };
 const changeZoom=(next:number)=>{const value=Math.max(.35,Math.min(1.75,Math.round(next*100)/100));const el=canvasRef.current;if(!el){setZoom(value);return}const centerX=(el.scrollLeft+el.clientWidth/2)/zoom,centerY=(el.scrollTop+el.clientHeight/2)/zoom;setZoom(value);requestAnimationFrame(()=>{el.scrollLeft=centerX*value-el.clientWidth/2;el.scrollTop=centerY*value-el.clientHeight/2})};
 const patchJourney=(fn:(j:Journey)=>Journey)=>{if(journey) setJourneys(old=>old.map(j=>j.id===journey.id?fn(j):j))};
 const patchBoard=(fn:(b:Board)=>Board)=>{if(journey&&year!==null)patchJourney(j=>({...j,boards:j.boards.map(b=>b.year===year?fn(b):b)}))};
 const openJourney=(j:Journey)=>{setJourneyId(j.id);setYear(j.boards[0]?.year??null)};
 const createJourney=(name:string,y:number,heading:string)=>{const j:Journey={id:id(),name,createdAt:new Date().toISOString(),boards:[{id:id(),year:y,heading,cards:[]}]};setJourneys(old=>[j,...old]);openJourney(j);setJourneyOpen(false)};
 const addYear=(y:number)=>{if(!journey)return;if(journey.boards.some(b=>b.year===y)){setYear(y);setMenu(false);return}patchJourney(j=>({...j,boards:[...j.boards,{id:id(),year:y,heading:"A year of becoming",cards:[]}].sort((a,b)=>a.year-b.year)}));setYear(y);setMenu(false)};
 const saveCard=(c:Card)=>{const parent=board?.cards.find(v=>v.id===c.parentId);const el=canvasRef.current;const placed=editing?c:{...c,x:parent?canvasX(parent.x)+340:(el?(el.scrollLeft+el.clientWidth/2)/zoom-150:canvasX(c.x)),y:parent?canvasY(parent.y)+90:(el?(el.scrollTop+el.clientHeight/2)/zoom-120:canvasY(c.y))};patchBoard(b=>({...b,cards:editing?b.cards.map(v=>v.id===c.id?placed:v):[...b.cards,placed]}));setCardOpen(false);setEditing(null)};
 const deleteCard=(cid:string)=>{patchBoard(b=>({...b,cards:b.cards.filter(c=>c.id!==cid).map(c=>c.parentId===cid?{...c,parentId:undefined}:c)}));setCardOpen(false);setEditing(null)};
 const newCard=()=>{setEditing(null);setCardOpen(true);setMenu(false)};
 const renameJourney=()=>{
  if(!journey)return;
  const value=prompt("Rename journey",journey.name);
  if(value?.trim())patchJourney(j=>({...j,name:value.trim()}));
 };
 const duplicateCard=(card:Card)=>{
  patchBoard(b=>({...b,cards:[...b.cards,{...card,id:id(),x:canvasX(card.x)+36,y:canvasY(card.y)+36}]}));
 };

 const copyAiStarterPrompt=async()=>{try{await navigator.clipboard.writeText(AI_STARTER_PROMPT);setPromptCopied(true);window.setTimeout(()=>setPromptCopied(false),2500)}catch{setError("Could not copy the prompt. Please check clipboard permissions and try again.")}};
 const exportData=()=>{if(!journey)return;const data:Backup={format:"daydream-journey",version:1,exportedAt:new Date().toISOString(),journey};const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}));const a=document.createElement("a");a.href=url;a.download=journey.name.toLowerCase().replace(/[^a-z0-9]+/g,"-")+".daydream.json";a.click();URL.revokeObjectURL(url)};
 const exportVisual=async(format:"png"|"pdf")=>{
  if(!journey||exporting)return;
  setExporting(format);
  try{
   if(format==="png")await exportJourneyAsPng(journey);
   else await exportJourneyAsPdf(journey);
  }catch(e){
   console.error("Journey export failed",e);
   window.alert("The export could not be created. Try again with fewer cards or a smaller board.");
  }finally{setExporting(null)}
 };
 const importData=async(file?:File)=>{
  if(!file)return;
  try{
   const raw:unknown=JSON.parse(await file.text());
   const source=isRecord(raw)&&"journey"in raw?raw.journey:raw;
   if(!isValidJourney(source))throw Error("This backup is incomplete or contains invalid journey, board, or card data.");
   const j:Journey={...source,id:id(),boards:source.boards.map(b=>({...b,id:id(),cards:b.cards.map(c=>({...c,tags:[...c.tags]}))}))};
   setJourneys(old=>[j,...old]);openJourney(j);setError("");
  }catch(e){setError(e instanceof Error?e.message:"Unable to import this file.");}
  if(fileRef.current)fileRef.current.value="";
 }; 
 const removeYear=()=>{if(!journey||year===null)return;const rest=journey.boards.filter(b=>b.year!==year);if(!rest.length){setJourneys(old=>old.filter(j=>j.id!==journey.id));setJourneyId(null);setYear(null)}else{patchJourney(j=>({...j,boards:rest}));setYear(rest[0].year)}setConfirm(false)};
 const removeJourney=()=>{if(journey)setJourneys(old=>old.filter(j=>j.id!==journey.id));setJourneyId(null);setYear(null);setConfirm(false)};
 const onMoveStart=(e:PointerEvent<HTMLButtonElement>,c:Card)=>{
  e.preventDefault();e.stopPropagation();
  e.currentTarget.setPointerCapture(e.pointerId);
  const element=e.currentTarget.closest<HTMLElement>(".vision-card");
  if(!element)return;
  setMovingCardId(c.id);
  patchBoard(b=>({...b,cards:[...b.cards.filter(card=>card.id!==c.id),c]}));
  drag.current={id:c.id,startX:e.clientX,startY:e.clientY,clientX:e.clientX,clientY:e.clientY,x:canvasX(c.x),y:canvasY(c.y),zoom:zoomRef.current,element,frame:null};
 };
 const onMove=(e:PointerEvent<HTMLDivElement>)=>{
  const d=drag.current;if(!d)return;
  d.clientX=e.clientX;d.clientY=e.clientY;
  if(d.frame!==null)return;
  d.frame=requestAnimationFrame(()=>{
   const active=drag.current;if(!active)return;
   const x=Math.max(0,active.x+(active.clientX-active.startX)/active.zoom);
   const y=Math.max(0,active.y+(active.clientY-active.startY)/active.zoom);
   active.element.style.left=x+"px";active.element.style.top=y+"px";
   active.frame=null;
  });
 };
 const finishDrag=()=>{
  const active=drag.current;if(!active)return;
  if(active.frame!==null)cancelAnimationFrame(active.frame);
  const x=Math.max(0,active.x+(active.clientX-active.startX)/active.zoom);
  const y=Math.max(0,active.y+(active.clientY-active.startY)/active.zoom);
  active.element.style.left=x+"px";active.element.style.top=y+"px";
  drag.current=null;setMovingCardId(null);
  patchBoard(b=>({...b,cards:b.cards.map(c=>c.id===active.id?{...c,x,y}:c)}));
 };
 if(drive.status==="loading")return <main className="drive-loading-screen"><div className="drive-loading-mark">✳</div><div className="drive-loading-spinner"/><h1>Fetching your boards</h1><p>Connecting to your Google Drive and checking for your saved Daydream data…</p><span>Your personal space is being prepared.</span></main>;
 if(!drive.signedIn)return <main className="landing"><nav className="landing-nav"><a className="brand" href="#"><span>✳</span> daydream</a><span className="nav-note">Private by design</span></nav><section className="hero"><div className="hero-copy"><span className="eyebrow">✳ &nbsp; YOUR IDEAS, YOUR DRIVE</span><h1>Your space,<br/><em>your journey.</em></h1><p className="hero-lede">Sign in with Google to open your private Daydream space. Your boards are stored in a Daydream folder in your own Google Drive. If you already have a saved board, it will be restored automatically. Otherwise, Daydream will create your personal workspace.</p><div className="hero-actions"><button className="action creating" onClick={drive.signIn} disabled={!drive.configured || drive.status==="loading"}>{drive.status==="loading"?"Connecting…":"Continue with Google ↗"}</button></div>{!drive.configured&&<p className="error" role="alert">Google sign-in is not configured yet. The app owner must add the VITE_GOOGLE_CLIENT_ID deployment variable before sign-in can be enabled.</p>}{drive.error&&<p className="error" role="alert">{drive.error}</p>}<p className="ai-prompt-info">Daydream can access files it creates in its own folder, not browse your entire Drive. Your access token stays in memory and is not saved in browser storage.</p></div><div className="hero-art"><div className="art-sun"/><div className="art-photo"><div/><i/><small>YOUR SPACE, YOUR PACE</small></div><div className="art-note note-one"><small>DAYDREAM</small><b>Keep what<br/>matters close.</b><span>✳</span></div></div></section></main>;
 if(drive.status==="loading"&&!drive.signedIn)return <main className="landing"><section className="hero"><div className="hero-copy"><h1>Opening your<br/><em>Daydream…</em></h1><p className="hero-lede">Connecting to your Google Drive and fetching your saved boards.</p></div></section></main>;
 if(!journey||!board)return <main className="landing"><nav className="landing-nav"><a className="brand" href="#"><span>✳</span> daydream</a><span className="nav-note">A little space for what’s next</span></nav><section className="hero"><div className="hero-copy"><span className="eyebrow">✳ &nbsp; YOUR IDEAS, WITH ROOM TO GROW</span><h1>Make space for<br/><em>what matters.</em></h1><p className="hero-lede">A living vision board for the things you want to become, build, experience and remember. Collect your thoughts, connect the dots, and watch your next chapter take shape.</p><div className="hero-actions"><button className="action ai-prompt" onClick={copyAiStarterPrompt}>{promptCopied?"✓ Prompt copied":"✳ Copy AI starter prompt"}</button><button className="action continue" onClick={()=>journeys[0]&&openJourney(journeys[0])}>Continue the journey <b>↗</b></button><button className="action importing" onClick={()=>fileRef.current?.click()}>Import a journey <b>↥</b></button><button className="action creating" onClick={()=>setJourneyOpen(true)}>Create a new journey <b>＋</b></button></div><p className="ai-prompt-info"><b>Start with AI, then import.</b> Copy the prompt and paste it into ChatGPT or another AI agent. It will ask about your goals and priorities, help shape a practical first vision board, then create a JSON backup you can import here. You stay in control of what goes into it.</p><input ref={fileRef} hidden type="file" accept=".json,application/json" onChange={e=>importData(e.target.files?.[0])}/>{error&&<p className="error">{error}</p>}{persistenceError&&<p className="error" role="alert">{persistenceError}</p>}{journeys.length>0&&<div className="saved"><span className="eyebrow">YOUR JOURNEYS</span>{journeys.map(j=><button className="journey-row" key={j.id} onClick={()=>openJourney(j)}><span><b>{j.name}</b><small>{j.boards.map(b=>b.year).join(" · ")} · {j.boards.reduce((n,b)=>n+b.cards.length,0)} visions</small></span>↗</button>)}</div>}</div><div className="hero-art"><div className="art-sun"/><div className="art-photo"><div/><i/><small>GO WHERE YOU FEEL ALIVE</small></div><div className="art-note note-one"><small>REMEMBER</small><b>Make it<br/>meaningful.</b><span>✳</span></div><div className="art-note note-two"><b>Little steps.<br/>Big change.</b><small>ONE DAY AT A TIME</small></div><div className="art-sticker">DREAM<br/>IT. DO<br/>IT.</div></div></section><section className="how"><div><span className="eyebrow">A BOARD THAT GROWS WITH YOU</span><h2>Not a checklist.<br/><em>A bigger picture.</em></h2></div><div className="how-grid"><article><i>01</i><b>Pin your visions</b><p>Give your goals a place to live. Add notes, milestones, dates, colours and details that make them yours.</p></article><article><i>02</i><b>Connect the dots</b><p>Link small steps to the bigger picture. Arrange everything freely, just like a real inspiration board.</p></article><article><i>03</i><b>Make it yours</b><p>Keep each year in its own space. Your board stays on your device, and you can export it whenever you like.</p></article></div></section><footer>daydream ✳ <span>Made for the things that matter.</span></footer>{journeyOpen&&<JourneyDialog close={()=>setJourneyOpen(false)} create={createJourney}/>}</main>;
 const completed=board.cards.filter(c=>c.completed).length;
 const normalizedSearch=cardSearch.trim().toLowerCase();
 const visibleCards=board.cards.filter(card=>{
  const matchesSearch=!normalizedSearch||[card.title,card.subtitle,card.description,...card.tags].some(value=>value.toLowerCase().includes(normalizedSearch));
  const matchesStatus=cardFilter==="all"||(cardFilter==="completed"?card.completed:!card.completed);
  return matchesSearch&&matchesStatus;
 });
 const relationships=visibleCards.flatMap((card,index)=>visibleCards.slice(index+1).flatMap(other=>{const explicit=card.parentId===other.id||other.parentId===card.id;const shared=card.tags.some(tag=>other.tags.includes(tag));if(!explicit&&!shared)return[];const source=card.parentId===other.id?other:card;const target=source.id===card.id?other:card;return[{id:source.id+"-"+target.id,source,target,kind:explicit?"explicit":"tag"}]}));
 return <main className="workspace"><header className="topbar"><button className="brand compact" onClick={()=>{setJourneyId(null);setYear(null)}}>✳ <span>daydream</span></button><div className="journey-title"><b>{journey.name}</b><small>YOUR JOURNEY</small></div><div className="year-tabs">{journey.boards.map(b=><button key={b.id} className={b.year===year?"year-tab active":"year-tab"} onClick={()=>setYear(b.year)}>{b.year}</button>)}</div><div className="top-actions"><span className="drive-save-status" role="status">{drive.status==="saving"?"Saving to Drive…":drive.status==="error"||drive.status==="needs-reauth"?"Drive needs attention":"Saved to your Drive"}</span>{(drive.status==="error"||drive.status==="needs-reauth")&&<button className="hamburger-btn" onClick={drive.signIn}>Reconnect</button>}<button className="hamburger-btn" aria-label="Open journey menu" aria-expanded={topMenuOpen} aria-haspopup="menu" onClick={()=>setTopMenuOpen(v=>!v)}>{topMenuOpen?"×":"☰"} <span>Menu</span></button>{topMenuOpen&&<div className="journey-menu" role="menu"><button role="menuitem" onClick={()=>{setTopMenuOpen(false);setJourneyId(null);setYear(null)}}><span className="menu-icon">⌂</span><span><b>Home</b><small>Return to your journeys</small></span></button><button role="menuitem" onClick={()=>{setTopMenuOpen(false);drive.signOut();setJourneyId(null);setYear(null)}}><span className="menu-icon">↪</span><span><b>Sign out</b><small>End this Daydream session</small></span></button><button role="menuitem" onClick={()=>{setTopMenuOpen(false);renameJourney()}}><span className="menu-icon">✎</span><span><b>Rename journey</b><small>Change this journey name</small></span></button><div className="journey-menu-divider"/><button role="menuitem" onClick={()=>{setTopMenuOpen(false);exportData()}}><span className="menu-icon">↥</span><span><b>Backup JSON</b><small>Save a restorable data backup</small></span></button><button role="menuitem" disabled={!!exporting} onClick={()=>{setTopMenuOpen(false);void exportVisual("png")}}><span className="menu-icon">▧</span><span><b>{exporting==="png"?"Creating PNG…":"Export PNG"}</b><small>Save all years as one image</small></span></button><button role="menuitem" disabled={!!exporting} onClick={()=>{setTopMenuOpen(false);void exportVisual("pdf")}}><span className="menu-icon">▤</span><span><b>{exporting==="pdf"?"Creating PDF…":"Export PDF"}</b><small>Save all years as a PDF</small></span></button></div>}</div></header><section className="board-heading"><div><span className="eyebrow">A CHAPTER IN THE MAKING · {board.year}</span><h1>{board.heading}</h1><p>{board.cards.length} visions · {completed} realised</p></div><div className="board-tools"><input className="card-search" type="search" aria-label="Search vision cards" placeholder="Search cards or tags…" value={cardSearch} onChange={e=>setCardSearch(e.target.value)}/><select className="card-filter" aria-label="Filter cards by status" value={cardFilter} onChange={e=>setCardFilter(e.target.value)}><option value="all">All cards</option><option value="active">In progress</option><option value="completed">Completed</option></select><button className="edit-heading" onClick={()=>{const v=prompt("Board heading",board.heading);if(v?.trim())patchBoard(b=>({...b,heading:v.trim()}))}}>Edit heading ↗</button></div></section><section className="canvas-wrap"><div className="canvas-zoom-controls"><button className="find-content-btn" aria-label="Find all content" title="Find all your cards" onClick={fitCanvasToCards} disabled={!board.cards.length}>⌖ <span>Find</span></button><button aria-label="Zoom out" title="Zoom out" onClick={()=>changeZoom(zoom-.1)}>−</button><input aria-label="Canvas zoom" type="range" min="0.35" max="1.75" step="0.05" value={zoom} onChange={e=>changeZoom(Number(e.target.value))}/><button aria-label="Zoom in" title="Zoom in" onClick={()=>changeZoom(zoom+.1)}>＋</button><button className="zoom-reset" onClick={()=>changeZoom(1)}>{Math.round(zoom*100)}%</button></div><div className="canvas-scroller" ref={canvasRef}>{!board.cards.length?<button className="empty-board" onClick={newCard}><span>＋</span><b>Pin your first vision</b><small>Start with the big picture. The details can come later.</small></button>:<div className="canvas-zoom-space" style={{width:10000*zoom,height:10000*zoom}}><div className="vision-canvas" style={{transform:`scale(${zoom})`}} onPointerMove={onMove} onPointerUp={finishDrag} onPointerCancel={finishDrag}>{visibleCards.length===0&&<div className="no-search-results">No visions match your search or filter.</div>}{relationships.length>0&&<svg className="relationship-layer" width="10000" height="10000" aria-hidden="true"><defs>{relationships.map(link=><marker key={link.id} id={"arrow-"+link.id} markerWidth="10" markerHeight="10" refX="8" refY="5" orient="auto" markerUnits="userSpaceOnUse"><path d="M1 1 L9 5 L1 9 Q4 5 1 1" fill={link.source.color}/></marker>)}</defs>{relationships.map(link=>{const sx=canvasX(link.source.x)+155,sy=canvasY(link.source.y)+95,tx=canvasX(link.target.x)+155,ty=canvasY(link.target.y)+95,curve=Math.max(65,Math.abs(tx-sx)*.38);return <path key={link.id} d={"M "+sx+" "+sy+" C "+(sx+curve)+" "+sy+", "+(tx-curve)+" "+ty+", "+tx+" "+ty} fill="none" stroke={link.source.color} strokeWidth={link.kind==="explicit"?4:2} strokeDasharray={link.kind==="tag"?"8 7":undefined} strokeLinecap="round" strokeOpacity={link.kind==="explicit"?.9:.48} markerEnd={"url(#arrow-"+link.id+")"} className="relationship-curve"/>})}</svg>}{visibleCards.map((c,index)=>{const parent=board.cards.find(p=>p.id===c.parentId);return <article key={c.id} className={"vision-card "+c.shape+" size-"+c.size+(c.completed?" is-complete":"")+(movingCardId===c.id?" move-armed":"")} style={{left:canvasX(c.x)+"px",top:canvasY(c.y)+"px",background:c.color,zIndex:index+1}} onDoubleClick={()=>{setEditing(c);setCardOpen(true)}}>{parent&&<span className="linked-label">↳ linked to {parent.title}</span>}<div className="card-meta"><span>{c.date?new Date(c.date+"T00:00:00").toLocaleDateString(undefined,{month:"short",day:"numeric",year:"numeric"}):"SOMEDAY"}</span><div className="card-controls"><button className={"move-card-btn"+(movingCardId===c.id?" active":"")} aria-label="Hold and drag to move card" title="Click and hold, then drag to move" onPointerDown={e=>onMoveStart(e,c)} onClick={e=>e.preventDefault()}>✥</button><button className="card-menu-btn" aria-label="Duplicate card" title="Duplicate card" onClick={()=>duplicateCard(c)}>⧉</button><button className="card-menu-btn" aria-label="Edit card" title="Edit card" onClick={()=>{setEditing(c);setCardOpen(true)}}>···</button></div></div><h3>{c.title}</h3>{c.subtitle&&<h4>{c.subtitle}</h4>}{c.description&&<p>{c.description}</p>}{!!c.tags.length&&<div className="tags">{c.tags.map(t=><span key={t}>#{t}</span>)}</div>}<div className="card-bottom"><span className={"status "+(c.completed?"done":"pending")}><i>{c.completed?"✓":"·"}</i>{c.completed?"Completed":"In progress"}</span><small>{movingCardId===c.id?"DRAG CARD":"USE ✥ TO MOVE"}</small></div></article>})}<button className="canvas-add" onClick={newCard}>＋ Add a vision</button></div></div>}</div></section>{persistenceError&&<p className="error storage-warning" role="alert">{persistenceError} Reconnect to Google before closing this page.</p>}<div className="board-footer"><span className="footer-note">✳ &nbsp; Your space. Your pace.</span><div className="footer-right"><span className="footer-count">{board.cards.length} pinned · {completed} completed</span></div></div><div className="fab-wrap"><button className="fab" onClick={()=>setMenu(v=>!v)}>{menu?"×":"↑"}</button>{menu&&<div className="fab-menu"><button onClick={newCard}>＋ <span><b>Add a tile</b><small>Pin another vision</small></span></button><button onClick={()=>{const v=Number(prompt("Which year would you like to add?",String(new Date().getFullYear()+1)));if(v>=1900&&v<=2200)addYear(v)}}>▦ <span><b>Add a year</b><small>Create a separate board</small></span></button><button onClick={()=>{setConfirmTarget("year");setConfirm(true);setMenu(false)}}>⌫ <span><b>Delete this year</b><small>Remove this board and its cards</small></span></button><button onClick={()=>{setConfirmTarget("journey");setConfirm(true);setMenu(false)}}>⋯ <span><b>Delete journey</b><small>Remove all years and cards</small></span></button></div>}</div>{cardOpen&&<CardDialog card={editing} cards={board.cards} close={()=>{setCardOpen(false);setEditing(null)}} save={saveCard} remove={deleteCard}/ >}{confirm&&<Modal title={confirmTarget==="year"?"Delete this year?":"Delete this journey?"} close={()=>setConfirm(false)}><p className="modal-intro">{confirmTarget==="year"?`This permanently removes the ${board.year} board and all of its cards. This action cannot be undone.`:"This permanently removes this journey, all its yearly boards, and every card. This action cannot be undone."}</p><div className="modal-actions"><span className="spacer"/><button className="secondary-btn" onClick={()=>setConfirm(false)}>Cancel</button><button className="danger-btn" onClick={confirmTarget==="year"?removeYear:removeJourney}>Delete {confirmTarget==="year"?String(board.year):"journey"}</button></div></Modal>}</main>;
}
function JourneyDialog({close,create}:{close:()=>void;create:(n:string,y:number,h:string)=>void}){const[n,N]=useState(""),[y,Y]=useState(String(new Date().getFullYear())),[h,H]=useState("The year I make it happen");return <Modal title="Start a new journey" close={close}><p className="modal-intro">Give this chapter a name. You can add more years whenever you're ready.</p><form onSubmit={e=>{e.preventDefault();if(n.trim()&&Number(y))create(n.trim(),Number(y),h.trim())}}><label>Journey name<input autoFocus required maxLength={60} placeholder="e.g. My next chapter" value={n} onChange={e=>N(e.target.value)}/></label><div className="form-row"><label>First year<input required type="number" min="1900" max="2200" value={y} onChange={e=>Y(e.target.value)}/></label><label>Board heading<input maxLength={80} value={h} onChange={e=>H(e.target.value)}/></label></div><div className="modal-actions"><button type="button" className="secondary-btn" onClick={close}>Cancel</button><button className="primary-btn">Create journey ↗</button></div></form></Modal>}
function CardDialog({card,cards,close,save,remove}:{card:Card|null;cards:Card[];close:()=>void;save:(c:Card)=>void;remove:(id:string)=>void}){
 const[t,T]=useState(card?.title??""),[s,S]=useState(card?.subtitle??""),[d,D]=useState(card?.description??""),[date,DateValue]=useState(card?.date??today()),[done,Done]=useState(card?.completed??false),[tags,Tags]=useState(card?.tags.join(", ")??""),[color,Color]=useState(card?.color??palette[0]),[shape,Shape]=useState(card?.shape??"paper"),[size,Size]=useState(card?.size??"medium"),[parent,Parent]=useState(card?.parentId??"");
 return <Modal title={card?"Edit your vision":"Pin a new vision"} close={close}><form onSubmit={e=>{e.preventDefault();const p=cards.find(c=>c.id===parent);save({id:card?.id??id(),title:t.trim(),subtitle:s.trim(),description:d.trim(),date,completed:done,tags:tags.split(",").map(v=>v.trim().replace(/^#/,"")).filter(Boolean),color,shape,size,parentId:parent||undefined,x:card?.x??(p?Math.min(76,p.x+12):12+Math.random()*52),y:card?.y??(p?p.y+125:100+Math.random()*220)})}}><label>What are you working towards?<input required autoFocus maxLength={90} placeholder="Become a Java developer" value={t} onChange={e=>T(e.target.value)}/></label><label>Short note<input maxLength={100} placeholder="The bigger picture, in a few words" value={s} onChange={e=>S(e.target.value)}/></label><label>Description<textarea rows={3} placeholder="Why does this matter to you?" value={d} onChange={e=>D(e.target.value)}/></label><div className="form-row"><label>Target date<input type="date" value={date} onChange={e=>DateValue(e.target.value)}/></label><label>Connect to<select value={parent} onChange={e=>Parent(e.target.value)}><option value="">Standalone vision</option>{cards.filter(c=>c.id!==card?.id).map(c=><option key={c.id} value={c.id}>{c.title}</option>)}</select></label></div><label>Tags <small>(comma separated)</small><input placeholder="career, learning, health" value={tags} onChange={e=>Tags(e.target.value)}/></label><div className="field-label">Card colour</div><div className="swatches">{palette.map(c=><button type="button" key={c} className={color===c?"swatch selected":"swatch"} style={{background:c}} onClick={()=>Color(c)}/>)}</div><div className="form-row"><label>Shape<select value={shape} onChange={e=>Shape(e.target.value)}><option value="paper">Soft paper</option><option value="rounded">Rounded</option><option value="ticket">Ticket</option></select></label><label>Size<select value={size} onChange={e=>Size(e.target.value)}><option value="small">Compact</option><option value="medium">Regular</option><option value="large">Large</option></select></label></div><label className="check-label"><input type="checkbox" checked={done} onChange={e=>Done(e.target.checked)}/> Mark this vision as completed</label><div className="modal-actions">{card&&<button type="button" className="delete-link" onClick={()=>remove(card.id)}>Delete vision</button>}<span className="spacer"/><button type="button" className="secondary-btn" onClick={close}>Cancel</button><button className="primary-btn">Save vision ↗</button></div></form></Modal>}
function Modal({title,close,children}:{title:string;close:()=>void;children:ReactNode}){useEffect(()=>{const f=(e:KeyboardEvent)=>{if(e.key==="Escape")close()};window.addEventListener("keydown",f);return()=>window.removeEventListener("keydown",f)},[close]);return createPortal(<div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)close()}}><section className="modal"><div className="modal-head"><h2>{title}</h2><button onClick={close}>×</button></div>{children}</section></div>,document.body)}
