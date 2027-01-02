(()=>{
const embedded=document.getElementById("portal-cart")
const $=s=>document.querySelector(s), screen=$('#screen'),admin=!embedded&&location.hash==='#review',api=window.ClickXmediaAccount
const cash=n=>Number(n).toLocaleString('en-IN',{style:'currency',currency:'INR'}),esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const status={awaiting:'Awaiting Payment',pending:'Pending Verification',confirmed:'Verified',rejected:'Rejected',cancelled:'Cancelled'}
const catalog=['Shopify Management + Order Verification','Complete A-to-Z E-Commerce Management','AI Ad Video','Short / Reel Video Editing','Long Video Editing','Video Shoot & Editing'].map((name,id)=>({name,id,unit:[5000,8000,1500,2000,5000,25000][id],period:id<2?'month':id===5?'project':'video'}))
const scope='Includes professional product photos, call recordings and a free custom domain. Videos and ad platform spend are separate.'
let cart={},promo='',session,rows=[],quote,locked=false,attemptContacts=new Map(),attemptContactError=false,contactDraft={},selected=new URLSearchParams(location.search).get('order')
try{cart=JSON.parse(localStorage.cxBasket||'{}')||{};promo=localStorage.cxPromo||''}catch{}
const save=()=>{localStorage.cxBasket=JSON.stringify(cart);localStorage.cxPromo=promo;localStorage.removeItem('cxAttempt')}
const basket=()=>catalog.filter(p=>!p.retired&&Number.isSafeInteger(cart[p.id])&&cart[p.id]>0).map(({id})=>({id,qty:cart[id]}))
const btn=(act,label,cl='lite',id='')=>'<button type="button" class="'+cl+'" data-act="'+act+'" data-id="'+id+'">'+label+'</button>'
const trialName='2-Day Shopify Product Management Trial'
catalog.push({id:6,name:trialName,unit:299,period:'demo',retired:true},{id:7,name:'Custom Personal Website',unit:20000,period:'project',category:'web',scope:'Personal website tailored to your requirements (not Shopify). Free domain, checkout integration and lifetime bug/glitch fixing.'},{id:8,name:'Advanced Custom Web App / Multi-Vendor',unit:35000,period:'project',category:'web',scope:'Custom dashboard, user login, APIs and advanced business features. Lifetime bug/glitch fixing included.'})
if(cart[6]){delete cart[6];save()}
if(['FIRST10','WELCOME500','VIDEO20'].includes(promo)){promo='';save()}
const couponSource=code=>({NEWYEAR2027:'Sales executive',GOAL2027:'Client referral'}[code]||'Legacy / other coupon')
const couponMeta=r=>r.coupon?'<div class="coupon-meta">'+row('Coupon used',esc(r.coupon))+row('Code source',esc(couponSource(r.coupon)))+row('Discount',cash(r.discount))+'</div>':'<small>No coupon used</small>'
const demoOrder=r=>r.items?.some(p=>p.id===6)
const isTrial=r=>demoOrder(r)&&r.items[0].name===trialName
const demoLabel=r=>demoOrder(r)?'<b>'+(isTrial(r)?trialName:'Demo booking')+' &middot; </b>':''
const offerPrice='<s aria-label="Regular price 10,000 rupees">&#8377;10,000</s> &#8377;8,000/month'
const offerDetails='Save &#8377;2,000 (20%) &middot; Offer ends 2 Jan 2027 (IST)'
const publicPrice=$('#premium-price')
if(publicPrice){
 const cutoff=Date.parse('2027-01-03T00:00:00+05:30')
 let timer
 function display(now){
   clearTimeout(timer)
   publicPrice.innerHTML=now<cutoff?offerPrice+'<br><small>'+offerDetails+'</small>':'&#8377;10,000/month'
   if(now<cutoff)timer=setTimeout(sync,Math.min(2000000000,cutoff-now+20))
 }
 async function sync(){
   display(Date.now())
   try{
     const res=await fetch('cart.js',{method:'HEAD',cache:'no-store'})
     const now=Date.parse(res.headers.get('date'))
     if(res.ok&&Number.isFinite(now))display(now)
   }catch{}
 }
 window.addEventListener('pageshow',sync)
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync()})
 sync()
}
function add(id){
 if(!Number.isInteger(id)||!catalog[id]||catalog[id].retired)return false
 const next={...cart}
 if(next[6]){if(!confirm('Replace your trial selection with this service?'))return false;delete next[6]}
 if(id<2&&next[1-id]){if(!confirm('Switch to '+catalog[id].name+'? This replaces your other monthly plan.'))return false;delete next[1-id]}
 next[id]=id<2?1:(next[id]||0)+1
 const previous=cart
 cart=next
 try{save()}catch(error){cart=previous;throw error}
 return true
}
if(!embedded&&!document.body.classList.contains('cx')){
 if(document.getElementById('payment-form'))return
 let noticeTimer
 const feedback=new WeakMap()
 function selectionNotice(message){
   let notice=document.getElementById('cx-cart-notice')
   if(!notice){
     notice=document.createElement('div');notice.id='cx-cart-notice'
     notice.setAttribute('role','status');notice.setAttribute('aria-live','polite')
     notice.className='cx-cart-notice';document.body.append(notice)
   }
   clearTimeout(noticeTimer);notice.hidden=false;notice.textContent=message
   noticeTimer=setTimeout(()=>{notice.hidden=true;notice.textContent=''},4500)
 }
 document.addEventListener('click',e=>{
   const b=e.target.closest('[data-buy]');if(!b)return
   let accepted=false
   try{accepted=add(+b.dataset.buy)}catch{
     e.preventDefault();selectionNotice('Could not save your selection. Please try again.');return
   }
   if(!accepted){
     e.preventDefault();selectionNotice('Your previous plan is unchanged.');return
   }
   // Links continue to Customer Login only after an accepted and saved selection.
   if(b.matches('a[href]'))return
   const prior=feedback.get(b)
   if(prior)clearTimeout(prior.timer)
   const label=prior?.label??b.textContent
   b.textContent='Added ✓'
   feedback.set(b,{label,timer:setTimeout(()=>{b.textContent=label;feedback.delete(b)},1200)})
 })
 return
}
function fail(e){$('#error').textContent=/duplicate|already been submitted/i.test(e.message)?'This UTR was already submitted. Check your order history.':e.message||'Unable to connect. Try again.'}
async function call(op,data={}){

 if(op==='list')return api.api('/rest/v1/cart_orders?select=*&order=created_at.desc'+(admin?'':'&customer_id=eq.'+encodeURIComponent(session.user.id)))
 if(op==='receipt')return (await api.api('/rest/v1/upi_payments?id=eq.'+data.id))[0]
 if(op==='proof'){
 const link=await api.api('/storage/v1/object/sign/payment-screenshots/'+data.path,{method:'POST',body:JSON.stringify({expiresIn:60})})
 return api.storageUrl(link.signedURL)
 }
 const r=await api.api('/rest/v1/rpc/'+op,{method:'POST',body:JSON.stringify(data)})
 return Array.isArray(r)?r[0]:r
}
function lines(items,edit=false){
 return items.map(p=>'<article><div class="row"><strong>'+esc(p.name)+'</strong><b>'+cash(p.subtotal)+'</b></div><small>'+p.qty+' × '+cash(p.unit)+' / '+(p.id===6&&p.name===trialName?'trial':p.period)+(p.id>=2?' · One-time':' · One month')+'</small>'+(p.id===1?'<small>'+scope+'</small>':catalog[p.id]?.scope?'<small>'+esc(catalog[p.id].scope)+'</small>':'')+(edit?'<div class="row" style="margin-top:12px"><div>'+(p.id<2?'<span class="tag">Monthly plan</span>':btn('less','−','qty',p.id)+'　'+p.qty+'　'+btn('more','+','qty',p.id))+'</div>'+btn('remove','Remove','lite',p.id)+'</div>':'')+'</article>').join('')
}
const row=(a,b)=>'<div class="row"><span>'+a+'</span><strong>'+b+'</strong></div>'
function bill(r){return '<div class="bill">'+row('Subtotal',cash(r.subtotal))+(r.coupon?row('Discount ('+esc(r.coupon)+')','- '+cash(r.discount)):'')+row('Net payable','<span class="big">'+cash(r.amount)+'</span>')+'</div>'}
const attemptStatus=r=>['awaiting','cancelled'].includes(r.status)
function attemptContact(r){
 const c=attemptContacts.get(r.id)
 return '<small><strong>'+esc(c?.full_name||'Name not captured')+'</strong> · '+esc(c?.phone||'Phone not captured')+'</small>'+(c?.contact_source?'<small>'+esc(c.contact_source)+'</small>':'')
}
function historyList(){
 if(admin){
   $('#history').hidden=!!selected
   const queue=rows.filter(r=>r.status==='pending')
   const group=(title,list)=>'<section class="pay-list"><h2>'+title+' ('+list.length+')</h2>'+list.map(r=>'<article><div>'+demoLabel(r)+'<b>'+cash(r.amount)+'</b><small>'+new Date(r.created_at).toLocaleDateString('en-IN')+' | Order #'+esc(r.id.slice(-8))+'</small>'+(r.transaction_id?'<small>UTR '+esc(r.transaction_id)+'</small>':'')+(r.coupon?'<small class="coupon-attribution">'+esc(r.coupon)+' &middot; '+esc(couponSource(r.coupon))+' &middot; Saved '+cash(r.discount)+'</small>':'<small>No coupon used</small>')+(attemptStatus(r)?attemptContact(r):'')+'</div><span class="tag '+esc(r.status)+'">'+status[r.status]+'</span>'+btn('view',r.status==='pending'?'Review payment':'Details',r.status==='pending'?'primary':'lite',r.id)+'</article>').join('')+(list.length?'':'<p>No payments here.</p>')+'</section>'
   $('#history').innerHTML=group('Needs verification',queue)+(attemptContactError?'<p>Could not load checkout contacts. Refresh to retry.</p>':'')+group('Incomplete &amp; cancelled payments',rows.filter(attemptStatus))+group('Other orders',rows.filter(r=>r.status!=='pending'&&!attemptStatus(r)))
   return
 }
 $('#history').innerHTML='<section><div class="row"><h2>'+(admin?'Payment review':'Order history')+'</h2>'+btn('refresh','Refresh')+'</div>'+(rows.map(r=>'<article class="row"><div>'+demoLabel(r)+'<span class="tag">'+status[r.status]+'</span> '+cash(r.amount)+'<small>'+esc(r.id)+' · '+new Date(r.created_at).toLocaleDateString()+'</small></div>'+btn('view','View order','lite',r.id)+'</article>').join('')||'<p>No orders yet.</p>')+'</section>'
}
function planComparison(){
 const features=[
  'Shopify product management',
  'Order verification, including customer details',
  'Customer call recordings',
  'Full store operations',
  'Professional product photos',
  'Complete Shopify and dropshipping page design',
  'Your own website with a free custom domain',
  'Meta ad support'
 ]
 const headers=['Shopify + orders','Complete <b>A to Z</b>'].map((title,id)=>{
  const selected=!!cart[id]
  return '<th scope="col" class="'+(selected?'picked':'')+'"><button type="button" data-act="toggle" data-id="'+id+'" aria-pressed="'+selected+'"><span>'+title+'</span><strong>'+cash(catalog[id].unit).replace(/\.00$/,'')+'</strong><small>per month</small><span class="pick-label">'+(selected?'Selected':'Select')+'</span></button></th>'
 })
 const cell=(id,yes)=>'<td class="'+(cart[id]?'picked ':'')+(yes?'included':'excluded')+'"><span aria-hidden="true">'+(yes?'✓':'×')+'</span><span class="feature-text">'+(yes?'Included':'Not included')+'</span></td>'
 const offer=catalog[1].unit===8000
  ? '<div class="plan-offer"><strong>Complete A to Z &middot; '+offerPrice+'</strong>'+offerDetails+'</div>' : ''
 return offer+'<table class="compare" aria-label="Monthly plan comparison"><thead><tr><th scope="col">Plan features</th>'+headers.join('')+'</tr></thead><tbody>'+features.map((name,i)=>'<tr><th scope="row">'+name+'</th>'+cell(0,i<3)+cell(1,true)+'</tr>').join('')+'</tbody></table><div class="feature-key"><span class="included">✓</span> Included &nbsp; <span class="excluded">×</span> Not included</div>'
}

