import {topics} from './guide.js'
const $=s=>document.querySelector(s)
const drawer=$('#drawer')
const channels={WEB:'Website',SHOPEE:'Shopee',LAZADA:'Lazada'}
const regions={CN:'China',TH:'Thailand',SG:'Singapore',VN:'Vietnam','HK+MO':'Hong Kong & Macau'}
const icons={
 Catalogue:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
 Orders:'M5 4h14v18l-4-2-3 2-3-2-4 2z M9 9h6 M9 13h6',
 Refunds:'M3 4v6h6 M3 10a9 9 0 1 1 2 8',
 Reports:'M4 20V10 M12 20V4 M20 20V7',
 'Price sync':'M3 11a9 9 0 0 1 15-6l3 3 M21 3v5h-5 M21 13a9 9 0 0 1-15 6l-3-3 M3 21v-5h5',
 'How it works':'M2 4h6q4 0 4 3v14q0-3-4-3H2z M22 4h-6q-4 0-4 3v14q0-3 4-3h6z'
}
const symbols={
  Cart:'M2 3h3l3 13h11l3-9H6M8 20a1 1 0 1 0 2 0 1 1 0 1 0-2 0M17 20a1 1 0 1 0 2 0 1 1 0 1 0-2 0'
}
const icon=name=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${icons[name]||symbols[name]}"/></svg>`
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const money=(n,c='MYR')=>new Intl.NumberFormat('en-MY',{style:'currency',currency:c}).format(n/100)
const cents=v=>Math.round(Number(v)*100)
const date=s=>new Date(s).toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kuala_Lumpur'})
const plan=p=>p.kind==='DAILY_PACK'?'Day pass':'Data plan'
const desc=p=>esc(regions[p.region]||p.region)+' · '+esc(p.allowance)+(p.kind==='DAILY_PACK'?'/day':'')+' · '+p.days+'d'
const button=(label,action,id='',cls='')=>`<button type="button" class="${cls}" data-do="${action}" data-id="${esc(id)}">${esc(label)}</button>`
const pill=(t,cls='')=>`<span class="pill ${cls}">${esc(t)}</span>`
const empty=(t,action='')=>`<div class="empty">${esc(t)}${action?'<br>'+action:''}</div>`
const table=(heads,rows,msg='No matching records',action='')=>rows.length?`<div class="scroller"><table><thead><tr>${heads.map(h=>'<th>'+h+'</th>').join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`:empty(msg,action)
const row=(...cells)=>'<tr>'+cells.map(c=>'<td>'+c+'</td>').join('')+'</tr>'
const title=(name,info,extra='')=>`<div class="title"><div><h1>${esc(name)}</h1><p>${esc(info)}</p></div>${extra}</div>`
function metric(label,values){
  const total=values.reduce((a,b)=>a+b,0)
  let chart=''
  if(values.length>1){
    const recent=values.slice(-30)
    const low=Math.min(...recent),high=Math.max(...recent)
    const points=recent.map((n,i)=>[2+136*i/(recent.length-1),high===low?16:29-26*(n-low)/(high-low)])
    const description=label+' per order, '+money(recent[0])+' to '+money(recent.at(-1))+', range '+money(low)+' – '+money(high)
    chart=`<svg class="spark" viewBox="0 0 140 32" role="img" aria-label="${description}"><title>${description}</title><polyline points="${points.join(' ')}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><circle cx="138" cy="${points.at(-1)[1]}" r="2" fill="currentColor"/></svg>`
  }
  return `<div class="tile">${label}<strong>${money(total)}</strong>${chart}</div>`
}
const amount=(name,label,value,max,min=0)=>`<label>${label}<input type="number" name="${name}" min="${min}" max="${max}" step=".01" required value="${value}"></label>`
const options=(list,selected)=>list.map(([v,t])=>`<option value="${esc(v)}" ${v===selected?'selected':''}>${esc(t)}</option>`).join('')
let mode='demo',token='',baskets={}
sessionStorage.removeItem('roam')
sessionStorage.removeItem('roam-mode')
if(location.hash) history.replaceState(null,'',location.pathname)
let data,groups,page='Catalogue',channel='WEB',query='',kind='',region='',cart=[],external='',settlement='',busy=false,timer
let visible=[],units=[],cartChannel,expiry,orderQuery=''
function clearPrivateView(){
  if(drawer.querySelector?.('[data-private]')) close()
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)clearPrivateView()})
function notify(message){
  const el=$('#toast')
  ;(drawer.open?drawer:document.body).append(el)
  el.textContent=message
  el.hidden=false
  clearTimeout(timer)
  timer=setTimeout(()=>el.hidden=true,4000)
}
function close(){
  clearTimeout(expiry)
  document.body.append($('#toast'))
  drawer.close()
  drawer.innerHTML=''
}
function open(name,html){
  clearTimeout(expiry)
  document.body.append($('#toast'))
  drawer.innerHTML=`<div class="title"><h2>${esc(name)}</h2>${button('Close ×','close','','link')}</div>`+html
  if(!drawer.open) drawer.showModal()
  drawer.scrollTop=0
}
function promptLive(){
  close()
  $('#error').textContent=''
  $('#token').value=''
  $('#shell').hidden=true
  $('#login').hidden=false
  $('#token').focus?.()
}
function cancelLogin(){
  $('#token').value=''
  $('#login').hidden=true
  $('#shell').hidden=false
}
function logout(){
  token=''
  location.reload()
}
async function api(path,body,target=mode){
  if(globalThis.roamPreview){
    if(target==='demo')return globalThis.roamPreview(path,body)
    if(!globalThis.roamOrigin)throw Error('Live is unavailable on this demo site.')
  }
  if(body && target==='live' && !confirm('Save this change to the Live database? It will persist after this session.')) throw Error('No changes saved.')
  const r=await fetch((globalThis.roamOrigin||'')+(target==='demo'?'/demo':'')+path,{
    method:body?'POST':'GET',signal:body?undefined:AbortSignal.timeout(20000),
    headers:{...(target==='live'?{Authorization:'Bearer '+token}:{}),'Content-Type':'application/json'},
    body:body?JSON.stringify(body):undefined
  })
  if(r.status===401)throw Object.assign(Error('Live token rejected. Try again or return to Demo.'),{status:401})
  if(!r.ok) throw Error((await r.json()).error+' ('+r.status+')')
  return r.json()
}
async function run(fn,control){
  if(busy)return
  busy=true
  const initial=!data
  if(initial){
    $('#loading').hidden=false
    $('#loadError').hidden=true
  }
  if(control)control.ariaBusy='true'
  document.body.classList?.add('waiting')
  try{await fn()}catch(e){
    if(initial){
      $('#loading').hidden=true
      $('#loadError').hidden=false
      $('#loadError button').focus?.()
    }
    else if(e.status===401&&mode==='live')logout()
    else if($('#login').hidden) notify(e.message)
    else $('#error').textContent=e.message
  }finally{
    if(control)control.ariaBusy=null
    busy=false
    document.body.classList?.remove('waiting')
  }
}
async function refresh(target=mode){
  const read=path=>api(path,undefined,target)
  const [next,all]=await Promise.all([read('/dashboard'),Promise.all(Object.keys(channels).map(c=>read('/listings?channel='+c)))])
  if(next.demo!==(target==='demo')) throw Error('Unexpected data source. Refresh this page.')
  if(target!==mode){
    close()
    $('#toast').hidden=true
    baskets[mode]={cart,cartChannel,external,settlement}
    ;({cart=[],cartChannel,external='',settlement=''}=baskets[target]||{})
    mode=target
    visible=[]; query=kind=region=orderQuery=''
  }
  if(mode==='demo')token=''
  data=next
  groups=Object.fromEntries(Object.keys(channels).map((c,i)=>[c,all[i]]))
  units=data.sales.flatMap(s=>s.lines.flatMap(l=>l.units.map(u=>({...u,line:l,sale:s}))))
  $('#logout').hidden=mode==='demo'
  $('#token').value=''
  $('#error').textContent=''
  $('#login').hidden=true; $('#shell').hidden=false
  $('#env').textContent=data.demo?'●  Demo mode':'●  Live database'
  render()
  $('#starting').hidden=true
}
function cartLabel(){
  const count=cart.reduce((a,p)=>a+p.quantity,0)
  $('#cart').innerHTML=icon('Cart')+' Cart <span>'+count+'</span>'
  $('#cart').setAttribute?.('aria-label','Cart · '+count)
}
function render(){
  $('#modes').innerHTML=['demo','live'].map(m=>
    `<button data-do="mode" data-id="${m}" aria-pressed="${m===mode}" ${m==='live'&&globalThis.roamPreview&&!globalThis.roamOrigin?'disabled title="Live requires a configured backend"':''}>${m==='demo'?'Demo':'Live'}</button>`).join('')
  $('#source').className=mode
  $('#source').innerHTML=data.demo?
    '<div><b>Demo sandbox</b>'+(globalThis.roamPreview?'Browser simulation · Reload to reset.':'Changes clear on reset or restart.')+'</div><div class="row">'+button('Explore demo','wiring')+button('Reset demo','resetDemo')+'</div>':
    '<div><b>Live database</b>Changes persist in the database. External services are simulated.</div>'+button('How it connects','wiring')
  $('#nav').innerHTML=Object.keys(icons).map(n=>
    `<button data-do="nav" data-id="${n}" ${page===n?'aria-current="page"':''}>${icon(n)}${n}</button>`).join('')
  $('#crumb').innerHTML='Operations <span aria-hidden="true">/</span> <b>'+esc(page)+'</b>'
  cartLabel()
  const view=$('#view')
  if(page==='How it works'){
    renderGuide()
  } else if(page==='Catalogue'){
    view.innerHTML=title('Plan catalogue','Select a channel to view listings, edit prices or add plans to an order.')+
    '<div class="grid"><div class="tile">'+(data.products===570?'Products':'Sample products')+'<strong>'+data.products+'</strong></div>'+Object.entries(channels).map(([c,name])=>`<button class="tile ${c===channel?'active':''}" data-do="channel" aria-pressed="${c===channel}" data-id="${c}"><span class="row">${name}</span><strong>${groups[c].length} <small>listings</small></strong></button>`).join('')+
    `</div><section class="panel"><div class="tools"><input type="search" id="search" aria-label="Search plans" placeholder="Find a destination, allowance or SKU" value="${esc(query)}">
    <select id="region" aria-label="Destination">${options([['','All destinations'],...Object.entries(regions)],region)}</select>
    <select id="kind" aria-label="Plan type">${options([['','All plans'],['DAILY_PACK','Day pass'],['DATA_PACK','Data plan']],kind)}</select></div><div id="results"></div></section>
    <p>Prices in MYR · USD 1 = MYR ${data.fx/10000} · ${data.markup/10000}× cost before overrides</p>`
    catalogue()
  } else if(page==='Orders'){
    view.innerHTML=title('Orders','Review purchases and manage individual eSIMs.',button('+ New order','nav','Catalogue','primary'))+
    `<section class="panel"><div class="tools"><input type="search" id="orderSearch" aria-label="Search orders" placeholder="Search reference or channel" value="${esc(orderQuery)}"></div><div id="results"></div></section>`
    orders(orderQuery)
  } else if(page==='Refunds'){
    const refunded=units.filter(u=>u.refund)
    view.innerHTML=title('Refunds','Buyer repayments and manual provider credits.',button('Find an order','nav','Orders'))+
    '<div class="panel">'+table(['Order','Plan','Reason','Buyer','Provider',''],refunded.map(u=>row(esc(u.sale.external),desc(u.line.offer.product),u.refund.reason,money(u.refund.buyerSen),u.refund.creditUsd===null?pill('Awaiting credit','warn'):money(u.refund.creditUsd,'USD'),button('Review','order',u.sale.id))),'No refunds yet. Open an order to refund an individual eSIM.')+'</div>'
  } else if(page==='Price sync'){
    view.innerHTML=title('Price sync','Latest 50 simulated marketplace updates. No live changes are sent.')+
    '<div class="panel">'+table(['Channel','SKU','Price','Created (MYT)',''],data.pushes.map(p=>row(channels[p.offer.channel],esc(p.offer.sku),money(p.sen),date(p.createdAt),button('Payload','payload',p.id))),'Edit a Shopee or Lazada variation to see its mock update.')+'</div>'
  } else reports()
}
function catalogue(){
  visible=groups[channel].map(g=>g.cells.filter(p=>(!region||region===p.region)&&(!kind||kind===p.kind)&&
    (desc(p)+' '+p.sku+' '+plan(p)).toLowerCase().includes(query.trim().toLowerCase()))).filter(a=>a.length)
  $('#results').innerHTML=table(['Destination','Plan type','Duration','Options','Price range',''],visible.map((cells,i)=>{
    const p=cells[0],days=cells.map(p=>p.days),prices=cells.map(p=>p.sen)
    const range=(a,f=String)=>f(Math.min(...a))+(Math.max(...a)!==Math.min(...a)?' – '+f(Math.max(...a)):'')
    return row(`<div class="row"><span class="flag ${esc(p.region)}">${esc(p.region)}</span><b>${esc(regions[p.region])}</b></div>`,plan(p),range(days)+(days.every(d=>d===1)?' day':' days'),cells.length,range(prices,money),button('View →','plans',i,'link'))
  }),'No plans match these filters.',button('Clear filters','clearFilters'))
}
function orders(q){
  $('#results').innerHTML=table(['Reference','Channel','Created (MYT)','eSIMs','Status',''],data.sales.filter(s=>(s.external+' '+channels[s.channel]).toLowerCase().includes(q.toLowerCase())).map(s=>{
    const list=s.lines.flatMap(l=>l.units)
    const state=list.some(u=>u.state==='PENDING')?pill('Pending','warn'):list.some(u=>u.refund)?pill('Refund activity','warn'):list.some(u=>u.state==='FAILED')?pill('Issue failed','bad'):pill('Issued')
    return row('<b>'+esc(s.external)+'</b>',channels[s.channel],date(s.createdAt),list.length,state,button('Open','order',s.id))
  }),q?'No orders match this search.':'No orders yet.',q?button('Clear search','clearFilters'):button('Browse plans','nav','Catalogue'))
}
function reports(){
  // The browser demo stores orders newest first, unlike the API report.
  const orders=data.demo && globalThis.roamPreview ? [...data.orders].reverse() : data.orders
  const pending=orders.filter(o=>o.provisional).length
  const history=orders.length>1?' · Charts show amounts per order for the latest '+Math.min(30,orders.length)+', oldest first.':''
  const max=Math.max(1,...Object.values(data.byChannel).map(Math.abs))
  $('#view').innerHTML=title('Profit report',orders.length+' orders · MYR at checkout rates'+(pending?' · '+pending+' provisional':'')+history)+
  '<div class="grid metrics">'+metric('Profit',orders.map(o=>o.profit))+metric('Settlement',orders.map(o=>o.settlement))+
  metric('Net provider cost',orders.map(o=>o.cost-o.credit))+metric('Buyer refunds',orders.map(o=>o.refund))+'</div>'+
  '<section class="panel pad"><h2>Profit by channel</h2>'+Object.entries(data.byChannel).map(([c,n])=>`<div class="line"><div class="spread"><div class="row">${channels[c]}</div><b>${money(n)}</b></div><div class="bar"><div class="${n<0?'loss':''}" style="width:${Math.abs(n)/max*100}%"></div></div></div>`).join('')+'</section>'+
  '<section class="panel ledger">'+table(['Reference','Channel','Settlement','Cost','Refund','Credit','Profit'],data.orders.map(o=>row(esc(o.external),channels[o.channel],money(o.settlement),money(o.cost),money(o.refund),money(o.credit),money(o.profit)+(o.provisional?'<small>Provisional</small>':''))),'No orders yet.')+'</section>'
}

