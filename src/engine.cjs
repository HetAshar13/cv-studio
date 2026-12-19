"use strict";
// All layout distances are in PDF points measured down from the top of the page.
function compose(cv, assets, ats=false) {
  validateShape(cv);
  cv=normalizeProjects(cv);
  if(!cv.education.length&&!cv.experience.length&&!cv.projects.length)throw Error('Include at least one main section.');
  const d=designFor(cv.design);
  const fonts=d.font==='Karla'?assets.fonts:assets.families[d.font];
  const flipped=d.sidebar==='right', mainX=flipped?-191.5:0, sideX=flipped?405.96:0;
  // Match the visible letter heights of the bundled families.
  const optical={'Karla':1,'DejaVu Sans':.89,'DejaVu Serif':.87}[d.font];
  const scale=d.scale/100;
  const accent=d.accent.slice(1).match(/../g).map(v=>parseInt(v,16)/255);
  const rgb=xs=>xs.map(v=>String(+v.toFixed(7))).join(' ');
  const highlight=d.accent==='#55868C'?'0.13 0.34 0.37':rgb(accent.map(v=>v*.76));
  const offset=(x,ops)=>!x?ops:'q\n1 0 0 1 '+(x/.75)+' 0 cm\n'+ops+'Q\n';
  const fail=msg=>{throw Error(msg)};
  const num=n=>String(+n.toFixed(6));
  const hex=i=>i.toString(16).padStart(4,'0');
  const used=new Set(), wraps=[];

  function text(s,key){
    if(typeof s!=='string'||!s.trim())fail('Enter text for '+key+' or remove the entry.');
    if(s.includes('****')||(s.split('**').length%2)===0)fail('Close the bold marks in '+key+' with **.');
    return s.normalize('NFC').trim().replace(/\s+/g,' ');
  }
  function check(o,keys,where){
    if(!o || Array.isArray(o) || typeof o!=='object')fail('Check the fields in '+where+'.');
    for(let k of Object.keys(o))if(!keys.includes(k)) fail('Unknown field “'+k+'” in '+where+'.');
  }
  const left=d.side, right=d.main;
  const contact=['phone','email','location','work','github','linkedin'];
  check(cv,['name','profile','contact','headings','headline','privacy','design','photo',...left,...right],'CV');
  check(cv.headings,['contact',...left,...right],'headings');
  check(cv.contact,contact,'contact');
  for(const k of [...left,...right])if(!Array.isArray(cv[k]))fail('Use a list for '+k+'.');
  const white='1 1 1',black='0 0 0',teal=rgb(accent);
  const heading=(side)=>side?{x:6,end:183,size:15,track:2.25,bold:true,center:true,one:true,color:white}:{x:202.5,end:584.25,size:13.5,track:1.5,bold:true,center:true,one:true};
  const normal={x:202.5,end:584.25,size:9.5,lead:10.7,justify:true};
  const sub={x:12.75,end:177,size:8.8,lead:10.3,color:white,justify:true};
  const styles={
    headline:{x:202.5,end:588,size:11.5,bold:true,center:true,one:true,track:1.15,color:highlight},
    name:{x:202.5,end:588,size:26.25,bold:true,center:true,one:true},
    profile:{...sub,size:9.5,lead:12.4,italic:true},
    title:{...normal,size:9.75,lead:10.5,bold:true,color:teal,justify:false},
    subtitle:{...normal,size:9.75,lead:10.5,justify:false},
    grade:normal,thesis:normal,courses:normal,
    bullet:{...normal,x:209,indent:209},
    label:{...sub,bold:true,size:10,lead:11.3,justify:false},detail:sub
  };
  for(let k of ['contact',...left])styles[k]=heading(true);
  for(let k of right)styles[k]=heading(false);
  for(let k of contact)styles[k]={x:14,end:176,size:8.25,one:true,color:white};
  styles.github=styles.linkedin={x:14,end:176,size:8.25,track:.1,one:true,color:white};
  function shape(chars,size,track){
    let prev=null,wire='',width=0;
    for(const {ch,id} of chars){
      let f=fonts[id],gid=f.ids[ch];
      if(gid===undefined) fail(d.font+' cannot print “'+ch+'”. Replace this character before export.');
      used.add(id);
      const kern=(prev?.id===id && f.kern[prev.gid*2048+gid])||0;
      if(prev?.id!==id){
        if(prev)wire+='>] TJ\n';
        wire+='/K'+id+' '+num(size/.75)+' Tf\n[<';
      }else if(kern)wire+='> '+num(-kern)+' <';
      wire+=hex(gid);
      width+=(f.width[gid]+kern)*size/1000+track;
      prev={gid,id};
    }
    return {wire:wire+'>] TJ\n',width};
  }
  function fresh(key,value,s){
    const factor=optical*(ats||s.one?1:scale);
    s={...s,size:s.size*factor,lead:(s.lead||0)*(ats?1:scale)};
    let words=[[]],bold=false;
    for(let part of value.split('**')){
      for(let ch of part){
        if(ch===' '){if(words.at(-1).length)words.push([]);continue;}
        const strong=bold||s.bold;
        const id=s.italic?(strong?3:2):(strong?4:5);
        words.at(-1).push({ch,id});
      }
      bold=!bold;
    }
    if(!words.at(-1).length)words.pop();
    if(!words.length)fail('No printable words in '+key+'.');
    let track=s.track||0;
    const measure=chars=>({...shape(chars,s.size,track),chars,str:chars.map(v=>v.ch).join('')});
    const space=w=>fonts[w.chars.at(-1).id].width[fonts[w.chars.at(-1).id].ids[' ']]*s.size/1000+track;
    let list=words.map(measure);
    if(s.one && track){
      const excess=list.reduce((a,w,j)=>a+w.width+(j?space(list[j-1]):0),0)-track-(s.end-s.x);
      if(excess>0){track=Math.max(0,track-excess/Math.max(1,value.replaceAll('**','').length-1));list=words.map(measure);}
    }
    let rows=[],row=[],len=0;
    function flush(){rows.push({row,len});row=[];len=0;}
    for(let w of list){
      let gap=row.length?space(row.at(-1)):0;
      if(row.length && len+gap+w.width-track>s.end-(rows.length?s.indent||s.x:s.x)+.01){flush();gap=0;}
      if(w.width-track>s.end-(rows.length?s.indent||s.x:s.x)+.01)fail('Shorten “'+w.str.slice(0,28)+'” in '+key+'. It exceeds the column width.');
      row.push(w);len+=gap+w.width;
    }
    flush();
    if(s.one && rows.length>1)fail('Shorten '+key+' to fit a single line.');
    // Plan line breaks from measured glyph widths.
    // Keep word order, allow a shorter layout if it fits without crowding.
    const cap=i=>s.end-(i?s.indent||s.x:s.x)+track;
    const tokens=r=>r.row.filter(w=>!['|','·'].includes(w.str)).length;
    const share=()=>rows.at(-1).len/cap(rows.length-1);
    const natural=share();
    const sep=w=>['|','·'].includes(w?.str);
    if(rows.length>1 && rows.length<25){
      const prefix=[0],nt=[0],letters=[0];
      for(const w of list){
        prefix.push(prefix.at(-1)+w.width+space(w));
        nt.push(nt.at(-1)+Number(!sep(w)));
        letters.push(letters.at(-1)+w.chars.length-1);
      }
      const width=(i,j)=>prefix[j]-prefix[i]-space(list[j-1]);
      const catalog=(key==='detail'||key==='courses')&&list.some(sep);
      // A new physical row replaces its list separator. Never drop a list item.
      // Let the last line run short before breaking an otherwise full line early.
      const solve=height=>{
        let prev=new Map([[0,{cost:0,path:[]}]]);
        for(let n=0;n<height;n++){
          const next=new Map(),last=n===height-1;
          for(const [i,state] of prev){
            for(let j=last?list.length:i+1;j<=list.length-(height-n-1);j++){
              const len=width(i,j),fill=len/cap(n),room=cap(n)-len;
              const spaces=j-i-1,chars=letters[j]-letters[i];
              const count=nt[j]-nt[i];
              if(room<-.01-s.size*(.032*spaces+((s.justify && !last) ? .012*chars : 0)))break;
              if(!count||sep(list[i])||sep(list[j-1]))continue;
              const boundary=catalog&&sep(list[j]),end=j+Number(boundary);
              if(!last && end>=list.length)continue;
              let cost=state.cost,spread=0,extra=Math.min(0,room/Math.max(1,spaces));
              if(s.justify&&!last){
                if(!spaces)continue;
                spread=room<0?Math.max(-.012*s.size,Math.min(0,room+s.size*.022*spaces)/Math.max(1,chars)):
                  Math.min(.027*s.size,Math.max(0,room-s.size*.082*spaces)/Math.max(1,chars));
                extra=(room-spread*chars)/spaces;
                cost+=(extra/s.size)**2*5+(spread/s.size)**2*55+Math.max(0,extra/s.size-.16)**2*110+(extra>s.size*.21?8:0);
                if(catalog&&!boundary)cost+=.65;
              }else{
                const pair=list[j-1].str+' '+(list[j]?.str||'');
                const split=/^(?:University of|Bachelor of|Master of|machine learning|data science|Power BI|GitHub Actions)$/i.test(pair);
                cost+=last?3*Math.max(0,.40-fill)**2:(1-fill)**2;
                if(!last){
                  if(catalog&&!boundary)cost+=.43;
                  if(split)cost+=.026;
                  if(/[.!?]$/.test(list[j-1].str))cost-=.006;
                  if(/^(?:and|in|of|for|a|the|with|to|on|at|as|from|by)$/i.test(list[j-1].str))cost+=.009;
                }
                if(room<0)cost+=.008;
              }
              if(count<2)cost+=12;
              if(fill<.35)cost+=.29;
              if(fill<.24)cost+=1.2;
              if(!next.has(end)||next.get(end).cost>cost)
                next.set(end,{cost,path:[...state.path,{row:list.slice(i,j),len,spread,extra}]});
            }
          }
          prev=next;
        }
        return prev.get(list.length);
      };
      const shorter=rows.length>1?solve(rows.length-1):null;
      const best=shorter&&shorter.cost<1?shorter:solve(rows.length);
      if(best)rows=best.path;
    }
    function paint(y){
      // Check physical length as well as percentage. In the wider ATS column,
      // a four-word ending may be as long as most of a sidebar line.
      if(rows.length>1||sep(rows[0].row[0])||sep(rows[0].row.at(-1))){
        const tail=rows.at(-1),count=tokens(tail);
        const reason=rows.some(r=>sep(r.row[0])||sep(r.row.at(-1)))?'Remove a dangling list separator':
          rows.some(r=>tokens(r)<2)||share()<.35&&(count<3||tail.len<98)?'Rewrite the short line':
          s.justify&&rows.slice(0,-1).some(r=>r.extra===undefined||r.extra>s.size*.21||r.extra<-.033*s.size)?
            'Rephrase for even word spacing or regroup the list':'';
        const dx=ats?0:s.x<189?sideX:mainX;
        wraps.push({key,natural,ratio:share(),count,reason,
          start:s.x+dx,end:s.end+dx,y,lead:s.lead,justify:!!s.justify,
          fills:rows.map((r,i)=>r.len/cap(i)),
          gaps:rows.map(r=>r.extra||0),
          lines:rows.map(r=>r.row.map(w=>w.str).join(' '))});
      }
      const run=(x,yy,word)=>'1 0 0 -1 '+num(x/.75)+' '+num(yy/.75)+' Tm\n'+word.wire;
      return rows.map(({row,len},i)=>{
        let x=i?s.indent||s.x:s.x,yy=y+i*(s.lead||0),room=s.end-x-len+track;
        const {spread=0,extra=0}=rows[i];
        let ops='q\n'+(s.color||black)+' rg\nBT\n'+num((track+spread)/.75)+' Tc\n';
        if(s.center)x+=room/2;
        if(!i && key==='bullet')ops+=run(s.marker??202.5,yy,measure([{ch:'•',id:5}]));
        for(let [pos,w] of row.entries()){
          ops+=run(x,yy,w);
          if(pos<row.length-1)ops+='<'+hex(fonts[w.chars.at(-1).id].ids[' '])+'> Tj\n';
          x+=w.width+space(w)+extra+spread*(w.chars.length-1);
        }
        ops+='ET\nQ\n';
        return ops;
      }).join('');
    }
    return {dy:(rows.length-1)*(s.lead||0),paint,width:rows[0].len-track};
  }
  function block(k,v,group){
    v=text(v,k);
    let s=styles[k];
    if(group==='certificates'||group==='languages')s={...s,x:group==='certificates'?14.25:13.5,end:177.75};
    return fresh(k,v,s);
  }
  let side=[],main=[],col=side;
  function add(k,v,gap,tighten=0,group){
    let b;
    try{b=block(k,v,group);}catch(e){const section=col===main?right:left;
      const title=col.slice().reverse().find(x=>section.includes(x.k));
      const where=group||title?.k||k;
      const snippet=typeof v==='string' && v.length>30?' Near “'+v.slice(0,30).replaceAll('**','')+'…”':'';
      fail(where[0].toUpperCase()+where.slice(1)+' — '+e.message+snippet);
    }
    col.push({k,b,gap,tighten});
  }
  add('profile',cv.profile,146);
  const fields=contact.filter(k=>cv.contact[k].trim());
  if(fields.length)add('contact',cv.headings.contact,22,2);
  fields.forEach((k,i)=>add(k,cv.contact[k],i?16:18));
  for(let k of left){
    if(!cv[k].length)continue;
    add(k,cv.headings[k],{languages:25.78985775,skills:18.952431,certificates:21.7576995}[k],k==='languages'?5:2);
    cv[k].forEach((entry,i)=>{
      check(entry,['title','detail'],k);
      const lang=k==='languages';
      add('label',entry.title,lang?(i?18:18.75):(i?18.16663:19.578708),i?4.5:2,k);
      add('detail',entry.detail,lang?(i?12.75:13.5):13.346439,1.8,k);
    });
  }
  col=main;
  add('name',cv.name,29.25);
  if(cv.headline)add('headline',cv.headline,24);
  for(let k of right){
    if(!cv[k].length)continue;
    const edu=k==='education';
    add(k,cv.headings[k],main.length===1?27:main.at(-1).k==='headline'?20:25.5);
    cv[k].forEach((entry,i)=>{
      check(entry,edu?['title','subtitle','grade','courses','thesis']:['title','subtitle','bullets','link'],k);
      const gap=!i?18:edu&&i===2?19.5:k==='projects'&&i===3?16.5:17.25;
      add('title',entry.title,gap,i?3.5:2.25);
      if(entry.link){if(col.at(-1).b.dy)fail('Shorten linked titles to a single line.');col.at(-1).href=entry.link;}
      add('subtitle',entry.subtitle,12,1);
      if(edu){
        if(entry.grade!=null && entry.grade!=='')add('grade',entry.grade,i===2?12:11.25,.5);
        if(entry.courses!==undefined && !Array.isArray(entry.courses))fail('Use a list for courses.');
        if(entry.courses?.length)add('courses',entry.courses.map(c=>text(c,'course')).join(' · '),entry.grade?10.7:11.25);
        if(entry.thesis)add('thesis',entry.thesis,18,5);
      }else{
        if(!Array.isArray(entry.bullets))fail('Use a list for bullets in '+entry.title);
        entry.bullets.forEach((v,j)=>add('bullet',v,12.25,1));
      }
    });
  }
  let reports=[],links=[];
  function render(items,limit,label){
    if(items===main && cv.privacy)limit-=22;
    let total=items.reduce((a,o)=>a+o.gap+o.b.dy,0);
    const flex=items.reduce((a,o)=>a+o.tighten,0),over=total-limit;
    if(over>flex+.001)fail(label+' is about '+Math.ceil((over-flex)/9)+' line(s) too long. Shorten it before exporting.');
    // Aim for the same final baseline on both sides. Share spare space across
    // entry breaks and headings first. Limit each gap for very short drafts.
    const target=items===main && cv.privacy?801:823;
    const capacity=({k})=>({
      education:4,experience:4,projects:4,title:7,subtitle:2,grade:2,
      courses:1.75,thesis:1.5,bullet:4,contact:7,languages:8,
      certificates:8,skills:8,label:6.25,detail:3
    }[k]||0);
    const room=items.reduce((sum,item)=>sum+capacity(item),0);
    const added=Math.min(room,Math.max(0,target-total));
    const stretch=room?added/room:0;
    // Use bounded gap compression for dense pages.
    const reduced=Math.min(flex,Math.max(0,total-target));
    const ratio=flex?reduced/flex:0;
    const baseline=total+added-reduced;
    reports.push({label,remaining:Math.max(0,target-baseline),tightened:reduced,added,baseline});
    let y=0,key=items===main?'header':'profile';
    for(const {k,b,gap,tighten,href} of items){
      if(k==='contact'||left.includes(k))key=k;
      if(right.includes(k))key='body';
      let ops='';
      const previous=y;
      y+=gap-tighten*ratio+capacity({k})*stretch;


      ops+=b.paint(y);
      if(contact.includes(k)){
        const value=cv.contact[k].trim();
        const uri=address(k,value);
        if(uri)links.push({uri,y,x:14,end:Math.min(177,14+b.width),h:8.25});
      }
      if(['github','linkedin','email'].includes(k)){
        const x=styles[k].x;
        ops+=rule(x,Math.min(184,x+(b.width||78)),y+1.25,.48,white);
      }
      if(href){
        const edge=Math.min(584,202.5+b.width);
        links.push({uri:href,y,x:202.5,end:edge,h:10});
        ops+=rule(202.5,edge,y+1.55,.45,teal);
      }
      if(right.includes(k)&&items.find(q=>right.includes(q.k)).k!==k){
        // Center the divider in the visible gap between descenders and capitals.
        const center=(previous+2+y-9)/2;
        ops+=rule(202.5,584.25,center-1,2,teal);
      }
      buckets[key].push(offset(items===main?mainX:sideX,ops));
      y+=b.dy;
    }
  }
  // Single-column PDF. Render every item from the same model, with the same fonts
  // and explicit spaces. Keep contact details in text, without a portrait or icons.
  function single(){
    const x=29,end=566,ink='0.08 0.16 0.19',navy=d.accent==='#55868C'?'0.06 0.31 0.34':highlight;
    function layout(size,compact=false){
      let rows=[],total=0,flex=0;
      const body={x,end,size,lead:size*(compact?1.06:1.115),color:ink};
      function line(value,style={},before=0,weight=1,key='plain',href=null){
        if(!value)return;
        const st={...body,justify:!style.one,...style},b=fresh(key,text(value,key),st);
        const gap=(rows.length?st.size*(compact?1.055:1.105):st.size+18)+before*(compact ? .63 : 1);
        total+=gap+b.dy;flex+=weight;
        rows.push({b,gap,weight,st,key,href});
      }
      line(cv.name,{size:21,bold:true,one:true,center:true},0,0);
      // Preserve the full link targets while keeping the contact row compact.
      const style={size:8.7,center:true,one:true,color:'0.17 0.26 0.28'};
      const contacts=fields.map(k=>{
        const value=text(cv.contact[k],k), uri=address(k,value);
        const label=uri&&({github:'GitHub',linkedin:'LinkedIn'})[k]||value;
        return {label,uri};
      });
      const measure=v=>fresh('contact',v,{...body,...style,end:1e6}).width;
      const join=row=>row.map(c=>c.label).join(' · ');
      const rowsOfContacts=contactRows(contacts, row=>measure(join(row)),end-x);
      rowsOfContacts.forEach((row,index)=>{
        line(join(row),style,index?2:6,.25);
        const last=rows.at(-1),start=(x+end-last.b.width)/2;
        row.forEach(({label,uri},i)=>{
          if(!uri)return;
          const right=start+measure(join(row.slice(0,i+1)));
          (last.parts??=[]).push({uri,x:right-measure(label),end:right});
        });
      });
      line(cv.profile,{},11,1.3,'summary');
      const section=k=>line(cv.headings[k],{size:size+1.15,bold:true,track:.7,color:navy,one:true},4,2,'section');
      for(const k of right){
        if(!cv[k].length)continue;
        section(k);
        for(const [i,e] of cv[k].entries()){
          line(e.title,{bold:true,size:size+.45,color:e.link?navy:ink},i?2.75:1.75,1.25,'title',e.link);
          line([e.subtitle,e.grade].filter(Boolean).join('  |  '),{color:'0.17 0.24 0.26'},.25,.25);
          if(e.courses?.length)line(e.courses.join(' · '),{},0,1,'courses');
          if(e.thesis)line(e.thesis,{},0,1,'thesis');
          for(const b of e.bullets||[])line(b,{x:x+9,indent:x+9,marker:x},.5,.65,'bullet');
        }
      }
      for(const k of (cv.design?.side?left:['certificates','skills','languages'])){
        if(!cv[k].length)continue;
        section(k);
        const pairs=cv[k].map(o=>'**'+o.title.replaceAll('**','')+'** · '+o.detail);
        if(k==='skills')for(const v of pairs)line(v,{},.6,.6,'detail');
        else if(k==='languages')line(pairs.join('  |  '),{},1,.75);
        else for(const v of pairs)line(v,{},.45,.4);
      }
      if(cv.privacy)line(cv.privacy,{size:8.25,lead:9,color:ink},4,1);
      return {total,rows,flex};
    }
    let spec;
    for(let n=109;n>=87;n--){
      spec=layout(n/10);if(spec.total<=811)break;
    }
    if(spec.total>818)spec=layout(8.7,true);
    if(scale!==1){
      const requested=spec.rows.find(r=>r.key==='bullet')?.st.size||spec.rows.find(r=>r.key==='title').st.size-.45;
      spec=layout(requested*scale);
      if(spec.total>818)spec=layout(requested*scale,true);
    }
    const {total,rows,flex}=spec;
    if(total>818) fail('ATS is about '+Math.ceil((total-815)/10)+' line(s) too long. Shorten the least relevant text.');
    const extra=Math.max(0,Math.min(3.75,(818-total)/flex));
    let y=0,ops='1 0 0 -1 0 841.92 cm\n0.75 0 0 0.75 0 0 cm\n';
    for(const {b,gap,weight,st,key,href,parts} of rows){
      y+=gap+weight*extra;
      if(key==='section'){
        const begin=x+b.width+8;
        if(begin<end)ops+=rule(begin,end,y-st.size*.33,.55,d.accent==='#55868C'?'0.59 0.72 0.72':rgb(accent.map(v=>.54+.46*v)));
      }
      for(const p of parts||[]){
        links.push({...p,y,h:st.size});
        if(p.uri.startsWith('https:'))ops+=rule(p.x,p.end,y+1.6,.38,navy);
      }
      if(href)links.push({uri:href,x,end:x+b.width,y,h:st.size});
      ops+=b.paint(y);y+=b.dy;
    }
    reports.push({label:'ATS',remaining:818-y,baseline:y,tightened:0,added:extra*flex});
    return ops;
  }
  function rule(x,end,y,h,color){
    return 'q\n'+color+' rg\n'+[x,y,end-x,h].map(n=>num(n/.75)).join(' ')+' re f\nQ\n';
  }
  function address(k,v){
    if(k==='email'&&/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(v))return 'mailto:'+v;
    if(k==='github'&&/^(?:https?:\/\/)?github\.com\/[a-z\d-]+\/?$/i.test(v))return 'https://github.com/'+v.split('/').filter(Boolean).at(-1);
    if(k==='phone'&&/^[+\d ()-]+$/.test(v)&&v.replace(/\D/g,'').length>=8)return 'tel:'+v.replace(/[^+\d]/g,'');
    if(k==='linkedin'&&/^https:\/\/(?:www\.)?linkedin\.com\/in\/[a-z0-9-]+\/?$/i.test(v))return v;
    if(k==='linkedin'&&/^@[a-z0-9-]+$/i.test(v))return 'https://linkedin.com/in/'+v.slice(1);
  }
  for(const e of [...cv.experience,...cv.projects]){
    if(e.link&&!/^https:\/\/[a-z0-9.-]+(?:\/[a-z0-9_.~/%#?&=+-]*)?$/i.test(e.link))fail('Use a simple HTTPS project URL or leave the link blank.');
  }
  const buckets={header:[],contact:[],profile:[],body:[],languages:[],certificates:[],skills:[]};
  function signature(){
    render(main,835.5,'Main column');render(side,832,'Sidebar');
    let body=['header','contact','profile','body',...left].flatMap(k=>buckets[k]).join('');
    if(cv.privacy){
      const footer=fresh('privacy',text(cv.privacy,'privacy'),{x:202.5,end:584.25,size:7.3,lead:8.1,color:'0.22 0.26 0.27'});
      if(footer.dy>8.11)fail('Shorten the privacy statement to two lines.');
      body+=offset(mainX,footer.paint(828-footer.dy));
    }
    const init='1 0 0 -1 0 841.92 cm\n0.75 0 0 0.75 0 0 cm\n';
    const background=rule(sideX,sideX+189,0,841.92,teal);
    const stripe=rule(mainX+273,mainX+517,36,3,teal);
    for(const link of links){
      const dx=link.x<189?sideX:mainX;link.x+=dx;link.end+=dx;
    }
    // A circular monogram is the default. Only the signature layout can embed a photo.
    const circle='126 25 m 162.45 25 192 54.55 192 91 c 192 127.45 162.45 157 126 157 c 89.55 157 60 127.45 60 91 c 60 54.55 89.55 25 126 25 c h\n';
    const names=cv.name.trim().replaceAll('**','').split(/\s+/);
    const initials=[...new Set([0,names.length-1])].map(i=>names[i][0]).join('').toUpperCase();
    const emblem=cv.photo?circle+'W n\n132 0 0 -132 60 157 cm\n/I1 Do\n':
      fresh('initials',initials,{x:46,end:143,size:35,bold:true,center:true,one:true,color:white}).paint(80);
    const badge=offset(sideX,'q\n1 1 1 RG 2 w\n'+circle+'S\n'+emblem+'Q\n');
    return init+background+stripe+badge+body;
  }
  const content=ats?single():signature();

  const obj={
    1:'<< /Type /Pages /Count 1 /Kids [7 0 R] >>',
    3:'<< /Type /Catalog /Pages 1 0 R >>',
    6:'<< /Font << >> >>',
    7:'<< /Type /Page /Parent 1 0 R /MediaBox [0 0 594.96 841.92] /Contents 5 0 R /Resources 6 0 R >>'
  };
  if(!ats && cv.photo){
    const {size,data}=cv.photo;
    const jpeg=atob(data);
    obj[6]='<< /XObject << /I1 11 0 R >> /Font << >> >>';
    obj[11]='<< /Type /XObject /Subtype /Image /ColorSpace /DeviceRGB /Width '+size+' /Height '+size+' /BitsPerComponent 8 /Filter /DCTDecode /Length '+jpeg.length+' >>\nstream\n'+jpeg+'\nendstream';
  }
  obj[5]='<< /Length '+content.length+' >>\nstream\n'+content+'endstream';
  for(let id of used){
    const {n,res}=fonts[id];
    res.forEach((v,i)=>obj[n+i]=atob(v));
    obj[6]=obj[6].replace('/Font <<','/Font <<\n /K'+id+' '+n+' 0 R');
  }
  if(links.length){
    const annotations=links.map(({uri,y,x,end,h})=>'<</Type /Annot /Subtype /Link /Rect ['+[x,841.92-y-2,end,841.92-y+h].map(num).join(' ')+'] /Border [0 0 0] /A <</S /URI /URI ('+uri+')>>>>');
    obj[7]=obj[7].replace('<<','<< /Annots ['+annotations.join(' ')+'] ');
  }
  let pdf='%PDF-1.6\n%\xE2\xE3\xCF\xD3\n',xref='0000000000 65535 f \n';
  const count=1+Math.max(...Object.keys(obj).map(Number));
  for(let i=1;i<count;i++){
    xref+=String(pdf.length).padStart(10,'0')+' 00000 n \n';
    pdf+=i+' 0 obj\n'+(obj[i]||'null')+'\nendobj\n';
  }
  const start=pdf.length;
  pdf+='xref\n0 '+count+'\n'+xref+'trailer\n<< /Size '+count+' /Root 3 0 R >>\nstartxref\n'+start+'\n%%EOF\n';
  const bytes=new Uint8Array(pdf.length);
  for(let i=0;i<bytes.length;i++)bytes[i]=pdf.charCodeAt(i);
  const problems=wraps.filter(w=>w.reason).map(w=>
    (ats?'ATS':'Signature')+' — '+w.reason+' near “'+w.lines[0].slice(0,42)+'…”');
  const review=wraps.filter(w=>!w.reason&&w.ratio<.5).map(w=>
    (ats?'ATS':'Signature')+' · '+Math.floor(100*w.ratio)+'% final line · '+w.lines[0].slice(0,44)+'…');
  return {bytes,reports,wraps,problems,review};
}
// Application-specific settings. Never persist them in the template or global state.
function designFor(input={}){
 const defaults={font:'Karla',accent:'#55868C',scale:100,sidebar:'left',
   main:['education','experience','projects'],side:['languages','certificates','skills']};
 const fail=msg=>{throw Error('Design — '+msg);};
 if(!input||Array.isArray(input)||typeof input!=='object')fail('use an object.');
 for(const k of Object.keys(input))if(!Object.hasOwn(defaults,k))fail('unknown option '+k);
 const d={...defaults,...input};
 if(!['Karla','DejaVu Sans','DejaVu Serif'].includes(d.font))fail('choose a bundled font.');
 if(!Number.isInteger(d.scale)||d.scale<95||d.scale>105)fail('use an integer from 95 to 105 for text size.');
 if(!['left','right'].includes(d.sidebar))fail('choose left or right.');
 if(typeof d.accent!=='string'||!/^#[0-9a-f]{6}$/i.test(d.accent))fail('use a six-digit hex color.');
 d.accent=d.accent.toUpperCase();
 const linear=d.accent.slice(1).match(/../g).map(h=>parseInt(h,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
 if(.2126*linear[0]+.7152*linear[1]+.0722*linear[2]>.285)fail('pick a darker accent to keep the white text readable.');
 for(const k of ['main','side']){
   if(!Array.isArray(d[k])||d[k].length!==3||!defaults[k].every(x=>d[k].includes(x)))fail('include each '+k+' section exactly once.');
 }
 return d;
}
// Validate structural types on import. Allow unfinished drafts to be reopened for repair.
function validateShape(c) {
 const invalid=m=>{throw Error(m)};
 function object(o,keys,path,optional=[]){
  if(!o||typeof o!=='object'||Array.isArray(o))invalid('Expected an object for '+path+'.');
  for(const key of Object.keys(o))if(!keys.includes(key)&&!optional.includes(key))invalid('Unknown field '+path+'.'+key+'.');
  for(const key of keys)if(!Object.hasOwn(o,key))invalid('Missing '+path+'.'+key+'.');
 }
 function str(x,path){if(typeof x!=='string'||x.length>8000)invalid('Expected a text field up to 8,000 characters in '+path+'.');}
 function list(x,path){if(!Array.isArray(x)||x.length>100)invalid('Expected a list of up to 100 items for '+path+'.');}
 const groups=['languages','certificates','skills','education','experience','projects'];
 object(c,['name','profile','contact','headings',...groups],'CV',['headline','privacy','design','photo']);
 designFor(c.design);
 if(c.photo!==undefined){
  object(c.photo,['size','data'],'photo');
  if(!Number.isInteger(c.photo.size)||c.photo.size<1||c.photo.size>4000||typeof c.photo.data!=='string'||!/^\/9j\/[A-Za-z0-9+/=]+$/.test(c.photo.data))invalid('Use a square JPEG portrait.');
  const data=atob(c.photo.data);
  if(data.length>300000||!data.endsWith('\xff\xd9'))invalid('Use a JPEG under 300 KB.');
  const word=i=>data.charCodeAt(i)*256+data.charCodeAt(i+1);
  let frame=false;
  for(let i=2;i+10<data.length && data.charCodeAt(i)===255;){
    const tag=data.charCodeAt(i+1),len=word(i+2);
    if(tag===192||tag===194){
      frame=word(i+5)===c.photo.size && word(i+7)===c.photo.size && data.charCodeAt(i+9)===3;
      break;
    }
    if(len<2||tag===218)break;
    i+=len+2;
  }
  if(!frame)invalid('Choose a square three-channel JPEG.');
 }
 for(const field of ['headline','privacy'])if(field in c)str(c[field],field);
 str(c.name,'name');str(c.profile,'profile');
 object(c.contact,['phone','email','location','work','github','linkedin'],'contact');
 object(c.headings,['contact',...groups],'headings');
 for(let k of ['contact','headings'])for(let [n,v] of Object.entries(c[k]))str(v,k+'.'+n);
 for(let [i,k] of groups.entries()){
  list(c[k],k);
  for(let [j,v] of c[k].entries()){
   const p=k+'['+j+']';
   object(v,i<3?['title','detail']:i===3?['title','subtitle']:['title','subtitle','bullets'],p,i===3?['grade','courses','thesis']:i>3?['link']:[]);
   for(let [n,s] of Object.entries(v)){
    if(n==='courses'||n==='bullets'){list(s,p+'.'+n);s.forEach((b,a)=>str(b,p+'.'+n+'['+a+']'));}
    else str(s,p+'.'+n);
   }
  }
 }
}
// Split only between complete fields. Prefer a single row, then the most
// balanced pair, without shrinking type or hiding an unrecognized address.
function contactRows(items,width,limit){
  if(!items.length)return [];
  if(width(items)<=limit)return [items];
  let best,score=Infinity;
  for(let i=1;i<items.length;i++){
    const pair=[items.slice(0,i),items.slice(i)],sizes=pair.map(width);
    const delta=Math.abs(sizes[0]-sizes[1]);
    if(Math.max(...sizes)<=limit&&delta<score){best=pair;score=delta;}
  }
  if(!best)throw Error('Shorten the contact fields to fit two ATS rows.');
  return best;
}

// Only move a standalone degree label. Never infer a qualification from
// the subject, organization, education fields or a bare "thesis" title.
function normalizeProjects(cv){
  const label=/^M\.?Sc\.?\s+thesis$/i;
  const projects=cv.projects.map(p=>{
    const parts=p.title.split(/\s*\|\s*/);
    if(!parts.some(part=>label.test(part.trim())))return p;
    const topic=parts.map(part=>part.trim()).filter(part=>part&&!label.test(part));
    return {...p,title:['MSc thesis',...topic].join(' | ')};
  });
  return {...cv,projects};
}
function parseCV(raw) {
 if(raw.length>500000)throw Error('Choose a CV JSON file under 500 KB.');
 const c=JSON.parse(raw.replace(/^\uFEFF/,''));
 validateShape(c);return normalizeProjects(c);
}
function scriptData(what){return JSON.stringify(what).replace(/</g,'\\u003c');}
function embedded(page,key,content){
 const marker='id="'+key+'">',pos=page.indexOf(marker);
 const start=pos+marker.length,end=page.indexOf('<'+'/script>',start);
 if(pos<0||end<0)throw Error('Missing '+key+' in editor template.');
 return content===undefined?JSON.parse(page.slice(start,end)):page.slice(0,start)+scriptData(content)+page.slice(end);
}
function makeEditor(page,c,assets,filename){
 validateShape(c);
 page=embedded(page,'master',normalizeProjects(c));
 page=embedded(page,'assets',assets);
 return embedded(page,'basename',filename);
}
if(typeof module!=='undefined')module.exports={contactRows,normalizeProjects,compose,parseCV,embedded,makeEditor,designFor};