function trialCard(){
 const benefits=['Shopify product management','Order verification, including customer details','Customer call recordings']
 return '<div class="demo-book"><div class="trial-heading"><strong>Try the &#8377;5,000 plan</strong><b>2 days</b></div>'+
   '<ul>'+benefits.map(text=>'<li><span aria-hidden="true">&#10003;</span>'+text+'</li>').join('')+'</ul>'+
   '<button type="button" data-act="toggle" data-id="6" aria-pressed="'+!!cart[6]+'">'+(cart[6]?'Remove trial':'Book a 2-Day Trial &ndash; &#8377;299')+'</button>'+
   '<p>One-time payment &middot; No coupons</p><p>After manual UPI verification, our team will contact you to arrange your trial start. Book separately. No monthly subscription or credit toward a plan.</p></div>'
}
function picker(){
 const card=p=>{
  const on=!!cart[p.id]
  return '<div class="choice '+(on?'chosen':'')+'"><button type="button" data-act="toggle" data-id="'+p.id+'" aria-pressed="'+on+'"><span class="tick" aria-hidden="true">'+(on?'✓':'+')+'</span><strong>'+p.name+'</strong><span class="rate">'+cash(p.unit).replace(/\.00$/,'')+' <small>'+ (p.category==='web'?'one-time':'/ '+p.period)+'</small></span>'+'</button>'+(p.scope?'<p class="web-scope">'+esc(p.scope)+'</p>':'')+
   (on?'<div class="stepper">'+btn('less','−','qty',p.id)+'<b>'+cart[p.id]+'</b>'+btn('more','+','qty',p.id)+'</div>':'')+'</div>'
 }
 return '<h2>Monthly management</h2><p>Choose one plan or skip to one-time services. Select again to remove.</p>'+planComparison()+'<h2>Web development services <span class="new-service">NEW</span></h2><p>Choose a custom website or web application. One-time project fees.</p><div class="choices web-choices">'+catalog.filter(p=>p.category==='web').map(card).join('')+'</div><p class="web-note">Lifetime maintenance covers bug fixes and glitches only. New features, redesigns and scope expansions are billed separately. Project timelines and payment terms are finalized upon confirmation.</p><h2>Video services</h2><p>Choose any combination. Video fees are one-time. Ad spend is separate.</p><div class="choices">'+catalog.slice(2,6).map(card).join('')+'</div>'
}
let booking, eligibilityReady=false, exploring=false
const booked=r=>r.customer_id===session.user.id && ['pending','confirmed'].includes(r.status)
async function loadBooking(){
 booking=rows.find(booked)
 if(!booking){
   const legacy=await api.api('/rest/v1/portal_payments?select=customer_id,status,service_name,amount&customer_id=eq.'+encodeURIComponent(session.user.id)+'&limit=1')
   booking=legacy.find(booked)
 }
 eligibilityReady=true
}
function groupServices(){
 if(!booking)return
 const panel=document.createElement('section')
 panel.className='booking-summary'
 const names=booking.items?.map(item=>item.name).join(', ')||booking.service_name||'Service booking'
 const unpaid=rows.find(r=>r.customer_id===session.user.id&&r.status==='awaiting')
 panel.innerHTML='<small>Latest booking</small><h2>'+esc(names)+'</h2><div class="row"><strong>'+cash(booking.amount)+'</strong><span class="tag '+booking.status+'">'+(booking.status==='confirmed'?'Payment verified':'Awaiting verification')+'</span></div>'+
   (unpaid?btn('view','Continue unpaid order ('+cash(unpaid.amount)+')','lite wide',unpaid.id):'')
 const details=document.createElement('details')
 details.className='explore-services'
 details.open=exploring
 details.innerHTML='<summary>Explore More Services</summary>'
 details.append(screen.querySelector('.service-box'))
 details.ontoggle=()=>{if(details.isConnected)exploring=details.open}
 screen.replaceChildren(panel,details)
}
let version=0
let due=0, priceTimer
function syncPrice(result){
 const unit=Number(result.premium_unit)
 if(![8000,10000].includes(unit))throw Error('Unable to verify the monthly price. Refresh to retry.')
 const changed=catalog[1].unit!==unit
 catalog[1].unit=unit
 clearTimeout(priceTimer)
 due=unit===8000?performance.now()+Number(result.offer_ms):Infinity
 if(unit===8000)priceTimer=setTimeout(checkExpiry,Math.max(100,Math.min(Number(result.offer_ms),2000000000)))
 return changed
}
function checkExpiry(){
 if(selected||admin||!session)return
 if(locked){priceTimer=setTimeout(checkExpiry,500);return}
 if(performance.now()>=due)run(render)
 else if(Number.isFinite(due)){clearTimeout(priceTimer);priceTimer=setTimeout(checkExpiry,Math.min(due-performance.now()+10,2000000000))}
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&due)checkExpiry()})
async function render(){
 if(!eligibilityReady||selected)return
 const existing=screen.querySelector('.explore-services')
 if(existing)exploring=existing.open
 const revision=++version
 $('#error').textContent=''
 if(performance.now()>=due){
   quote=null
   const result=await call('cart_price',{basket:[{id:1,qty:1}],promo:''})
   if(revision!==version||selected)return
   syncPrice(result)
 }
 const list=basket(),items=list.map(({id,qty})=>({...catalog[id],qty,subtotal:catalog[id].unit*qty}))
 const sub=items.reduce((n,x)=>n+x.subtotal,0)
 const draft=$('#promo')?.value??promo
 const couponOpen=!!promo||!!screen.querySelector('.coupon-disclosure[open]')
 contactDraft.name=$('#attempt-name')?.value??contactDraft.name??session.user.user_metadata?.full_name??''
 contactDraft.phone=$('#attempt-phone')?.value??contactDraft.phone??session.user.phone??''
 quote=null
 const focus=document.activeElement?.dataset
 screen.innerHTML='<div class="service-box"><div class="label">Select services &nbsp; / &nbsp; Pay via UPI &nbsp; / &nbsp; Submit UTR</div><div class="split"><section>'+picker()+'</section><aside><h2>Order summary</h2><div id="selection">'+(items.length?items.map(p=>row(p.name+' × '+p.qty,cash(p.subtotal))).join(''):'<p>Select a service to begin.</p>')+'</div><details class="coupon-disclosure" '+(couponOpen?'open':'')+'><summary>Have a coupon or referral code?</summary><label for="promo" class="coupon-label">Enter your code</label><div class="coupon-box"><input id="promo" maxlength="30" autocomplete="off" placeholder="Enter code" value="'+esc(draft)+'">'+btn('apply','Apply','apply-code')+'</div>'+(promo?btn('clear','Remove '+esc(promo)):'')+'</details><div id="totals" aria-live="polite">'+row('Subtotal',cash(sub))+(list.length?'<small>Checking price…</small>':'')+'</div><div id="confirm"></div></aside></div></div>'
 groupServices()
 screen.querySelectorAll('.qty').forEach(b=>b.setAttribute('aria-label',(b.dataset.act==='more'?'Increase ':'Decrease ')+catalog[b.dataset.id].name))
 if(focus?.act)screen.querySelector('[data-act="'+focus.act+'"][data-id="'+focus.id+'"]')?.focus({preventScroll:true})
 $('#promo').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();screen.querySelector('[data-act=apply]').click()}}
 if(!list.length)return
 try{
 const result=await call('cart_price',{basket:list,promo})
 if(revision!==version||selected)return
 if(syncPrice(result))return render()
 quote=result
 $('#totals').innerHTML=bill(quote)
 $('#confirm').innerHTML='<h3>Contact details</h3><label for="attempt-name">Full name</label><input id="attempt-name" autocomplete="name" required maxlength="120" value="'+esc(contactDraft.name)+'"><label for="attempt-phone">Phone number</label><input id="attempt-phone" type="tel" autocomplete="tel" required maxlength="25" value="'+esc(contactDraft.phone)+'"><small>Used to help with your order or an incomplete payment. <a href="policies.html#privacy">Privacy policy</a></small><label><input type="checkbox" id="agree"> I confirm '+(items.some(p=>p.id<2)?'one month of management and any selected add-ons':'these one-time charges')+'. No automatic debit.</label>'+btn('create','Continue to UPI','wide')+'<small>After payment, submit your UTR for manual verification.</small>'
 }catch(e){
 if(revision!==version||selected)return
 $('#totals').innerHTML=row('Subtotal',cash(sub))+btn('retry','Retry pricing')
 $('#confirm').textContent=e.message
 }
}