function plans(i){
  const list=visible[i]
  open(regions[list[0].region]+' · '+plan(list[0]),'<p>'+channels[channel]+' · '+list.length+' options</p>'+list.map((p,j)=>
    `<div class="line"><div class="spread"><b>${esc(p.allowance)} · ${p.days} days</b><b>${money(p.sen)}</b></div><small>${esc(p.sku)}</small>
    <div class="spread"><span>${p.override!=null?pill('Override'):money(p.usd,'USD')+' cost'}</span>
    <div>${button('Edit price','price',i+':'+j,'link')} ${button('+ Add','add',i+':'+j,'primary')}</div></div></div>`).join('')+
    button('Review cart','cart'))
}
function editPrice(p){
  open('Edit price',`<p>${channels[channel]} · ${desc(p)}</p><form data-form="price" data-sku="${esc(p.sku)}">
  ${amount('sen','Selling price (MYR)',(p.sen/100).toFixed(2),1000000,.01)}
  <div class="row"><button class="primary">Save price</button>${button('Restore default','reset',p.sku)}</div></form>`)
}
function basket(){
  if(!cart.length) return open('Your cart',empty('Add an eSIM from the catalogue.')+button('Browse plans','nav','Catalogue','primary'))
  open(channels[cartChannel]+' order',cart.map((p,i)=>`<div class="line"><b>${desc(p)}</b><div class="spread">
    <span>${money(p.sen)} each</span><input class="qty" type="number" min="1" max="50" value="${p.quantity}" aria-label="Quantity ${i+1}" data-qty="${i}">${button('Remove','remove',i,'link')}</div></div>`).join('')+
    `<form data-form="checkout"><div class="spread line"><b>Subtotal</b><strong id="subtotal">${money(total())}</strong></div>
    <label>Channel order reference<input name="external" required maxlength="100" value="${esc(external)}"></label>
    ${cartChannel==='WEB'?'':amount('settlement','Net payout before refunds (MYR)',settlement,1000000)}
    <p>Submitting records a paid order and queues one provider request per eSIM.</p><hr>
    <button class="primary">Place order</button></form>`)
}
const total=()=>cart.reduce((sum,p)=>sum+p.sen*p.quantity,0)
function detail(id){
  const sale=data.sales.find(s=>s.id===Number(id))
  const stats=data.orders.find(o=>o.external===sale.external&&o.channel===sale.channel)
  open('Order '+sale.external,`<div class="spread">${channels[sale.channel]} · ${date(sale.createdAt)} MYT ${pill(stats.provisional?'Provisional':'Settled',stats.provisional?'warn':'')}</div>
  <div class="line spread"><span>Settlement ${money(stats.settlement)}</span><b>Profit ${money(stats.profit)}</b></div><p>Cost ${money(stats.cost)} · Refunds ${money(stats.refund)} · Credits ${money(stats.credit)}</p>`+
  sale.lines.map(l=>`<div class="line"><h3>${desc(l.offer.product)}</h3><p>${l.quantity} × ${money(l.price)}</p>`+
    l.units.map(u=>{
      const r=u.refund
      let actions=''
      if(data.demo&&u.state==='PENDING')actions+=button('Simulate issue','issue',u.id)+button('Simulate failure','fail',u.id)
      if(!r&&u.state==='ISSUED')actions+=button('View LPA','lpa',u.id,'primary')
      if(!r)actions+=button('Refund','refund',u.id,'link')
      if(r&&u.state!=='PENDING'&&r.creditUsd===null)actions+=button('Record credit','credit',u.id)
      return `<div class="line"><div class="spread"><b>eSIM ${u.position+1}</b>${pill(u.state,u.state==='FAILED'?'bad':u.state==='PENDING'?'warn':'')}</div>
      <small>${esc(u.id)}</small>${r?'<p>Refunded '+money(r.buyerSen)+' · '+(r.creditUsd===null?'Credit pending':money(r.creditUsd,'USD')+' credited')+'</p>':''}
      <div class="row">${actions}</div></div>`
    }).join('')+'</div>').join('')+button('Refresh order','reload',id))
}
function adjustment(u,credit){
  const max=credit?(u.state==='ISSUED'?u.line.cost:0):u.line.price
  open(credit?'Record provider credit':'Refund one eSIM',`<p>${desc(u.line.offer.product)} · eSIM ${u.position+1}</p>
  <form data-form="${credit?'credit':'refund'}" data-id="${u.id}">
  ${credit?'':`<label>Activation status<select name="reason"><option value="UNUSED">Before activation</option><option value="USED">After use</option></select></label>`}
  ${amount('value',credit?'Provider credit (USD)':'Buyer refund (MYR)',credit?'':(max/100).toFixed(2),max/100)}
  <p>${credit?'Enter the confirmed amount, including zero. This cannot be edited.':'This removes access to this eSIM immediately. No payment is transferred.'}</p><hr>
  <button class="primary">${credit?'Confirm credit':'Confirm refund'}</button></form>`)
}
async function savePrice(sku,sen){
  await api('/admin/price',{channel,sku,sen})
  close()
  await refresh()
  notify('Price updated')
}
function explainSource(){
  const waiting=units.filter(u=>u.state==='PENDING').length
  const credits=units.filter(u=>u.refund?.creditUsd===null).length
  const stats=`<div class="line"><h3>${data.products} products · ${data.sales.length} orders</h3><p>${waiting} pending eSIMs · ${credits} credits to review</p></div>`
  if(data.demo) return open('Explore the demo',stats+
    '<div class="line"><h3>1. Fulfil a pending order</h3><p>Open DEMO-1031 in Orders. Simulate success to reveal a private installation code, or failure to inspect the error state.</p>'+button('View orders','nav','Orders','link')+'</div>'+
    '<div class="line"><h3>2. Review a partial refund</h3><p>DEMO-1028 has three eSIMs with one refunded. DEMO-1030 is waiting for a manual provider credit.</p>'+button('Review refunds','nav','Refunds','link')+'</div>'+
    '<div class="line"><h3>3. Compare channel profit</h3><p>Check how buyer refunds and provider credits affect total profit.</p>'+button('Open reports','nav','Reports','link')+'</div>'+
    '<div class="line"><h3>4. Try a new price</h3><p>Edit a marketplace plan in Catalogue and inspect the simulated payload under Price sync.</p>'+button('View price sync','nav','Price sync','link')+'</div>')
  open('How Live connects',stats+
    '<div class="line"><h3>Browser → HTTP API → Prisma</h3><p>Live reads the connected SQLite database. Refresh loads saved orders, catalogue prices and reports. Each write asks for confirmation.</p></div>'+
    '<div class="line"><h3>Order intake</h3><p>POST /orders accepts paid order details. Checkout records them locally. No automatic marketplace imports or payment collection are configured.</p></div>'+
    '<div class="line"><h3>Provider fulfilment</h3><p>GET /requests lists pending purchases. POST /provider accepts signed results. No outbound worker is connected. Simulator buttons are restricted to Demo.</p></div>'+
    '<div class="line"><h3>Prices and refunds</h3><p>Price sync records mock payloads. Refunds and provider credits are manual records. No money moves or marketplace listings change.</p></div>')
}
async function action(a,id){
  const [i,j]=id.split(':').map(Number)
  const u=units.find(x=>x.id===id)
  switch(a){
    case 'slide':return showTopic(Number(id))
    case 'present':{
      const panel=$('#guide')
      if(document.fullscreenElement) await document.exitFullscreen()
      else if(panel.requestFullscreen) await panel.requestFullscreen()
      else throw Error('Full screen is unavailable in this browser.')
      return
    }
    case 'cancelLogin':return cancelLogin()
    case 'mode':
      if(id===mode)return
      if(id==='live')return promptLive()
      return refresh('demo')
    case 'wiring':return explainSource()
    case 'resetDemo':
      if(mode!=='demo'||!confirm(globalThis.roamPreview?'Reset this tab’s sample orders, prices and cart?':'Reset all demo orders, prices and carts in this tab? Demo records are shared across tabs. Live data stays unchanged.'))return
      await api('/reset',{})
      cart=[];cartChannel=undefined;external=settlement=''
      delete baskets.demo
      await refresh();return notify('Demo restored')
    case 'logout':return logout()
    case 'nav':
      if(document.fullscreenElement)await document.exitFullscreen()
      close();page=id;render();return
    case 'refresh':await refresh();return notify('Workspace updated')
    case 'clearFilters':
      if(page==='Orders')orderQuery=''
      else query=kind=region=''
      render()
      $(page==='Orders'?'#orderSearch':'#search').focus()
      return
    case 'channel':channel=id;render();return
    case 'close':return close()
    case 'plans':return plans(i)
    case 'price':return editPrice(visible[i][j])
    case 'reset':return savePrice(id,null)
    case 'add':{
      if(cart.length&&cartChannel!==channel)throw Error('Finish or clear your '+channels[cartChannel]+' cart first.')
      const p=visible[i][j]
      if(!cart.length){
        cartChannel=channel; external='ORD-'+crypto.randomUUID().slice(0,8);settlement=''
      }
      const item=cart.find(x=>x.sku===p.sku)
      if(item&&item.quantity===50||!item&&cart.length===50)throw Error('Order limit reached')
      if(item)item.quantity++
      else cart.push({...p,quantity:1})
      cartLabel()
      return notify('Added to cart · '+money(total()))
    }
    case 'cart':return basket()
    case 'remove':cart.splice(i,1);cartLabel();return basket()
    case 'reload':await refresh();return detail(id)
    case 'order':return detail(id)
    case 'refund':case 'credit':return adjustment(u,a==='credit')
    case 'issue':case 'fail':
      await api('/simulate',{unitId:id,success:a==='issue'})
      await refresh();return detail(u.sale.id)
    case 'lpa':{
      const delivery=(await api('/delivery?id='+encodeURIComponent(id))).unit
      open('Installation code','<p>Private LPA · hidden after 60 seconds or when you leave the tab.</p><div class="line" data-private><code>'+esc(delivery.lpa)+'</code></div>'+button('Back to order','order',u.sale.id))
      expiry=setTimeout(clearPrivateView,60000)
      return
    }
    case 'payload':return open('Simulated price update','<code>'+esc(data.pushes.find(p=>p.id===i).payload)+'</code>')
  }
}
async function submit(form){
  const body=Object.fromEntries(new FormData(form))
  const {id,sku}=form.dataset
  switch(form.dataset.form){
    case 'price':return savePrice(sku,cents(body.sen))
    case 'checkout':{
      await refresh()
      const prices=new Map(groups[cartChannel].flatMap(g=>g.cells.map(p=>[p.sku,p.sen])))
      if(cart.some(p=>p.sen!==prices.get(p.sku))){
        for(const p of cart)p.sen=prices.get(p.sku)
        basket();throw Error('Prices changed. Review your cart before submitting again.')
      }
      const order=await api('/orders',{channel:cartChannel,external:body.external.trim(),
        items:cart.map(({sku,quantity})=>({sku,quantity})),
        ...(cartChannel==='WEB'?{}:{settlement:cents(body.settlement)})})
      cart=[];page='Orders';close();await refresh();return detail(order)
    }
    case 'refund':case 'credit':{
      const sale=units.find(u=>u.id===id).sale.id
      if(form.dataset.form==='refund')await api('/refunds',{unitId:id,buyerSen:cents(body.value),reason:body.reason})
      else await api('/admin/credit',{unitId:id,creditUsd:cents(body.value)})
      await refresh();detail(sale);return
    }
    default:
      token=$('#token').value.trim()
      $('#token').value=''
      try{await refresh('live')}catch(e){token='';throw e}
  }
}
document.addEventListener('click',e=>{
  const el=e.target.closest('[data-do]')
  if(el)run(()=>action(el.dataset.do,el.dataset.id||''),el)
})
document.addEventListener('submit',e=>{
  e.preventDefault()
  run(()=>submit(e.target),e.submitter)
})
document.addEventListener('input',({target:t})=>{
  if(t.id==='topic')showTopic(Number(t.value))
  if(t.id==='search'){query=t.value;catalogue()}
  if(t.id==='orderSearch'){orderQuery=t.value;orders(orderQuery)}
  if(t.id==='kind'||t.id==='region'){
    if(t.id==='kind')kind=t.value
    else region=t.value
    catalogue()
  }
  if(t.name==='external')external=t.value
  if(t.name==='settlement')settlement=t.value
})
document.addEventListener('change',({target:t})=>{
  if(t.dataset.qty!==undefined){
    const p=cart[Number(t.dataset.qty)]
    if(t.value && t.validity.valid)p.quantity=Number(t.value)
    else t.value=p.quantity
    cartLabel();$('#subtotal').textContent=money(total())
  }
})
drawer.addEventListener('cancel',e=>{e.preventDefault();close()})
let topic=0
function renderGuide(){
  $('#view').innerHTML=title('How it works','Follow a provider SKU from import to profit, or jump to any step.')+
    '<section class="panel" id="guide" aria-label="Architecture presentation"></section>'
  showTopic(topic)
}
function showTopic(index){
  topic=Math.max(0,Math.min(topics.length-1,index))
  const slide=topics[topic]
  const panel=$('#guide')
  const active=document.activeElement
  const focus=active?.id==='topic'?'topic':active?.dataset?.do==='slide'?
    (Number(active.dataset.id)>Number(active.dataset.from)?'Next':'Previous'):null
  const counts=Object.keys(channels).map(c=>channels[c]+' '+groups[c].length).join(' · ')
  const current={
    system:data.demo?'Isolated demo database':'Persistent Live database',
    coverage:data.products+' products → '+counts,
    grouping:'Current listings · '+counts,
    sequence:units.filter(u=>u.state==='PENDING').length+' pending eSIMs',
    journey:data.sales.length+' orders · '+units.length+' eSIMs',
    refund:units.filter(u=>u.refund).length+' refunded eSIMs',
    profit:'Current profit '+money(data.orders.reduce((sum,o)=>sum+o.profit,0))+' · '+data.orders.filter(o=>o.provisional).length+' provisional orders'
  }
  panel.innerHTML=`<div class="spread guidebar">
    <select id="topic" aria-label="Choose a diagram">${options(topics.map((s,i)=>[i,(i+1)+'. '+s.title]),topic)}</select>
    <div class="row">
    <button data-do="slide" data-from="${topic}" data-id="${topic-1}" aria-label="Previous diagram" ${topic===0?'disabled':''}>←</button>
    <span>${topic+1} / ${topics.length}</span>
    <button data-do="slide" data-from="${topic}" data-id="${topic+1}" aria-label="Next diagram" ${topic===topics.length-1?'disabled':''}>→</button>
    <button id="present" data-do="present">${document.fullscreenElement?'Exit presentation':'Present'}</button>
    </div></div>
    <div class="guidecopy" aria-live="polite">
      <div class="spread"><h2>${slide.title}</h2>${pill(slide.id==='roadmap'?'Proposed design':slide.id==='profit'?'Illustrative example':data.demo?'Demo':'Live',slide.id==='roadmap'?'warn':'')}</div>
      <div class="diagram" tabindex="0" role="region" aria-label="Scrollable diagram"><img src="/flow/${slide.id}.svg" alt="${slide.title}" width="1080" height="500"></div>
      <p>${slide.note}</p>
      <div class="spread guidefoot"><strong>${current[slide.id]? (data.demo?'Demo':'Live')+' · '+current[slide.id]:'Use ← and → to navigate'}</strong>
      ${button('Open '+slide.target+' →','nav',slide.target,'link')}</div>
    </div>`
  if(focus==='topic')$('#topic').focus()
  else if(focus){
    const control=panel.querySelector('[aria-label="'+focus+' diagram"]:not(:disabled)')||
      panel.querySelector('[data-do="slide"]:not(:disabled)')
    control?.focus({preventScroll:true})
  }
}
document.addEventListener('fullscreenchange',()=>{
  const button=$('#present')
  if(button)button.textContent=document.fullscreenElement?'Exit presentation':'Present'
})
document.addEventListener('keydown',event=>{
  if(page!=='How it works'||drawer.open||busy||event.altKey||event.ctrlKey||event.metaKey)return
  if(event.target.closest('select,input,textarea,.diagram'))return
  if(['ArrowLeft','ArrowRight'].includes(event.key)){
    event.preventDefault()
    showTopic(topic+(event.key==='ArrowLeft'?-1:1))
  }
})
const startup=run(refresh)
