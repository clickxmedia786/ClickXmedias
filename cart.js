(()=>{
const $=s=>document.querySelector(s), screen=$('#screen'),admin=location.hash==='#review',api=window.ClickXmediaAccount
const cash=n=>Number(n).toLocaleString('en-IN',{style:'currency',currency:'INR'}),esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const status={awaiting:'Awaiting Payment',pending:'Pending Verification',confirmed:'Verified',rejected:'Rejected',cancelled:'Cancelled'}
const catalog=['Shopify Management + Order Verification','Complete A-to-Z E-Commerce Management','AI Ad Video','Short / Reel Video Editing','Long Video Editing','Video Shoot & Editing'].map((name,id)=>({name,id,unit:[5000,8000,1500,2000,5000,25000][id],period:id<2?'month':id===5?'project':'video'}))
const scope='Includes product photos, call recordings and a free domain. Videos and ad platform spend are separate.'
let cart={},promo='',session,rows=[],quote,locked=false,selected=new URLSearchParams(location.search).get('order')
try{cart=JSON.parse(localStorage.cxBasket||'{}')||{};promo=localStorage.cxPromo||''}catch{}
const save=()=>{localStorage.cxBasket=JSON.stringify(cart);localStorage.cxPromo=promo;localStorage.removeItem('cxAttempt');count()}
const basket=()=>catalog.filter(p=>Number.isSafeInteger(cart[p.id])&&cart[p.id]>0).map(({id})=>({id,qty:cart[id]}))
const count=()=>{if($('#cxCount'))$('#cxCount').textContent=basket().reduce((n,p)=>n+p.qty,0)}
const btn=(act,label,cl='lite',id='')=>'<button type="button" class="'+cl+'" data-act="'+act+'" data-id="'+id+'">'+label+'</button>'
function add(id){
 if(id<2&&cart[1-id]){if(!confirm('Switch to '+catalog[id].name+'? This replaces your other monthly plan.'))return;delete cart[1-id]}
 cart[id]=id<2?1:(cart[id]||0)+1;save()
}
if(!document.body.classList.contains('cx')){
 if(document.querySelector('#payment-form'))return
 if(document.getElementById('payment-form'))return
 document.body.insertAdjacentHTML('beforeend','<a class="cx-cart" href="checkout.html"><svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 3h3l3 13h12l2-9H6"/><circle cx="10" cy="20" r="1"/><circle cx="19" cy="20" r="1"/></svg>Cart <b id="cxCount"></b></a>');count()
 document.addEventListener('click',e=>{const b=e.target.closest('[data-buy]');if(b){add(+b.dataset.buy);b.textContent='Added ✓';setTimeout(()=>b.textContent='Add to Cart',1200)}})
 return
}
function fail(e){$('#error').textContent=/duplicate|already been submitted/i.test(e.message)?'This UTR was already submitted. Check your order history.':e.message||'Unable to connect. Try again.'}
async function call(op,data={}){

 if(op==='list')return api.api('/rest/v1/cart_orders?select=*&order=created_at.desc')
 if(op==='receipt')return (await api.api('/rest/v1/upi_payments?id=eq.'+data.id))[0]
 if(op==='proof'){
 const link=await api.api('/storage/v1/object/sign/payment-screenshots/'+data.path,{method:'POST',body:JSON.stringify({expiresIn:60})})
 return api.storageUrl(link.signedURL)
 }
 const r=await api.api('/rest/v1/rpc/'+op,{method:'POST',body:JSON.stringify(data)})
 return Array.isArray(r)?r[0]:r
}
function lines(items,edit=false){
 return items.map(p=>'<article><div class="row"><strong>'+esc(p.name)+'</strong><b>'+cash(p.subtotal)+'</b></div><small>'+p.qty+' × '+cash(p.unit)+' / '+p.period+(p.id>=2?' · One-time':' · One month')+'</small>'+(p.id===1?'<small>'+scope+'</small>':'')+(edit?'<div class="row" style="margin-top:12px"><div>'+(p.id<2?'<span class="tag">Monthly plan</span>':btn('less','−','qty',p.id)+'　'+p.qty+'　'+btn('more','+','qty',p.id))+'</div>'+btn('remove','Remove','lite',p.id)+'</div>':'')+'</article>').join('')
}
const row=(a,b)=>'<div class="row"><span>'+a+'</span><strong>'+b+'</strong></div>'
function bill(r){return '<div class="bill">'+row('Subtotal',cash(r.subtotal))+row('Discount '+esc(r.coupon),'− '+cash(r.discount))+row('Net payable','<span class="big">'+cash(r.amount)+'</span>')+'</div>'}
function historyList(){
 if(admin){
   $('#history').hidden=!!selected
   const queue=rows.filter(r=>r.status==='pending')
   const group=(title,list)=>'<section class="pay-list"><h2>'+title+' ('+list.length+')</h2>'+list.map(r=>'<article><div><b>'+cash(r.amount)+'</b><small>'+new Date(r.created_at).toLocaleDateString('en-IN')+' | Order #'+esc(r.id.slice(-8))+'</small>'+(r.transaction_id?'<small>UTR '+esc(r.transaction_id)+'</small>':'')+'</div><span class="tag '+esc(r.status)+'">'+status[r.status]+'</span>'+btn('view',r.status==='pending'?'Review payment':'Details',r.status==='pending'?'primary':'lite',r.id)+'</article>').join('')+(list.length?'':'<p>No payments here.</p>')+'</section>'
   $('#history').innerHTML=group('Needs verification',queue)+group('Other orders',rows.filter(r=>r.status!=='pending'))
   return
 }
 $('#history').innerHTML='<section><div class="row"><h2>'+(admin?'Payment review':'Order history')+'</h2>'+btn('refresh','Refresh')+'</div>'+(rows.map(r=>'<article class="row"><div><span class="tag">'+status[r.status]+'</span> '+cash(r.amount)+'<small>'+esc(r.id)+' · '+new Date(r.created_at).toLocaleDateString()+'</small></div>'+btn('view','View order','lite',r.id)+'</article>').join('')||'<p>No orders yet.</p>')+'</section>'
}
function picker(){return catalog.map(p=>'<article class="row"><div><strong>'+p.name+'</strong><small>'+cash(p.unit)+' / '+p.period+'</small>'+(p.id===1?'<small>'+scope+'</small>':'')+'</div>'+btn('add','Add to Cart','lite',p.id)+'</article>').join('')}
async function render(){
 $('#error').textContent=''
 const list=basket(),items=list.map(({id,qty})=>({...catalog[id],qty,subtotal:catalog[id].unit*qty}))
 const sub=items.reduce((n,x)=>n+x.subtotal,0)
 quote=null
 let fallback={items,subtotal:sub,discount:0,amount:sub}
 if(list.length&&session){
 try{quote=await call('cart_price',{basket:list,promo})}catch(e){fail(e)}
 }
 const q=quote||fallback, monthly=items.some(p=>p.id<2)
 screen.innerHTML='<div class="label">ClickXMedia / Checkout</div><h1>Your service cart</h1>'+(list.length?'<div class="split"><div><section><div class="row"><h2>Your selection</h2><span class="tag">'+list.reduce((s,i)=>s+i.qty,0)+' units</span></div>'+lines(q.items,true)+'</section><section><details><summary>Add another service</summary>'+picker()+'</details></section></div><aside><h2>Order summary</h2>'+(session?'<label>Coupon code<input id="promo" maxlength="30" value="'+esc(promo)+'" placeholder="Enter a code"></label><div class="row">'+btn('apply','Apply')+(promo?btn('clear','Remove code'):'')+'</div><p><small>FIRST10 · 10% off<br>WELCOME500 · ₹500 off from ₹1,500<br>VIDEO20 · 20% off video items only</small></p>':'')+bill(q)+(session?'<label><input type="checkbox" id="agree"> I confirm '+(monthly?'one month of management and any one-time add-ons':'these one-time charges')+'. No automatic recurring debit.</label>'+(quote?btn('create','Continue to UPI →','wide'):btn('refresh','Retry pricing','wide')):'<a class="primary wide" href="account.html?next=checkout">Sign in for coupons & checkout</a>')+'<small>Manual bank verification after payment.</small></aside></div>':'<section><h2>Your cart is empty</h2><p>Choose one monthly plan, creative services, or both.</p>'+picker()+'</section>')
 document.querySelectorAll('.qty,[data-act=remove]').forEach(b=>b.setAttribute('aria-label',({more:'Increase',less:'Decrease',remove:'Remove'})[b.dataset.act]+' '+catalog[b.dataset.id].name))
}
const field=(name,label,type='text',extra='required')=>'<label>'+label+'<input name="'+name+'" type="'+type+'" '+extra+'></label>'
async function order(r){
 selected=r.id;history.replaceState(null,'','?order='+r.id+(admin?'#review':''))
 const awaiting=r.status==='awaiting'&&!admin,review=admin&&r.status==='pending'
 const receipt=r.receipt_id?await call('receipt',{id:r.receipt_id}):null
 const title=r.status==='pending'&&!admin?'Payment submitted – awaiting verification':status[r.status]
 screen.innerHTML='<div class="label">Order · '+r.id+'</div><h1>'+title+'</h1><div class="split"><div><section><h2>Order details</h2>'+lines(r.items)+bill(r)+'<small>One payment only. No automatic debit.</small>'+(receipt?'<hr><h2>Payment reference</h2>'+row('UTR',esc(r.transaction_id))+row('Paid on',esc(receipt.paid_at))+ '<hr><h2>Customer details</h2>'+row('Customer',esc(receipt.full_name))+row('Email',esc(receipt.email))+row('Phone',esc(receipt.phone))+'<p>'+esc(receipt.customer_notes)+'</p>':'')+(r.reason?'<p>Review note · '+esc(r.reason)+'</p>':'')+(r.verified_at?'<p>Verified '+new Date(r.verified_at).toLocaleString()+'</p>':'')+(r.proof?btn('proof','View private proof')+'<div id="photo"></div>':'')+'</section><div id="submit"></div></div><aside id="side"></aside></div>'+btn('back',admin?'All orders':'Back to cart','lite wide')
 const side=$('#side')
 if(awaiting){
 if(!merchantReady){side.innerHTML='Payments are paused until the merchant address is verified.'+btn('cancel','Cancel unpaid order','danger wide');return}
 const addr=UPI_ID
 const intent = 'upi://pay?pa=' + addr + '&pn=ClickXmedia&am=' + Number(r.amount).toFixed(2) + '&cu=INR&tr=' + r.id + '&tn=ClickXmedia%20' + r.id.slice(0,8)
 const qr=qrcode(0,'M');qr.addData(intent);qr.make()
 side.innerHTML='<div class="scan"><span class="tag">'+'Scan with your UPI app'+'</span><div class="big">'+cash(r.amount)+'</div>'+qr.createSvgTag(5,20)+'<strong>ClickXmedia</strong><small>'+esc(addr)+'</small><small>Order '+r.id+'</small>'+('<a class="primary wide" href="'+esc(intent)+'">Open UPI app</a>')+btn('copy','Copy UPI ID')+'</div><p>If the app does not open, scan the QR or copy the UPI ID. Confirm the recipient and exact amount in your app. Never share a PIN or OTP here.</p>'+btn('cancel','Cancel unpaid order','danger wide')
 $('#submit').innerHTML='<section><h2>Submit payment details</h2><small>After paying, enter your reference for manual bank verification. Do not pay twice.</small><form id="submitForm">'+field('customer','Full name')+field('mobile','Phone','tel')+field('utr','UTR / Transaction ID','text','required pattern="[a-zA-Z0-9]{6,35}" maxlength="35"')+field('paid','Payment date','date')+field('file','Optional proof · JPG, PNG or WebP up to 5 MB','file','accept="image/jpeg,image/png,image/webp"')+'<label>Notes<textarea name="notes" maxlength="2000"></textarea></label><button class="wide">Submit for verification</button></form></section>'
 }else if(review){
 side.innerHTML='<h2>Verify bank credit</h2><p>Check the credited bank transaction independently. Screenshots alone are insufficient.</p><form id="reviewForm">'+field('bank_ref','Bank reference','text','')+field('credited','Amount credited (₹)','number','step="0.01"')+'<label>Message to customer (required)<textarea name="reason_in" required maxlength="500"></textarea></label><label><input type="checkbox" name="verified"> I matched the credit, amount and reference in the bank.</label><button class="wide" value="approve">Approve payment</button><button class="danger wide" value="reject">Reject payment</button></form>'
 }else side.innerHTML='<h2>'+status[r.status]+'</h2><p>'+({pending:'We will check the bank credit manually. Please do not pay again.',confirmed:'Bank credit verified. Your portal access is available.',rejected:'Contact support with this order ID before making another payment.',cancelled:'This order is closed. No payment is requested.',awaiting:'Waiting for the customer to submit a reference.'})[r.status]+'</p><a href="contact.html">Contact support</a>'
 window.scrollTo(0,0)
}
async function refresh(){
 if(session){rows=await call('list');historyList()}
 if(selected){const r=rows.find(r=>r.id===selected);if(!r)throw Error('Order unavailable for this account.');await order(r)}
 else if(!admin)await render()
 else screen.innerHTML='<div class="row"><h1>UPI payments</h1>'+btn('refresh','Refresh')+'</div>'
}
async function run(fn){
 if(locked)return
 locked=true;$('#error').textContent='';document.querySelector('main').inert=true
 try{await fn()}catch(e){fail(e)}finally{locked=false;document.querySelector('main').inert=false}
}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-act]');if(!b)return
 const {act,id}=b.dataset,i=+id
 run(async()=>{
 if(act==='logout'){await api.signOut();location.replace('admin.html');return}
 if(act==='view'){selected=id;window.scrollTo(0,0);return refresh()}
 if(act==='refresh')return refresh()
 if(act==='back'){selected=null;history.replaceState(null,'',location.pathname+(admin?'#review':''));return refresh()}
 if(act==='create'){
 if(!$('#agree').checked)throw Error('Please confirm the billing terms first.')
 if(!merchantReady)throw Error('Merchant verification required before payment.')
 if($('#promo').value.trim().toUpperCase()!==promo)throw Error('Apply or clear your coupon before continuing.')
 const token=localStorage.cxAttempt||crypto.randomUUID();localStorage.cxAttempt=token
 const r=await call('cart_create',{basket:basket(),promo,request_id_in:token,expected:quote.amount})
 selected=r.id;cart={};promo='';save();return refresh()
 }
 if(act==='copy'){await navigator.clipboard.writeText(UPI_ID);b.textContent='Copied ✓';return}
 if(act==='proof'){
 const img=new Image();img.alt='Private payment proof';img.src=await call('proof',{path:rows.find(r=>r.id===selected).proof});$('#photo').replaceChildren(img);return
 }
 if(act==='cancel'){
 if(!confirm('Cancel this unpaid order? If you already paid, submit your UTR instead.'))return
 await call('cart_cancel',{oid:selected});return refresh()
 }
 if(act==='more'||act==='add')add(i)
 if(act==='less')cart[i]=Math.max(1,cart[i]-1)
 if(act==='remove')delete cart[i]
 if(act==='clear')promo=''
 if(act==='apply')promo=$('#promo').value.trim().toUpperCase()
 save();await render()
 })
})
document.addEventListener('submit',e=>{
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
window.addEventListener('hashchange',()=>location.reload())
window.addEventListener('storage',e=>{if(e.key==='cxBasket'&&!selected)location.reload()})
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