const field=(name,label,type='text',extra='required')=>'<label>'+label+'<input name="'+name+'" type="'+type+'" '+extra+'></label>'
async function order(r){
 selected=r.id;history.replaceState(null,'','?order='+r.id+(admin?'#review':embedded?'#payment-details':''))
 const awaiting=r.status==='awaiting'&&!admin,review=admin&&r.status==='pending'
 const receipt=r.receipt_id?await call('receipt',{id:r.receipt_id}):null
 const title=r.status==='pending'&&!admin?'Payment submitted – awaiting verification':status[r.status]
 screen.innerHTML='<div class="label">Order · '+r.id+'</div><h1>'+demoLabel(r)+title+'</h1>'+(demoOrder(r)&&!admin?'<p>'+(r.status==='confirmed'?(isTrial(r)?'Trial verified. Our team will contact you to arrange the start of your two days. ':'Reservation verified. Our team will contact you to arrange the walkthrough. '):'')+'<a href="portal.html#customer-requests">Contact support</a></p>':'')+'<div class="split"><div><section><h2>Order details</h2>'+lines(r.items)+bill(r)+(admin?couponMeta(r):'')+'<small>One payment only. No automatic debit.</small>'+(receipt?'<hr><h2>Payment reference</h2>'+row('UTR',esc(r.transaction_id))+row('Paid on',esc(receipt.paid_at))+ '<hr><h2>Customer details</h2>'+row('Customer',esc(receipt.full_name))+row('Email',esc(receipt.email))+row('Phone',esc(receipt.phone))+'<p>'+esc(receipt.customer_notes)+'</p>':'')+(admin&&attemptStatus(r)?'<hr><h2>Checkout contact</h2>'+attemptContact(r)+'<p>Awaiting means payment has not been submitted; it does not prove whether the UPI transfer succeeded.</p>':'')+(r.reason?'<p>Review note · '+esc(r.reason)+'</p>':'')+(r.verified_at?'<p>Verified '+new Date(r.verified_at).toLocaleString()+'</p>':'')+(r.proof?btn('proof','View private proof')+'<div id="photo"></div>':'')+'</section><div id="submit"></div></div><aside id="side"></aside></div>'+btn('back',admin?'All orders':booked(r)?'Explore More Services':'Back to cart','lite wide')
 const side=$('#side')
 if(awaiting){
 if(!merchantReady){side.innerHTML='Payments are paused until the merchant address is verified.'+btn('cancel','Cancel unpaid order','danger wide');return}
 const addr=UPI_ID
 const intent = 'upi://pay?pa=' + addr + '&pn=ClickXmedia&am=' + Number(r.amount).toFixed(2) + '&cu=INR&tr=' + r.id + '&tn=ClickXmedia%20' + r.id.slice(0,8)
 const qr=qrcode(0,'M');qr.addData(intent);qr.make()
 side.parentElement.prepend(side)
 side.parentElement.classList.add('payment-steps')
 side.innerHTML='<h2>Step 1 &middot; Pay via UPI</h2><div class="scan"><span class="tag">'+'Scan with your UPI app'+'</span><div class="big">'+cash(r.amount)+'</div>'+qr.createSvgTag(5,20)+'<strong>ClickXmedia</strong><small>'+esc(addr)+'</small><small>Order '+r.id+'</small>'+('<a class="primary wide" href="'+esc(intent)+'">Open UPI app</a>')+btn('copy','Copy UPI ID')+'</div><p>If the app does not open, scan the QR or copy the UPI ID. Confirm the recipient and exact amount in your app. Never share a PIN or OTP here.</p>'+btn('cancel','Cancel unpaid order','danger wide')
 $('#submit').innerHTML='<section><h2>Step 2 &middot; Submit payment details</h2><small>After paying, enter your reference for manual bank verification. Do not pay twice.</small><form id="submitForm">'+field('customer','Full name')+field('mobile','Phone','tel')+field('utr','UTR / Transaction ID','text','required pattern="[a-zA-Z0-9]{6,35}" maxlength="35"')+field('paid','Payment date','date')+field('file','Optional proof · JPG, PNG or WebP up to 5 MB','file','accept="image/jpeg,image/png,image/webp"')+'<label>Notes<textarea name="notes" maxlength="2000"></textarea></label><button class="wide">Submit for verification</button></form><h3>Step 3 &middot; Manual verification</h3><p>Our team checks the bank credit. Check order history for the result.</p></section>'
 try{
 const saved=(await api.api('/rest/v1/cart_attempt_contacts?select=full_name,phone&order_id=eq.'+encodeURIComponent(r.id)))[0]
 if(saved&&$('#submitForm')){const f=$('#submitForm');if(!f.elements.customer.value)f.elements.customer.value=saved.full_name;if(!f.elements.mobile.value)f.elements.mobile.value=saved.phone}
 }catch{}
 const key='cx-upi-return:'+r.id
 const note=document.createElement('div')
 note.className='upi-next'
 note.innerHTML='<p role="status"></p><button type="button" class="wide" aria-controls="submitForm">Go to payment details</button>'
 side.querySelector('.scan').after(note)
 const remind=()=>{
   note.classList.add('returning')
   note.querySelector('p').textContent='Complete payment in your UPI app, return here and submit your UTR/transaction reference and optional proof below.'
   try{sessionStorage.setItem(key,'1')}catch{}
 }
 note.querySelector('p').textContent='After paying, return here to submit your UTR. Opening your app alone does not confirm payment.'
 try{if(sessionStorage.getItem(key))remind()}catch{}
 side.querySelectorAll('a[href]').forEach(link=>link.addEventListener('click',remind))
 note.querySelector('button').onclick=()=>{
   const title=$('#submit h2')
   title.tabIndex=-1
   title.focus({preventScroll:true})
   title.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
 }
 }else if(review){
 side.innerHTML='<h2>Verify bank credit</h2><p>Check the credited bank transaction independently. Screenshots alone are insufficient.</p><form id="reviewForm">'+field('bank_ref','Bank reference','text','')+field('credited','Amount credited (₹)','number','step="0.01"')+'<label>Message to customer (required)<textarea name="reason_in" required maxlength="500"></textarea></label><label><input type="checkbox" name="verified"> I matched the credit, amount and reference in the bank.</label><button class="wide" value="approve">Approve payment</button><button class="danger wide" value="reject">Reject payment</button></form>'
 }else side.innerHTML='<h2>'+status[r.status]+'</h2><p>'+({pending:'We will check the bank credit manually. Please do not pay again.',confirmed:demoOrder(r)?'Bank credit verified.':'Bank credit verified. Your portal access is available.',rejected:'Contact support with this order ID before making another payment.',cancelled:'This order is closed. No payment is requested.',awaiting:'Waiting for the customer to submit a reference.'})[r.status]+'</p><a href="contact.html">Contact support</a>'
 if(!embedded)window.scrollTo(0,0)
}
async function refresh(){
 if(session){rows=await call('list')
 if(admin){try{const contacts=await api.api('/rest/v1/rpc/cart_attempt_contacts_admin',{method:'POST',body:'{}'});attemptContacts=new Map(contacts.map(c=>[c.order_id,c]));attemptContactError=false}catch{attemptContacts.clear();attemptContactError=true}}
 historyList()
 if(embedded){
 const latest=rows.find(x=>x.receipt_id&&!demoOrder(x))
 if(latest&&embedded.dataset.receipt!==latest.id+latest.status){
 const receipt=await call('receipt',{id:latest.receipt_id})
 if(receipt){embedded.dataset.receipt=latest.id+latest.status;window.dispatchEvent(new CustomEvent('cart-receipt',{detail:{...receipt,currency:'INR',rejection_reason:latest.reason}}))}
 }
 }
 }
 if(selected){const r=rows.find(r=>r.id===selected);if(!r)throw Error('Order unavailable for this account.');await order(r)}
 else if(!admin){await loadBooking();await render()}
 else screen.innerHTML='<div class="row"><h1>UPI payments</h1>'+btn('refresh','Refresh')+'</div>'
}
async function run(fn){
 if(locked)return
 locked=true;$('#error').textContent='';(embedded||document.querySelector('main')).inert=true
 try{await fn()}catch(e){fail(e)}finally{locked=false;(embedded||document.querySelector('main')).inert=false}
}
;(embedded||document).addEventListener('click',e=>{
 const b=e.target.closest('[data-act]');if(!b)return
 const {act,id}=b.dataset,i=+id
 if(['toggle','more','less','apply','clear','retry'].includes(act)){
   if(locked||selected)return
   if(['toggle','more','less'].includes(act)&&(!catalog[i]||catalog[i].retired))return
   if(act==='toggle'){
     if(i===6&&!cart[6]){
       if(basket().length&&!confirm('Book the trial separately? This replaces your current selection and clears the coupon.'))return
       cart={6:1};promo=$('#promo').value=''
     }else if(cart[6]&&i!==6){delete cart[6];cart[i]=1}
     else if(cart[i])delete cart[i]
     else {if(i<2)delete cart[1-i];cart[i]=1}
   }
   if(act==='more')cart[i]=Math.min(999999,cart[i]+1)
   if(act==='less'){if(cart[i]>1)cart[i]--;else delete cart[i]}
   if(act==='clear')promo=$('#promo').value=''
   if(act==='apply')promo=$('#promo').value.trim().toUpperCase()
   save();render().catch(fail);return
 }
 run(async()=>{
 if(act==='logout'){await api.signOut();location.replace('admin.html');return}
 if(act==='view'){selected=id;await refresh();screen.scrollIntoView({block:'start'});return}
 if(act==='refresh')return refresh()
 if(act==='back'){if(!admin&&rows.some(r=>r.id===selected&&booked(r)))exploring=true;selected=null;history.replaceState(null,'',location.pathname+(admin?'#review':embedded?'#payment-details':''));await refresh();screen.scrollIntoView({block:'start'});return}
 if(act==='create'){
 if(!$('#agree').checked)throw Error('Please confirm the billing terms first.')
 if(!merchantReady)throw Error('Merchant verification required before payment.')
 if($('#promo').value.trim().toUpperCase()!==promo)throw Error('Apply or clear your coupon before continuing.')
 const contact_name=$('#attempt-name').value.trim(),contact_phone=$('#attempt-phone').value.replace(/[ ()-]/g,'').trim()
 if(!contact_name||contact_name.length>120||!/^\+?[0-9]{7,15}$/.test(contact_phone))throw Error('Enter your name and a valid phone number.')
 contactDraft={name:contact_name,phone:contact_phone}
 const token=localStorage.cxAttempt||crypto.randomUUID();localStorage.cxAttempt=token
 const r=await call('cart_create_with_contact',{basket:basket(),promo,request_id_in:token,expected:quote.amount,contact_name,contact_phone}).catch(async e=>{if(/total changed/i.test(e.message)){due=0;await render()}throw e})
 exploring=false;selected=r.id;cart={};promo='';save();await refresh();screen.scrollIntoView({block:'start'});return
 }
 if(act==='copy'){await navigator.clipboard.writeText(UPI_ID);b.textContent='Copied ✓';return}
 if(act==='proof'){
 const img=new Image();img.alt='Private payment proof';img.src=await call('proof',{path:rows.find(r=>r.id===selected).proof});$('#photo').replaceChildren(img);return
 }
 if(act==='cancel'){
 if(!confirm('Cancel this unpaid order? If you already paid, submit your UTR instead.'))return
 await call('cart_cancel',{oid:selected});return refresh()
 }

 })
})
;(embedded||document).addEventListener('submit',e=>{
 e.preventDefault()
 const data=Object.fromEntries(new FormData(e.target)),approve=e.submitter?.value==='approve'
 run(async()=>{
 if(admin){
 if(approve&&!data.verified)throw Error('Confirm the matching bank credit first.')
 await call('cart_review',{oid:selected,approve,reason_in:data.reason_in,bank_ref:data.bank_ref,credited:data.credited||null})
 }else{
 const f=data.file;delete data.file;let proof_path=null
 if(f?.name){
 const ext=f.type.split('/')[1],sig=Array.from(new Uint8Array(await f.slice(0,12).arrayBuffer()),x=>x.toString(16).padStart(2,'0')).join('')
 if(f.size>5242880||!({'image/png':/^89504e470d0a1a0a/,'image/jpeg':/^ffd8ff/,'image/webp':/^52494646........57454250/}[f.type]?.test(sig)))throw Error('Choose a valid JPG, PNG or WebP up to 5 MB.')
 proof_path=session.user.id+'/'+selected+'/'+crypto.randomUUID()+'.'+ext
 await api.api('/storage/v1/object/payment-screenshots/'+proof_path,{method:'POST',headers:{'Content-Type':f.type},body:f})
 }
 await call('cart_submit',{oid:selected,proof_path,...data})
 }
 await refresh()
 })
})
setInterval(async()=>{
 if(!session||locked||!selected||admin||document.hidden)return
 const current=rows.find(r=>r.id===selected)
 if(current?.status!=='pending')return
 try{
 const latest=await call('list')
 if(latest.find(r=>r.id===selected)?.status!==current.status && current.id===selected && !locked)await refresh()
 }catch{}
},4000)
if(!embedded)window.addEventListener('hashchange',()=>location.reload())
window.addEventListener('storage',e=>{
 if(e.key!=='cxBasket'||selected||locked)return
 if(!embedded)return location.reload()
 try{cart=JSON.parse(localStorage.cxBasket||'{}');promo=localStorage.cxPromo||'';if(session)render()}catch{}
})
if(embedded){
 window.addEventListener('portal-ready',e=>{session=e.detail;run(refresh)},{once:true})
 return
}
run(async()=>{
 session=await api.currentSession()
 if(admin&&!api.isAdmin(session)){location.replace('admin.html');return}
 if(!admin&&session&&api.isAdmin(session)){location.hash='review';return}
 if(admin){
 document.title=location.search==='?inbox'?'Contact enquiries':'UPI payments'
 $('#accountLink').textContent='Company dashboard'
 $('#accountLink').href='admin.html'
 $('#banner').innerHTML=btn('logout','Sign out')
 $('#banner').insertAdjacentHTML('beforeend','<div class="cx-actions"><a class="primary" href="checkout.html#review">UPI payments</a><a class="primary" href="checkout.html?inbox#review">Contact enquiries</a></div>')
 updateCount()
 if(location.search==='?inbox')return loadInbox()
 }
 if(!session){location.replace('account.html');return}
 await refresh()
})
})()

