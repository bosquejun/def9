// Shared SVG primitives. Coordinates are in the viewBox, delays in milliseconds.
const key='var(--key)', rule='var(--rule)', dim='var(--dim)', wash='var(--wash)'
const face='var(--face)', edge='var(--edge)', side='var(--side)', ink='currentColor'
const g=(transform,content)=>`<g transform="${transform}">${content}</g>`
const at=(x,y,c)=>g(`translate(${x} ${y})`,c)
const flat=(x,y,c)=>g(`matrix(.88 .45 -.88 .45 ${x} ${y})`,c)
const path=(d,s=rule,f='none',w=1,attrs='')=>`<path d="${d}" stroke="${s}" fill="${f}" stroke-width="${w}" ${attrs}/>`
const dot=(x,y,r,f=key,s='none')=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" stroke="${s}"/>`
const rect=(x,y,w,h,r,f,s='none')=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${f}" stroke="${s}"/>`
const text=(x,y,str,color=ink)=>`<text x="${x}" y="${y}" fill="${color}">${str}</text>`
const move=(t,x,y,c)=>`<g data-move="in" style="--t:${t}ms;--x:${x}px;--y:${y}px">${c}</g>`
const hit=(t,c)=>`<g data-move="hit" style="--t:${t}ms">${c}</g>`
const bar=(x,y,w,t,f=ink,h=3)=>`<g data-move="bar" style="--t:${t}ms">${rect(x,y,w,h,h/2,f)}</g>`
const draw=(d,t,s=key,w=2)=>path(d,s,'none',w,`pathLength="1" data-move="draw" style="--t:${t}ms"`)
const repeated=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('')
const glyph={
  box:'M-13 -7L0 -14L13 -7V7L0 14L-13 7ZM-13 -7L0 0L13 -7M0 0V14',
  add:'M-11 0H11M0 -11V11', check:'M-12 0L-4 8L13 -10',
  check2:'M-13 0L-7 6L4 -6M0 4L5 9L16 -4',
  query:'M5 5l9 9M7 -3a10 10 0 1 1 -20 0a10 10 0 1 1 20 0',
  key:'M0 -6a7 7 0 1 1 14 0a7 7 0 1 1 -14 0M2 -1L-12 13M-9 10l-4 -4M-5 6l-3 -3',
  api:'M-8 -8L-16 0L-8 8M8 -8L16 0L8 8M3 -13L-3 13',
  layers:'M-15 -5L0 -13L15 -5L0 3ZM-15 1L0 9L15 1M-15 7L0 15L15 7',
  gear:'M-14 -7H-6M1 -7H14M-14 7H3M10 7H14M-6 -11H1V-3H-6ZM3 3H10V11H3Z',
  arrow:'M-13 0H13M3 -10L13 0L3 10',
  auth:'M-11 -9L0 -14L11 -9V0Q11 9 0 15Q-11 9 -11 0ZM-5 0L-1 4L6 -4',
  swap:'M-15 -6H13L7 -12M15 6H-13L-7 12',
  clock:'M13 0a13 13 0 1 1 -26 0a13 13 0 1 1 26 0M0 -8V0L6 4',
  user:'M6 -7a6 6 0 1 1 -12 0a6 6 0 1 1 12 0M-12 12C-11 0 11 0 12 12Z',
  org:'M-4 -14H4V-6H-4ZM0 -6V0M-10 5V0H10V5M-14 5H-6V13H-14ZM6 5H14V13H6Z',
  edit:'M-12 5L5 -12L12 -5L-5 12L-13 13ZM1 -8L8 -1M-12 5L-5 12',
  page:'M-10 -14H4L11 -7V14H-10ZM4 -14V-7H11M-5 0H6M-5 6H2',
  stack:'M-12 -10H12V-4H-12ZM-12 3H12V9H-12ZM-8 -7H-6M-8 6H-6',
  disk:'M-13 -8C-13 -15 13 -15 13 -8S-13 -1 -13 -8V8C-13 15 13 15 13 8V-8M-13 0C-13 7 13 7 13 0',
  stop:'M-10 -10L10 10M10 -10L-10 10',
  alert:'M0 -14L15 12H-15ZM0 -4V3M0 7V8',
  list:'M-13 -9H-11M-13 0H-11M-13 9H-11M-5 -9H13M-5 0H13M-5 9H7',
  code:'M-8 -7L-1 0L-8 7M2 7H12',
  download:'M0 -14V5M-8 -3L0 5L8 -3M-13 5V12H13V5',
  link:'M-4 -4L3 -11A6 6 0 0 1 12 -2L5 5M4 4L-3 11A6 6 0 0 1 -12 2L-5 -5M-5 5L5 -5',
  wave:'M-15 1H-8L-4 -10L3 11L7 1H15',
  react:'M15 0A15 5 0 1 1 -15 0A15 5 0 1 1 15 0M8 13A15 5 60 1 1 -8 -13A15 5 60 1 1 8 13M-8 13A15 5 -60 1 1 8 -13A15 5 -60 1 1 -8 13',
  vue:'M-15 -11H-6L0 0L6 -11H15L0 14ZM-10 -11L0 6L10 -11',
  fast:'M-12 3L4 -14L1 -3H13L-5 15L-1 3Z',
  branch:'M-12 -10V5Q-12 10 -7 10H12M-12 -5Q-12 0 -7 0H5V-10',
  reload:'M-11 0A11 11 0 0 1 9 -6L12 -2M12 -10V-2H4M11 2A11 11 0 0 1 -9 7L-12 3M-12 11V3H-4',
  pie:'M-3 -12A13 13 0 1 0 12 3H-3ZM2 -14V-2H14Q14 -12 2 -14Z',
  grid:'M-12 -12H-2V-2H-12ZM2 -12H12V-2H2ZM-12 2H-2V12H-12ZM2 2H12V12H2Z',
  play:'M-8 -12L12 0L-8 12Z',
  mail:'M-14 -10H14V10H-14ZM-14 -10L0 1L14 -10',
  flag:'M-10 14V-13Q-4 -16 1 -13T12 -13V2Q7 5 1 2T-10 2'
}
function icon(id,t,s=key) {
  if(!glyph[id])throw Error(id)
  return draw(glyph[id],t,s,2.3)
}
function slab(x,y,r,h,c='',blue=false){
  const a=r*.51, b=blue?key:rule
  return at(x,y,
    path(`M-${r} 0V${h}L0 ${a+h}V${a}Z`,b,blue?key:edge)+
    path(`M${r} 0V${h}L0 ${a+h}V${a}Z`,b,blue?wash:side)+
    path(`M-${r} 0L0 -${a}L${r} 0L0 ${a}Z`,b,blue?wash:face,1.2)+
    flat(0,0,c))
}
function point(x,y,r,id,t,blue=false,dx=0){
  return move(t,dx,-20,slab(x,y,r,10,icon(id,t+270,blue?key:ink),blue))
}
function guides(){
  return path('M15 97L124 41L236 98L127 154ZM15 97V108M236 98V109M124 41V14M127 154V166',dim,'none',.8,'stroke-dasharray="3 4" opacity=".65"')+
    [[15,97],[236,98],[127,154],[124,41]].map(([x,y])=>at(x,y,path('M-4 0H4M0 -4V4',dim,'none',.9))).join('')
}
const cli={
  cli:['def9','code'],installation:['--help','download'],tui:['tui','list'],create:['create','box'],init:['init','branch'],add:['add','add'],upgrade:['upgrade','reload'],
  develop:['develop','play'],check:['check','check'],describe:['describe','api'],build:['build','layers'],migrate:['migrate','disk'],
  'migrate-new':['migrate new','edit'],'migrate-status':['migrate status','check2'],environment:['.env','gear'],appearance:['stdout','wave'],
  telemetry:['telemetry','check2']
}
function terminal(name) {
  const [cmd,id]=cli[name]
  const out=510+cmd.length*39
  const output={
    tui:()=>rect(9,56,109,10,2,wash)+repeated(3,n=>bar(14,60+n*11,[51,33,46][n],out+n*120,n===0?key:dim)),
    check:()=>repeated(3,n=>draw('M13 '+(61+n*11)+'l3 3 6 -6',out+n*160,key,1.6)+bar(27,60+n*11,50-6*n,out+150+n*160,rule)),
    describe:()=>text(13,70,'{',key)+bar(25,66,58,out)+bar(25,76,39,out+120,dim)+text(13,92,'}',key),
    build:()=>repeated(3,n=>bar(13,84-n*11,88-n*20,out+n*170,n===2?key:rule,6)),
    create:()=>draw('M16 57V84H25M16 72H25',out)+bar(22,58,71,out,key)+bar(28,70,40,out+210,dim)+bar(28,82,51,out+350,dim),
    develop:()=>draw('M13 75H29L36 63L43 85L50 70L55 75H100',out,key,2),
    add:()=>draw('M14 72H28M21 65V79',out,key,2)+bar(35,71,56,out+190,rule),
    upgrade:()=>repeated(3,n=>bar(14,60+n*11,58,out+n*120,n===0?key:dim))+draw('M91 88V60M84 67L91 60L98 67',out+380,key,2),
    migrate:()=>repeated(4,n=>hit(out+145*n,rect(13+n*21,67,16,10,2,n===3?key:dim))),
    'migrate-status':()=>repeated(3,n=>hit(out+n*140,dot(17,61+n*11,2.7,key))+bar(26,60+n*11,49+n*8,out+120+n*140,dim)),
    'migrate-new':()=>bar(13,61,50,out,dim)+draw('M15 71V81H28',out+100)+bar(32,80,61,out+300,key),
    environment:()=>repeated(2,n=>bar(13,61+n*15,34-n*7,out+120*n,rule)+repeated(5,j=>hit(out+160+n*120+j*65,dot(54+7*j,62+15*n,1.7,key)))),
    appearance:()=>repeated(6,n=>bar(13+n*14,69,10,out+65*n,[key,ink,rule,dim,side,wash][n],10)),
    telemetry:()=>repeated(2,n=>bar(13,62+n*15,50-n*14,out+120*n,rule)+hit(out+180+n*140,rect(80,58+n*15,20,9,4.5,n===0?key:dim)+dot(n===0?95:85,62.5+n*15,3,face))),
    installation:()=>bar(13,65,94,out,dim)+bar(13,65,73,out+200,key)+bar(13,77,42,out+490,rule),
    init:()=>draw('M15 60V83H45M15 72H39',out,key)+hit(out+250,dot(39,72,3))+hit(out+470,dot(45,83,3)),
    cli:()=>repeated(3,n=>bar(13,60+n*11,[72,53,35][n],out+n*110,[key,dim,rule][n]))
  }
  const window=rect(-6,5,156,103,8,edge,rule)+rect(0,0,156,103,8,face,rule)+
    path('M0 21H156',dim)+repeated(3,n=>dot(12+n*9,11,2.1,n===0?key:dim))+
    draw('M13 35l6 5 -6 5',260,key,2.5)+
    [...cmd].map((v,n)=>move(370+n*39,0,3,text(26+n*7.3,44,v))).join('')+
    hit(410+cmd.length*39,rect(27+cmd.length*7.3,34,6,12,1,key))+
    output[name]()
  return guides()+move(40,-15,9,g('matrix(1 -.245 0 1 28 54)',window))+
    draw('M115 142L143 156L197 128',out+70,key,1.4)+point(191,111,43,id,out+255,true,18)
}
const sdk={
  client:'api',installation:'download',configuration:'gear',queries:'query',mutations:'edit',pagination:'layers',
  'error-handling':'alert',sessions:'user','api-keys':'key',organizations:'org','tanstack-query':'reload',
  react:'react',vue:'vue','custom-fetch':'swap','server-side':'stack',cancellation:'stop'
}
function network(name){
  const i=Object.keys(sdk).indexOf(name),left=i%3===0?'box':i%3===1?'stack':'grid'
  const recv=['queries','pagination','sessions','server-side'].includes(name)
  const stop=['cancellation','error-handling'].includes(name)
  const center=i%2===0?56:64
  const signals={
    client:()=>draw('M54 111L125 148L196 111',890)+hit(1380,dot(125,148,4)),
    installation:()=>draw('M125 112V148M117 140L125 148L133 140',890),
    configuration:()=>repeated(3,n=>bar(108,125+n*7,32-n*7,850+n*140,n===1?key:dim,2)),
    queries:()=>draw('M195 114L125 150L55 114M68 114L55 114L60 125',880),
    mutations:()=>draw('M55 114L125 150L195 114M182 114L195 114L190 125',890),
    pagination:()=>repeated(3,n=>move(840+180*n,18,0,rect(100+n*17,128,13,10,2,n===2?key:rule))),
    'error-handling':()=>draw('M60 111L110 137',670)+hit(1100,at(125,140,g('scale(.62)',icon('alert',1040)))),
    sessions:()=>hit(890,dot(125,135,12,wash,key))+at(125,135,g('scale(.55)',icon('check',1040))),
    'api-keys':()=>repeated(5,n=>hit(820+n*120,dot(105+n*10,135,2.4,key))),
    organizations:()=>draw('M125 113V146M125 130L95 116M125 130L155 116',770)+repeated(3,n=>hit(1060+n*170,dot(95+30*n,n===1?146:116,3))),
    'tanstack-query':()=>draw('M78 113L125 137L173 113M173 124L125 148L78 124',880),
    react:()=>repeated(3,n=>hit(790+n*180,at(125,135,g('rotate('+60*n+')',path('M-19 0a19 6 0 1 1 38 0a19 6 0 1 1 -38 0',key))))),
    vue:()=>draw('M97 121L125 148L153 121',790)+draw('M110 121L125 135L140 121',1050),
    'custom-fetch':()=>draw('M69 109L125 138L155 123',690)+draw('M181 119L125 148L102 136',1110),
    'server-side':()=>repeated(3,n=>move(850+n*130,0,6,rect(109,139-n*7,32,5,1,n===2?key:rule))),
    cancellation:()=>draw('M54 112L104 138',700)+at(125,139,icon('stop',1100))
  }
  return guides()+path('M43 110L125 152L207 110',dim,'none',1,'stroke-dasharray="3 4"')+
    draw(recv?'M203 104L125 64L47 104':'M47 104L125 64L203 104',290,key,2)+
    point(46,98,35,left,recv?800:0,false,-15)+
    point(204,98,35,stop?'stop':i%2?'disk':'stack',recv?0:800,false,15)+
    move(340,0,-24,slab(125,center,52,14,g('scale(1.55)',icon(sdk[name],615)),true))+
    signals[name]()
}
const ref={
  reference:['API','api'],'core-api':['core','box'],'server-api':['server','stack'],'migration-api':['SQL','disk'],
  adapters:['adapter','link'],configuration:['config','gear'],environment:['.env','key'],http:['HTTP','swap'],
  errors:['4xx','alert'],roadmap:['next','flag'],packages:['npm','grid'],
  telemetry:['data','check2']
}
function blueprint(name){
  const [label,id]=ref[name],i=Object.keys(ref).indexOf(name)
  const order=[[0,1,2,3],[1,0,2,3],[3,2,1,0],[0,2,1,3],[0,3,1,2],[2,1,3,0],[3,0,2,1],[1,2,0,3],[3,1,2,0],[2,3,0,1],[1,3,0,2],[2,0,3,1]][i]
  const sheet=rect(0,0,137,104,4,face,rule)+path('M0 25H137M37 25V104',dim)+
    text(12,17,label,key)+repeated(4,n=>bar(10,35+16*n,11+n%2*6,445+order[n]*110,dim))+
    repeated(4,n=>bar(47,35+16*n,22+(i*17+23*n)%56,520+order[n]*115,n===i%4?key:rule))
  return guides()+move(0,-15,4,g('matrix(.95 -.28 0 1 43 58)',rect(-12,7,137,104,4,side,rule)))+
    move(170,0,-20,g('matrix(.95 -.28 0 1 43 58)',sheet))+
    draw('M174 35L214 24V78',600,key,1.3)+hit(1180,dot(214,78,4))+
    point(182,123,46,id,920,true,16)
}
const blocks={catalog:'grid',auth:'auth',organizations:'org',admin:'pie','admin/screens':'stack'}
function modules(name) {
  const i=Object.keys(blocks).indexOf(name)
  const [a,b,c,d]=[[40,230,420,730],[360,50,500,810],[210,480,45,650],[50,410,410,690],[600,290,290,50]][i]
  return guides()+point(125,48,45,'box',a,false,-17)+point(74,75,45,'key',b,false,-26)+
    point(176,75,45,'user',c,false,26)+point(125,102,45,blocks[name],d,true,i%2?-15:15)+
    draw('M72 105L125 132L178 105',1150,key,1.3)
}
const fw={
  index:'layers',installation:'download','existing-project':'link','project-structure':'org',architecture:'box',
  modules:'grid',contracts:'api',models:'list','handlers-and-services':'gear',authentication:'user',permissions:'auth',
  'rate-limiting':'clock','jobs-and-events':'stack',events:'wave',fastify:'fast',sqlite:'disk',rest:'swap',openapi:'page',
  waitlist:'mail',deploy:'play',backup:'reload',postgres:'disk',caching:'fast',frontend:'page'
}
function layers(name){
  const i=Object.keys(fw).indexOf(name),offset=(i%3-1)*11
  if(name==='sqlite'||name==='backup'||name==='models'){
    return guides()+repeated(3,n=>move(n*230,name==='models'?18:name==='backup'?-18:0,name==='backup'?14:-25,at(125,110-n*26,
      path('M-63 0v17a63 24 0 0 0 126 0V0Z',rule,n===1?wash:side)+
      path('M-63 0a63 24 0 1 0 126 0a63 24 0 1 0 -126 0',n===1?key:rule,face)+
      hit(n*230+460,dot(41,26,2,key)))))+flat(125,58,g('scale(1.55)',icon(fw[name],900)))
  }
  if(name==='uploads'){
    return guides()+point(62,78,46,'page',0,false,-14)+
      draw('M71 98L125 125L185 95M174 94L185 95L180 105',380,key,2)+
      point(182,74,49,'disk',720,true,16)+
      draw('M176 113L125 139L74 113M85 112L74 113L79 123',1080,key,2)
  }
  if(name==='postgres'){
    // The app on one side, and its database server on the other.
    return guides()+point(66,82,46,'box',0,false,-14)+draw('M74 101L128 128L166 109',420,key,2)+
      repeated(3,n=>move(620+n*190,14,-20,at(180,112-n*21,
        path('M-41 0v13a41 16 0 0 0 82 0V0Z',n===2?key:rule,n===2?key:side)+
        path('M-41 0a41 16 0 1 0 82 0a41 16 0 1 0 -82 0',n===2?key:rule,face)+
        hit(n*190+990,dot(27,17,2,n===2?face:key)))))+hit(560,dot(128,128,4))
  }
  if(name==='caching'){
    // The app gets most answers from the near tile, and few from the far disk.
    return guides()+at(190,56,path('M-34 0v12a34 13 0 0 0 68 0V0Z',rule,side)+path('M-34 0a34 13 0 1 0 68 0a34 13 0 1 0 -68 0',rule,face))+
      path('M150 101L188 82',dim,'none',1.2,'stroke-dasharray="3 4"')+point(60,82,46,'box',0,false,-14)+
      draw('M66 103L112 126',420,key,2)+point(140,110,46,fw[name],640,true,19)+draw('M104 140L58 117L66 114M58 117L61 124',1050,key,2)
  }
  if(['events','rest','handlers-and-services','existing-project','deploy','fastify','waitlist','frontend'].includes(name)){
    const tracks={
      events:'M72 99L102 115L114 109L126 134L134 119L146 123L197 95',
      rest:'M72 99L130 129L197 95M190 108L130 139L85 116',
      'handlers-and-services':'M72 99L130 129V103M130 129L197 95',
      'existing-project':'M72 99L130 129M197 95L130 129',
      deploy:'M72 99L130 129L185 101M176 100L185 101L181 109',
      fastify:'M72 99L117 122L137 112L130 129L197 95',
      waitlist:'M72 99L130 129L197 95',
      frontend:'M197 95L130 129L72 99M83 96L72 99L77 109'
    }
    return guides()+point(64,80,46,'box',0,false,-14)+draw(tracks[name],420,key,2)+
      hit(790,dot(130,129,4))+point(179,75,51,fw[name],775,true,19)
  }
  const [dx,dy]={
    index:[0,-25],installation:[0,-36],'project-structure':[-21,-15],architecture:[23,-10],
    modules:[-16,8],contracts:[12,14],authentication:[-10,-20],permissions:[10,-21],
    'rate-limiting':[20,10],'jobs-and-events':[-20,-8],openapi:[-8,-32]
  }[name]
  return guides()+move(0,-18,6,slab(125,108,73,10))+
    move(240,19,-6,slab(125+offset,82,73,9,'',true))+
    move(560,dx,dy,slab(125,54,73,11,g('scale(1.75)',icon(fw[name],840))))+
    draw('M52 119L125 156L198 119',1030,key,1.3)
}
export function art(group,name){
  const make={client:network,cli:terminal,'(modules)':modules,'(reference)':blueprint,'(guide)':layers}[group]
  const id=name==='index'&&(group==='client'||group==='cli')?group:name
  return `<svg xmlns="http://www.w3.org/2000/svg" data-def9-art="" data-slot="header-drawing" aria-hidden="true" viewBox="0 0 250 176" width="224" height="158" fill="none">${make(id)}</svg>`
}
